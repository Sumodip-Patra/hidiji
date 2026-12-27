import { Capacitor } from '@capacitor/core';
import { Health } from '@capgo/capacitor-health';
import type { HealthSnapshot, HealthSourceMode, StressLevel } from '../types';

export interface HealthContext {
  elapsedSeconds: number;
  activeMinutes: number;
  isResting: boolean;
  isPaused: boolean;
  laps: number;
  weightKg: number;
  avgMet: number;
  age: number;
}

export interface HealthSource {
  readonly mode: HealthSourceMode;
  readonly isDemo: boolean;
  prepare(): Promise<{ ok: boolean; errorCode?: HealthSnapshot['errorCode']; message?: string }>;
  sample(ctx: HealthContext): Promise<HealthSnapshot>;
  openSettings?(): Promise<void>;
  showPrivacyPolicy?(): Promise<void>;
}

/**
 * Formula from spec:
 * MET * 3.5 * weight_kg / 200 * active_minutes
 */
export function calculateCalories(met: number, weightKg: number, activeMinutes: number): number {
  const value = (Math.max(met, 1) * 3.5 * Math.max(weightKg, 25)) / 200 * Math.max(activeMinutes, 0);
  return Math.round(value * 10) / 10;
}

export class DemoSource implements HealthSource {
  readonly mode: HealthSourceMode = 'demo';
  readonly isDemo = true;

  async prepare() {
    return { ok: true, message: 'Demo mode active — readings are simulated.' };
  }

  async sample(ctx: HealthContext): Promise<HealthSnapshot> {
    const t = ctx.elapsedSeconds;
    // Smooth warm-up -> work -> rest curve
    let pulse: number;
    if (t < 30) {
      pulse = 92 + (t / 30) * 36;
    } else if (ctx.isResting || ctx.isPaused) {
      pulse = 114 + Math.sin(t * 0.18) * 5;
    } else {
      pulse = 136 + Math.sin(t * 0.12) * 10;
    }

    const spo2 = Math.round(97 + Math.sin(t * 0.08) * 1.4);
    const boundedSpo2 = Math.min(99, Math.max(95, spo2));
    const stressPhase = Math.sin(t * 0.03);
    const stressLevel: StressLevel =
      stressPhase > 0.45 ? 'high' : stressPhase < -0.35 ? 'low' : 'medium';

    return {
      source: 'demo',
      isDemo: true,
      pulseBpm: Math.round(pulse),
      spo2Pct: boundedSpo2,
      stressLevel,
      hrvMs: Math.round(48 + Math.cos(t * 0.05) * 10),
      calories: calculateCalories(ctx.avgMet, ctx.weightKg, ctx.activeMinutes),
      laps: ctx.laps,
      readingAgeSeconds: 0,
      statusMessage: 'Simulated demo reading',
      errorCode: null,
    };
  }
}

export class HealthConnectSource implements HealthSource {
  readonly mode: HealthSourceMode = 'health_connect';
  readonly isDemo = false;
  private baselineHrv: number | null = null;

  async prepare(): Promise<{
    ok: boolean;
    errorCode?: HealthSnapshot['errorCode'];
    message?: string;
  }> {
    if (!Capacitor.isNativePlatform()) {
      return {
        ok: false,
        errorCode: 'not_installed',
        message: 'Health Connect requires Android. Switch to Demo mode in the browser.',
      };
    }

    try {
      const avail = await Health.isAvailable();
      if (!avail.available) {
        return {
          ok: false,
          errorCode: 'not_installed',
          message: 'Health Connect is not installed on this phone.',
        };
      }

      const authResult = (await Health.requestAuthorization({
        read: ['heartRate', 'oxygenSaturation', 'heartRateVariability', 'calories'],
        write: [],
      })) as { readAuthorized?: string[]; readDenied?: string[] } | undefined;

      if (
        authResult &&
        Array.isArray(authResult.readAuthorized) &&
        authResult.readAuthorized.length === 0
      ) {
        return {
          ok: false,
          errorCode: 'permission_denied',
          message: 'Health Connect permissions were denied. Tap Health Settings to allow access.',
        };
      }

      // Establish simple baseline HRV from recent 7 days if available
      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const now = new Date().toISOString();
      try {
        const hrvRes = await Health.readSamples({
          dataType: 'heartRateVariability',
          startDate: weekAgo,
          endDate: now,
          limit: 20,
        });
        const vals = (hrvRes.samples || [])
          .map((s) => Number(s.value))
          .filter((v) => Number.isFinite(v) && v > 0);
        if (vals.length > 0) {
          this.baselineHrv = vals.reduce((a, b) => a + b, 0) / vals.length;
        }
      } catch {
        this.baselineHrv = null;
      }

      return { ok: true, message: 'Connected to Health Connect.' };
    } catch {
      return {
        ok: false,
        errorCode: 'permission_denied',
        message: 'Health Connect permission was denied. Check Settings to grant access.',
      };
    }
  }

  private estimateStress(hrvMs: number | null): StressLevel | null {
    if (hrvMs === null || this.baselineHrv === null || this.baselineHrv <= 0) {
      return null;
    }
    const ratio = hrvMs / this.baselineHrv;
    if (ratio < 0.78) return 'high';
    if (ratio < 0.94) return 'medium';
    return 'low';
  }

