import { CheckCircle2, Flag, Pause, Play, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { ExerciseTutorial } from '../components/ExerciseTutorial';
import { HidiMascot } from '../components/HidiMascot';
import {
  calculateCalories,
  checkSafetyAlert,
  createHealthSource,
} from '../health/HealthSource';
import type { HealthSnapshot, HealthSourceMode, Plan, UserProfile } from '../types';

interface SessionScreenProps {
  user: UserProfile;
  plan: Plan;
  healthMode: HealthSourceMode;
  onExit: () => void;
  onCompleted: () => void;
}

const CONFETTI_COLORS = ['#FF6B5E', '#FFC93C', '#12B5A5', '#2B2440', '#FF9F96'];

export function SessionScreen({
  user,
  plan,
  healthMode,
  onExit,
  onCompleted,
}: SessionScreenProps) {
  const source = useMemo(() => createHealthSource(healthMode), [healthMode]);
  const sessionIdRef = useRef(`sess-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const startedAtRef = useRef(new Date().toISOString());

  const [itemIdx, setItemIdx] = useState(0);
  const [setNum, setSetNum] = useState(1);
  const [completedSets, setCompletedSets] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [restLeft, setRestLeft] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [laps, setLaps] = useState(0);

  const [snapshot, setSnapshot] = useState<HealthSnapshot | null>(null);
  const [safetyWarning, setSafetyWarning] = useState<string | null>(null);
  const [sourceNote, setSourceNote] = useState<string>('');
  const [readingsLog, setReadingsLog] = useState<Record<string, unknown>[]>([]);

  const [finished, setFinished] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [summaryPoints, setSummaryPoints] = useState<number | null>(null);
  const [syncError, setSyncError] = useState('');

  const plannedSets = plan.items.reduce((sum, it) => sum + it.sets, 0);
  const avgMet =
    plan.items.reduce((sum, it) => sum + (it.met_value || 3.8), 0) /
    Math.max(plan.items.length, 1);
  const currentItem = plan.items[itemIdx] || plan.items[0];
  const isResting = restLeft > 0;

  const sampleCtxRef = useRef({ elapsedSeconds, isResting, isPaused, laps });
  sampleCtxRef.current = { elapsedSeconds, isResting, isPaused, laps };

  useEffect(() => {
    let mounted = true;
    source.prepare().then((res) => {
      if (mounted && res.message) setSourceNote(res.message);
    });
    return () => {
      mounted = false;
    };
  }, [source]);

  // Workout + rest timer
  useEffect(() => {
    if (finished || isPaused) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
      setRestLeft((r) => (r > 0 ? r - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [finished, isPaused]);

  // Health sampling every 3 seconds
  useEffect(() => {
    if (finished) return;
    let active = true;
    const sampleOnce = async () => {
      const ctx = sampleCtxRef.current;
      const snap = await source.sample({
        elapsedSeconds: ctx.elapsedSeconds,
        activeMinutes: ctx.elapsedSeconds / 60,
        isResting: ctx.isResting,
        isPaused: ctx.isPaused,
        laps: ctx.laps,
        weightKg: user.weight_kg,
        avgMet,
        age: user.age,
      });
      if (!active) return;
      setSnapshot(snap);
      setSafetyWarning(checkSafetyAlert(snap, user.age));
      setReadingsLog((prev) => [
        ...prev.slice(-29),
        {
          recorded_at: new Date().toISOString(),
          pulse_bpm: snap.pulseBpm,
          spo2_pct: snap.spo2Pct,
          stress_level: snap.stressLevel,
          hrv_ms: snap.hrvMs,
          source: snap.source,
        },
      ]);
    };
    sampleOnce();
    const id = window.setInterval(sampleOnce, 3000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [source, user.weight_kg, user.age, avgMet, finished]);

  const completeSet = () => {
    const nextCompleted = completedSets + 1;
    setCompletedSets(nextCompleted);
    if (setNum < currentItem.sets) {
      setSetNum((n) => n + 1);
      setRestLeft(currentItem.rest_seconds);
    } else if (itemIdx < plan.items.length - 1) {
      setItemIdx((i) => i + 1);
      setSetNum(1);
      setRestLeft(currentItem.rest_seconds);
    } else {
      finishSession(nextCompleted);
    }
  };

  const finishSession = async (finalCompleted = completedSets) => {
    setFinished(true);
    setSyncing(true);
    setSyncError('');
    const activeMinutes = Math.round((elapsedSeconds / 60) * 10) / 10;
    const calories =
      snapshot?.calories ?? calculateCalories(avgMet, user.weight_kg, activeMinutes);

    try {
      const res = await api.syncSession({
        id: sessionIdRef.current,
        plan_id: plan.id,
        source: healthMode,
        started_at: startedAtRef.current,
        ended_at: new Date().toISOString(),
        active_minutes: activeMinutes,
        planned_sets: plannedSets,
        completed_sets: finalCompleted,
        laps_count: laps,
        calories,
        readings: readingsLog,
      });
      setSummaryPoints(res.daily_points.total_points);
      onCompleted();
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Could not sync session');
    } finally {
      setSyncing(false);
    }
  };

  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (finished) {
    return (
      <div className="app-shell no-tabs">
        <div className="confetti-layer" aria-hidden="true">
          {Array.from({ length: 24 }).map((_, i) => (
            <div
              key={i}
              className="confetti-piece"
              style={{
                left: `${(i * 4.2) % 100}%`,
                background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                animationDelay: `${(i % 6) * 0.14}s`,
              }}
            />
          ))}
        </div>

        <div className="screen-content" style={{ textAlign: 'center', paddingTop: 28 }}>
          <HidiMascot mood="cheering" size={140} />
          <h1 className="page-title" style={{ fontSize: '1.8rem' }}>
            Session complete!
          </h1>
          <p className="page-subtitle">
            {plan.title}{' '}
            {healthMode === 'demo' && <span className="badge badge-demo">Demo</span>}
          </p>

          <div className="card" style={{ display: 'grid', gap: 12 }}>
            <div className="grid-3">
              <div>
                <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#FF6B5E' }}>
                  {formatClock(elapsedSeconds)}
                </div>
                <div className="muted" style={{ fontSize: '0.8rem', fontWeight: 700 }}>Time</div>
              </div>
              <div>
                <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#12B5A5' }}>
                  {completedSets}/{plannedSets}
                </div>
                <div className="muted" style={{ fontSize: '0.8rem', fontWeight: 700 }}>Sets</div>
              </div>
              <div>
                <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#D39600' }}>
                  {snapshot?.calories !== null && snapshot?.calories !== undefined
                    ? snapshot.calories
                    : '--'}
                </div>
                <div className="muted" style={{ fontSize: '0.8rem', fontWeight: 700 }}>kcal</div>
              </div>
            </div>

            {syncing && <div className="muted">Syncing your points…</div>}
            {syncError && <div className="error-box">{syncError}</div>}
            {summaryPoints !== null && (
              <div className="card-yellow" style={{ borderRadius: 14, padding: 12, border: '2px solid #F4D576' }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 800 }}>Today’s server score</div>
                <div style={{ fontSize: '1.8rem', fontWeight: 900 }}>
                  {summaryPoints} / 100 pts
                </div>
              </div>
            )}
          </div>

          <button type="button" className="btn btn-primary btn-block" onClick={onExit}>
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell no-tabs">
      <header className="page-header">
        <div>
          <h1 className="page-title" style={{ fontSize: '1.25rem' }}>{plan.title}</h1>
          <p className="page-subtitle">
            {formatClock(elapsedSeconds)} · Set {completedSets}/{plannedSets}
          </p>
        </div>
        <div className="row">
          {healthMode === 'demo' && <span className="badge badge-demo">Demo</span>}
          <button
            type="button"
            className="btn btn-outline"
            style={{ minWidth: 48, padding: 10 }}
            aria-label="Close session"
            onClick={onExit}
          >
            <X size={20} />
          </button>
        </div>
      </header>

      <div className="screen-content">
        {safetyWarning && (
          <div className="error-box" role="alert">
            {safetyWarning}
          </div>
        )}

        <div className="card card-coral">
          <div className="row-between" style={{ marginBottom: 4 }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 800, opacity: 0.9 }}>
              Exercise {itemIdx + 1} of {plan.items.length}
            </span>
            <span style={{ fontSize: '0.85rem', fontWeight: 900 }}>
              Set {setNum} / {currentItem.sets}
            </span>
          </div>
          <h2 style={{ margin: '0 0 6px', fontSize: '1.5rem', fontWeight: 900 }}>
            {currentItem.name || currentItem.exercise_id}
          </h2>
          <p style={{ margin: '0 0 8px', fontWeight: 600, opacity: 0.95 }}>
            {currentItem.instruction}
          </p>
          <ExerciseTutorial
            exerciseId={currentItem.exercise_id}
            exerciseName={currentItem.name || currentItem.exercise_id}
          />
          <div style={{ fontSize: '1.2rem', fontWeight: 900 }}>
            Target: {currentItem.reps} reps
          </div>
        </div>

        {isResting && (
          <div className="card card-teal" style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '0.9rem', fontWeight: 800 }}>Rest timer</div>
            <div style={{ fontSize: '2.4rem', fontWeight: 900 }}>{formatClock(restLeft)}</div>
            <button
              type="button"
              className="btn"
              style={{ background: '#fff', color: '#0D8E82', marginTop: 6 }}
              onClick={() => setRestLeft(0)}
            >
              Skip rest
            </button>
          </div>
        )}

        <div className="card">
          <div className="row-between" style={{ marginBottom: 8 }}>
            <strong>Live readings</strong>
            <div className="row" style={{ gap: 6 }}>
              {healthMode === 'demo' ? (
                <span className="badge badge-demo">Demo</span>
              ) : (
                <span className="badge badge-teal">Health Connect</span>
              )}
            </div>
          </div>
          <div className="grid-2" style={{ gap: 8 }}>
            <div style={{ background: '#FFF8EC', borderRadius: 12, padding: 10 }}>
              <div className="muted" style={{ fontSize: '0.78rem', fontWeight: 700 }}>Pulse</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 900 }}>
                {snapshot?.pulseBpm !== null && snapshot?.pulseBpm !== undefined
                  ? `${snapshot.pulseBpm} bpm`
                  : '--'}
              </div>
            </div>
            <div style={{ background: '#FFF8EC', borderRadius: 12, padding: 10 }}>
              <div className="muted" style={{ fontSize: '0.78rem', fontWeight: 700 }}>SpO2</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 900 }}>
                {snapshot?.spo2Pct !== null && snapshot?.spo2Pct !== undefined
                  ? `${snapshot.spo2Pct}%`
                  : '--'}
              </div>
            </div>
            <div style={{ background: '#FFF8EC', borderRadius: 12, padding: 10 }}>
              <div className="muted" style={{ fontSize: '0.78rem', fontWeight: 700 }}>Stress</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 900, textTransform: 'capitalize' }}>
                {snapshot?.stressLevel || '--'}
              </div>
            </div>
            <div style={{ background: '#FFF8EC', borderRadius: 12, padding: 10 }}>
              <div className="muted" style={{ fontSize: '0.78rem', fontWeight: 700 }}>Calories</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 900 }}>
                {snapshot?.calories !== null && snapshot?.calories !== undefined
                  ? `${snapshot.calories} kcal`
                  : '--'}
              </div>
            </div>
          </div>
          <p className="muted" style={{ margin: '8px 0 0', fontSize: '0.78rem', fontWeight: 700 }}>
            {snapshot?.statusMessage || sourceNote}
            {snapshot?.readingAgeSeconds !== null &&
              snapshot?.readingAgeSeconds !== undefined &&
              snapshot.readingAgeSeconds > 10 &&
              ` · Reading age: ${snapshot.readingAgeSeconds}s`}
          </p>
          {healthMode === 'health_connect' &&
            (snapshot?.errorCode === 'not_installed' ||
              snapshot?.errorCode === 'permission_denied') && (
              <div className="grid-2" style={{ marginTop: 10 }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => source.openSettings?.()}
                >
                  Health Settings
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => source.showPrivacyPolicy?.()}
                >
                  Privacy Details
                </button>
              </div>
            )}
        </div>

        <button type="button" className="btn btn-primary btn-block" onClick={completeSet}>
          <CheckCircle2 size={20} /> Complete set {setNum}
        </button>

        <div className="grid-2">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setIsPaused((p) => !p)}
          >
            {isPaused ? <Play size={18} /> : <Pause size={18} />}
            {isPaused ? 'Resume' : 'Pause'}
          </button>
          <button
            type="button"
            className="btn btn-yellow"
            onClick={() => setLaps((l) => l + 1)}
          >
            <Flag size={18} /> Lap ({laps})
          </button>
        </div>

        <button
          type="button"
          className="btn btn-teal btn-block"
          onClick={() => finishSession(completedSets)}
        >
          Finish &amp; save session
        </button>

        <div className="disclaimer-box">
          General guidance, not medical advice. Stop if you feel pain or dizziness.
        </div>
      </div>
    </div>
  );
}
