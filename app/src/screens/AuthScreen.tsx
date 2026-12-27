import { useState, type FormEvent } from 'react';
import { api, setToken } from '../api';
import { HidiMascot } from '../components/HidiMascot';
import type { UserProfile } from '../types';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface AuthScreenProps {
  onAuthenticated: (user: UserProfile) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [step, setStep] = useState<1 | 2>(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [age, setAge] = useState('25');
  const [weightKg, setWeightKg] = useState('65');
  const [heightCm, setHeightCm] = useState('170');
  const [goal, setGoal] = useState('core_strength');
  const [experience, setExperience] = useState<'beginner' | 'intermediate' | 'advanced'>(
    'beginner'
  );
  const [injuries, setInjuries] = useState('');
  const [restDays, setRestDays] = useState<number[]>([6]);
  const [dailyTarget, setDailyTarget] = useState('30');

  const toggleRestDay = (dayIdx: number) => {
    setRestDays((prev) => {
      if (prev.includes(dayIdx)) return prev.filter((d) => d !== dayIdx);
      if (prev.length >= 3) return prev;
      return [...prev, dayIdx].sort((a, b) => a - b);
    });
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.login(username.trim(), password);
      setToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSignupNext = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (username.trim().length < 3) {
      setError('Username must be at least 3 characters.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setStep(2);
  };

  const handleSignupFinish = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const parsedAge = Number(age);
    if (!Number.isFinite(parsedAge) || parsedAge < 18) {
      setError('You must be at least 18 years old.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.signup({
        username: username.trim().toLowerCase(),
        password,
        name: name.trim() || username.trim(),
        age: parsedAge,
        weight_kg: Number(weightKg) || 65,
        height_cm: Number(heightCm) || 170,
        goal,
        experience,
        injuries: injuries.trim(),
        rest_days: restDays,
        daily_target_minutes: Number(dailyTarget) || 30,
      });
      setToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign up failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-shell no-tabs">
      <div className="screen-content" style={{ paddingTop: 24 }}>
        <div style={{ textAlign: 'center', marginBottom: 4 }}>
          <HidiMascot mood="cheering" size={116} />
          <h1 className="page-title" style={{ fontSize: '2rem', marginTop: 4 }}>
            Hidiji
          </h1>
          <p className="page-subtitle">Joyful workouts, live tracking &amp; friend duels</p>
        </div>

        <div className="grid-2">
          <button
            type="button"
            className={`btn ${mode === 'login' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            Log in
          </button>
          <button
            type="button"
            className={`btn ${mode === 'signup' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => {
              setMode('signup');
              setStep(1);
              setError('');
            }}
          >
            Sign up
          </button>
        </div>

        {error && <div className="error-box" role="alert">{error}</div>}

        {mode === 'login' ? (
          <form className="card" onSubmit={handleLogin} style={{ display: 'grid', gap: 12 }}>
            <div className="field">
              <label htmlFor="login-username">Username</label>
              <input
                id="login-username"
                className="input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                autoComplete="username"
                required
              />
            </div>
            <div className="field">
              <label htmlFor="login-password">Password</label>
              <input
                id="login-password"
                className="input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                autoComplete="current-password"
                required
              />
            </div>
            <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
              {loading ? 'Logging in…' : 'Let’s move!'}
            </button>
          </form>
        ) : step === 1 ? (
          <form className="card" onSubmit={handleSignupNext} style={{ display: 'grid', gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Step 1 of 2: Create account</h2>
            <div className="field">
              <label htmlFor="su-username">Username</label>
              <input
                id="su-username"
                name="username"
                className="input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="maya_fit"
                autoComplete="username"
                required
              />
            </div>
            <div className="field">
              <label htmlFor="su-password">Password (6+ chars)</label>
              <input
                id="su-password"
                name="password"
                className="input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                required
              />
            </div>
            <button type="submit" className="btn btn-primary btn-block">
              Next: About you
            </button>
          </form>
        ) : (
          <form className="card" onSubmit={handleSignupFinish} style={{ display: 'grid', gap: 12 }}>
            <div className="row-between">
              <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Step 2 of 2: Your goals</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setStep(1)}>
                Back
              </button>
            </div>
            <div className="field">
              <label htmlFor="su-name">Name</label>
              <input
                id="su-name"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Maya"
                required
              />
            </div>
            <div className="grid-3">
              <div className="field">
                <label htmlFor="su-age">Age (18+)</label>
                <input
                  id="su-age"
                  className="input"
                  type="number"
                  min={18}
                  max={100}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="su-weight">Weight (kg)</label>
                <input
                  id="su-weight"
                  className="input"
                  type="number"
                  min={26}
                  max={299}
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="su-height">Height (cm)</label>
                <input
                  id="su-height"
                  className="input"
                  type="number"
                  min={101}
                  max={259}
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="grid-2">
              <div className="field">
                <label htmlFor="su-goal">Goal</label>
                <select id="su-goal" className="select" value={goal} onChange={(e) => setGoal(e.target.value)}>
                  <option value="core_strength">Core strength</option>
                  <option value="abs_definition">Stronger abs</option>
                  <option value="build_arms">Stronger biceps</option>
                  <option value="general_fitness">Daily energy</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="su-exp">Experience</label>
                <select
                  id="su-exp"
                  className="select"
                  value={experience}
                  onChange={(e) =>
                    setExperience(e.target.value as 'beginner' | 'intermediate' | 'advanced')
                  }
                >
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label htmlFor="su-injuries">Injuries (kept private)</label>
              <input
                id="su-injuries"
                className="input"
                value={injuries}
                onChange={(e) => setInjuries(e.target.value)}
                placeholder="None"
              />
            </div>
            <div className="field">
              <label htmlFor="su-target">Daily active-minute target</label>
              <input
                id="su-target"
                className="input"
                type="number"
                min={10}
                max={180}
                value={dailyTarget}
                onChange={(e) => setDailyTarget(e.target.value)}
                required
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
            <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
              {loading ? 'Creating account…' : 'Start with Hidi!'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