  async sample(ctx: HealthContext): Promise<HealthSnapshot> {
    const calculated = calculateCalories(ctx.avgMet, ctx.weightKg, ctx.activeMinutes);

    if (!Capacitor.isNativePlatform()) {
      return {
        source: 'health_connect',
        isDemo: false,
        pulseBpm: null,
        spo2Pct: null,
        stressLevel: null,
        hrvMs: null,
        calories: calculated,
        laps: ctx.laps,
        readingAgeSeconds: null,
        statusMessage: 'Health Connect unavailable on web browser.',
        errorCode: 'not_installed',
      };
    }

    const nowMs = Date.now();
    const startDate = new Date(nowMs - 15 * 60 * 1000).toISOString();
    const endDate = new Date(nowMs).toISOString();

    let pulseBpm: number | null = null;
    let spo2Pct: number | null = null;
    let hrvMs: number | null = null;
    let watchCalories: number | null = null;
    let latestSampleMs: number | null = null;

    const trackAge = (iso?: string) => {
      if (!iso) return;
      const ms = Date.parse(iso);
      if (Number.isFinite(ms) && (latestSampleMs === null || ms > latestSampleMs)) {
        latestSampleMs = ms;
      }
    };

    try {
      const hr = await Health.readSamples({
        dataType: 'heartRate',
        startDate,
        endDate,
        limit: 10,
      });
      if (hr.samples?.length) {
        const last = hr.samples[hr.samples.length - 1];
        pulseBpm = Number.isFinite(Number(last.value)) ? Math.round(Number(last.value)) : null;
        trackAge(last.startDate);
      }

      const ox = await Health.readSamples({
        dataType: 'oxygenSaturation',
        startDate,
        endDate,
        limit: 10,
      });
      if (ox.samples?.length) {
        const last = ox.samples[ox.samples.length - 1];
        const raw = Number(last.value);
        if (Number.isFinite(raw)) {
          spo2Pct = Math.round(raw <= 1 ? raw * 100 : raw);
          trackAge(last.startDate);
        }
      }

      const hrv = await Health.readSamples({
        dataType: 'heartRateVariability',
        startDate,
        endDate,
        limit: 5,
      });
      if (hrv.samples?.length) {
        const last = hrv.samples[hrv.samples.length - 1];
        hrvMs = Number.isFinite(Number(last.value)) ? Math.round(Number(last.value)) : null;
        trackAge(last.startDate);
      }

      const cal = await Health.readSamples({
        dataType: 'calories',
        startDate,
        endDate,
        limit: 20,
      });
      if (cal.samples?.length) {
        const sum = cal.samples.reduce((acc, s) => acc + (Number(s.value) || 0), 0);
        if (sum > 0) watchCalories = Math.round(sum * 10) / 10;
      }
    } catch {
      return {
        source: 'health_connect',
        isDemo: false,
        pulseBpm: null,
        spo2Pct: null,
        stressLevel: null,
        hrvMs: null,
        calories: calculated,
        laps: ctx.laps,
        readingAgeSeconds: null,
        statusMessage: 'Could not read Health Connect samples. Check permissions.',
        errorCode: 'permission_denied',
      };
    }

    const readingAgeSeconds =
      latestSampleMs !== null ? Math.max(0, Math.round((nowMs - latestSampleMs) / 1000)) : null;
    const noSamples = pulseBpm === null && spo2Pct === null && hrvMs === null;
    const delayed = readingAgeSeconds !== null && readingAgeSeconds > 120;

    return {
      source: 'health_connect',
      isDemo: false,
      pulseBpm,
      spo2Pct,
      stressLevel: this.estimateStress(hrvMs),
      hrvMs,
      calories: watchCalories ?? calculated,
      laps: ctx.laps,
      readingAgeSeconds,
      statusMessage: noSamples
        ? 'No recent Health Connect samples yet.'
        : delayed
        ? `Delayed sync (${Math.round((readingAgeSeconds || 0) / 60)} min ago)`
        : 'Live from Health Connect',
      errorCode: noSamples ? 'no_samples' : delayed ? 'delayed_sync' : null,
    };
  }

  async openSettings(): Promise<void> {
    if (Capacitor.isNativePlatform()) {
      await Health.openHealthConnectSettings();
    }
  }

  async showPrivacyPolicy(): Promise<void> {
    if (Capacitor.isNativePlatform()) {
      await Health.showPrivacyPolicy();
    }
  }
}

export function createHealthSource(mode: HealthSourceMode): HealthSource {
  return mode === 'health_connect' ? new HealthConnectSource() : new DemoSource();
}

export function checkSafetyAlert(snapshot: HealthSnapshot, age: number): string | null {
  // Only alert on real Health Connect readings (never fabricate danger on Demo)
  if (snapshot.isDemo) return null;
  const maxPulseThreshold = 0.9 * (220 - age);
  if (snapshot.spo2Pct !== null && snapshot.spo2Pct < 92) {
    return 'Your SpO2 reading is below 92%. Consider pausing to rest and check how you feel.';
  }
  if (snapshot.pulseBpm !== null && snapshot.pulseBpm > maxPulseThreshold) {
    return `Your pulse is above 90% of your age-estimated max (${Math.round(
      maxPulseThreshold
    )} bpm). Consider pausing to rest.`;
  }
  return null;
}
