import { Flame, LogOut, Settings, Sparkles, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { HidiMascot } from '../components/HidiMascot';
import { createHealthSource } from '../health/HealthSource';
import type { HealthSourceMode, HomeData, UserProfile } from '../types';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface HomeScreenProps {
  user: UserProfile;
  healthMode: HealthSourceMode;
  onChangeHealthMode: (mode: HealthSourceMode) => void;
  onUserUpdated: (user: UserProfile) => void;
  onGoPlans: () => void;
  onLogout: () => void;
  refreshTick: number;
}

const MOOD_LINES = {
  sleepy: 'Hidi is stretching awake. Ready for a quick warm-up?',
  ready: 'Nice momentum! Keep going to make Hidi cheer.',
  cheering: 'Woohoo! You are glowing today!',
  resting: 'Happy rest day! Recovery earns points too.',
};

export function HomeScreen({
  user,
  healthMode,
  onChangeHealthMode,
  onUserUpdated,
  onGoPlans,
  onLogout,
  refreshTick,
}: HomeScreenProps) {
  const [data, setData] = useState<HomeData | null>(null);
  const [coachLine, setCoachLine] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [targetMinutes, setTargetMinutes] = useState(String(user.daily_target_minutes));
  const [restDays, setRestDays] = useState<number[]>(user.rest_days || []);
  const [injuries, setInjuries] = useState(user.injuries || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');

  const toggleRestDay = (dayIdx: number) => {
    setRestDays((prev) => {
      if (prev.includes(dayIdx)) return prev.filter((d) => d !== dayIdx);
      if (prev.length >= 3) return prev;
      return [...prev, dayIdx].sort((a, b) => a - b);
    });
  };

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    setProfileNotice('');
    setError('');
    try {
      const updated = await api.updateMe({
        daily_target_minutes: Math.min(180, Math.max(10, Number(targetMinutes) || 30)),
        rest_days: restDays,
        injuries: injuries.trim(),
      });
      onUserUpdated(updated);
      setProfileNotice('Profile saved!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const loadHome = async () => {
    setLoading(true);
    setError('');
    try {
      const h = await api.home();
      setData(h);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load home dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHome();
  }, [refreshTick]);

  const askCoach = async () => {
    try {
      const res = await api.coachLine(
        `${user.name} has ${data?.today_points ?? 0} points today and a ${data?.streak ?? 0} day streak.`
      );
      setCoachLine(res.line);
    } catch {
      setCoachLine('One joyful rep at a time!');
    }
  };

  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const progress = data ? Math.max(0, Math.min(1, data.target_progress)) : 0;
  const dashOffset = circumference * (1 - progress);

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Hi, {user.name.split(' ')[0]}!</h1>
          <p className="page-subtitle">
            {healthMode === 'demo' ? 'Demo tracking mode' : 'Health Connect mode'}
          </p>
        </div>
        <div className="row">
          {healthMode === 'demo' && <span className="badge badge-demo">Demo</span>}
          <button
            type="button"
            className="btn btn-outline"
            style={{ minWidth: 48, padding: 10 }}
            aria-label="Open settings"
            onClick={() => setShowSettings((s) => !s)}
          >
            <Settings size={20} />
          </button>
        </div>
      </header>

      <div className="screen-content">
        {showSettings && (
          <div className="card" style={{ display: 'grid', gap: 12 }}>
            <div className="row-between">
              <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Settings &amp; Health Source</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setShowSettings(false)}>
                Close
              </button>
            </div>
            <div className="grid-2">
              <button
                type="button"
                className={`btn ${healthMode === 'demo' ? 'btn-yellow' : 'btn-outline'}`}
                onClick={() => onChangeHealthMode('demo')}
              >
                Demo mode
              </button>
              <button
                type="button"
                className={`btn ${healthMode === 'health_connect' ? 'btn-teal' : 'btn-outline'}`}
                onClick={() => onChangeHealthMode('health_connect')}
              >
                Health Connect
              </button>
            </div>
            <div className="disclaimer-box">
              <strong>Privacy &amp; Health Connect:</strong> Hidiji reads heart rate, SpO2, HRV, and
              calories only during your sessions. Friends never see your weight, height, injuries,
              or raw health readings.
            </div>
            {healthMode === 'health_connect' && (
              <div className="grid-2">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => createHealthSource('health_connect').openSettings?.()}
                >
                  Open Settings
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => createHealthSource('health_connect').showPrivacyPolicy?.()}
                >
                  Privacy Details
                </button>
              </div>
            )}
            <div className="field">
              <label htmlFor="prof-target">Daily active-minute target</label>
              <input
                id="prof-target"
                name="daily_target_minutes"
                className="input"
                type="number"
                min={10}
                max={180}
                value={targetMinutes}
                onChange={(e) => setTargetMinutes(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Rest days (pick up to 3)</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {WEEKDAYS.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    className={`pill-toggle ${restDays.includes(idx) ? 'active' : ''}`}
                    onClick={() => toggleRestDay(idx)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <label htmlFor="prof-injuries">Injuries (private)</label>
              <input
                id="prof-injuries"
                name="injuries"
                className="input"
                value={injuries}
                onChange={(e) => setInjuries(e.target.value)}
                placeholder="None"
              />
            </div>
            <button
              type="button"
              className="btn btn-teal btn-block"
              disabled={savingProfile}
              onClick={handleSaveProfile}
            >
              {savingProfile ? 'Saving…' : 'Save profile'}
            </button>
            {profileNotice && (
              <div className="disclaimer-box" style={{ background: '#D7F5F2', borderColor: '#12B5A5', color: '#0B5A53' }}>
                {profileNotice}
              </div>
            )}
            <button type="button" className="btn btn-danger btn-block" onClick={onLogout}>
              <LogOut size={18} /> Log out
            </button>
          </div>
        )}

        {loading && <div className="card loading-box">Loading today’s progress…</div>}
        {error && (
          <div className="error-box" role="alert">
            {error}{' '}
            <button type="button" className="btn btn-outline" style={{ marginTop: 8 }} onClick={loadHome}>
              Retry
            </button>
          </div>
        )}

        {data && (
          <>
            <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <HidiMascot mood={data.hidi_mood} size={108} />
              <div style={{ flex: 1 }}>
                <div className="row" style={{ marginBottom: 6, flexWrap: 'wrap' }}>
                  <span className="badge badge-teal" style={{ textTransform: 'capitalize' }}>
                    {data.hidi_mood}
                  </span>
                  {data.has_demo_points && <span className="badge badge-demo">Demo pts</span>}
                </div>
                <p style={{ margin: '0 0 8px', fontWeight: 800, fontSize: '0.98rem' }}>
                  {coachLine || MOOD_LINES[data.hidi_mood]}
                </p>
                <button type="button" className="btn btn-outline" style={{ minHeight: 40, padding: '6px 12px', fontSize: '0.85rem' }} onClick={askCoach}>
                  <Sparkles size={16} /> Cheer me on
                </button>
              </div>
            </div>

            <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
              <svg width="152" height="152" viewBox="0 0 152 152" role="img" aria-label="Daily active minute target ring">
                <circle
                  cx="76"
                  cy="76"
                  r={radius}
                  fill="none"
                  stroke="#EDE2CF"
                  strokeWidth="16"
                />
                <circle
                  cx="76"
                  cy="76"
                  r={radius}
                  fill="none"
                  stroke={data.is_rest_day ? '#12B5A5' : '#FF6B5E'}
                  strokeWidth="16"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  transform="rotate(-90 76 76)"
                />
                <text x="76" y="72" textAnchor="middle" fontSize="28" fontWeight="900" fill="#2B2440">
                  {data.is_rest_day ? 'REST' : `${Math.round(data.active_minutes)}`}
                </text>
                <text x="76" y="95" textAnchor="middle" fontSize="13" fontWeight="700" fill="#6A6180">
                  {data.is_rest_day ? 'day bonus!' : `/ ${data.daily_target_minutes} min`}
                </text>
              </svg>

              <div style={{ flex: 1, display: 'grid', gap: 10 }}>
                <div className="card-yellow" style={{ borderRadius: 14, padding: '10px 12px', border: '2px solid #F4D576' }}>
                  <div className="row" style={{ gap: 6, fontSize: '0.82rem', fontWeight: 800 }}>
                    <Trophy size={16} /> Today’s points
                  </div>
                  <div style={{ fontSize: '1.65rem', fontWeight: 900, lineHeight: 1.15 }}>
                    {data.today_points} <span style={{ fontSize: '0.9rem', fontWeight: 700 }}>/ 100</span>
                  </div>
                </div>
                <div style={{ background: '#FFE4E0', borderRadius: 14, padding: '10px 12px' }}>
                  <div className="row" style={{ gap: 6, fontSize: '0.82rem', fontWeight: 800, color: '#A83026' }}>
                    <Flame size={16} /> Streak
                  </div>
                  <div style={{ fontSize: '1.45rem', fontWeight: 900, lineHeight: 1.15, color: '#A83026' }}>
                    {data.streak} {data.streak === 1 ? 'day' : 'days'}
                  </div>
                </div>
              </div>
            </div>

            <div className="card">
              <div className="row-between" style={{ marginBottom: 8 }}>
                <strong>Today’s score breakdown</strong>
                <span className="muted" style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                  {data.date} (IST)
                </span>
              </div>
              <div className="grid-3" style={{ textAlign: 'center' }}>
                <div style={{ background: '#FFF8EC', borderRadius: 12, padding: 10 }}>
                  <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#FF6B5E' }}>
                    {data.active_score}
                  </div>
                  <div className="muted" style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                    Minutes /60
                  </div>
                </div>
                <div style={{ background: '#FFF8EC', borderRadius: 12, padding: 10 }}>
                  <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#12B5A5' }}>
                    {data.sets_score}
                  </div>
                  <div className="muted" style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                    Sets /25
                  </div>
                </div>
                <div style={{ background: '#FFF8EC', borderRadius: 12, padding: 10 }}>
                  <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#D39600' }}>
                    {data.bonus_score}
                  </div>
                  <div className="muted" style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                    Bonus /15
                  </div>
                </div>
              </div>
            </div>

            <button type="button" className="btn btn-primary btn-block" onClick={onGoPlans}>
              Start a workout
            </button>

            <div className="disclaimer-box">{data.disclaimer}</div>
          </>
        )}
      </div>
    </>
  );
}
