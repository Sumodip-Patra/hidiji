import { Eye, EyeOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api, setToken } from '../api';
import { HidiMascot } from '../components/HidiMascot';
import type { UserProfile } from '../types';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const USERNAME_RE = /^[a-z0-9_.-]+$/;

interface AuthScreenProps {
  onAuthenticated: (user: UserProfile) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [step, setStep] = useState<1 | 2>(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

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
    const cleanUser = username.trim().toLowerCase();
    if (!cleanUser || !password) {
      setError('Enter both username and password.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.login(cleanUser, password);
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
    const cleanUser = username.trim().toLowerCase();
    if (cleanUser.length < 3 || cleanUser.length > 40) {
      setError('Username must be between 3 and 40 characters.');
      return;
    }
    if (!USERNAME_RE.test(cleanUser)) {
      setError('Username can only use letters, numbers, ".", "_", or "-" (no spaces).');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setUsername(cleanUser);
    setStep(2);
  };

  const handleSignupFinish = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanUser = username.trim().toLowerCase();
    const parsedAge = Number(age);
    const parsedWeight = Number(weightKg);
    const parsedHeight = Number(heightCm);
    const parsedTarget = Number(dailyTarget);

    if (!name.trim()) {
      setError('Please enter your display name.');
      return;
    }
    if (!Number.isFinite(parsedAge) || parsedAge < 18 || parsedAge > 100) {
      setError('Age must be between 18 and 100.');
      return;
    }
    if (!Number.isFinite(parsedWeight) || parsedWeight <= 25 || parsedWeight >= 300) {
      setError('Weight must be between 26 kg and 299 kg.');
      return;
    }
    if (!Number.isFinite(parsedHeight) || parsedHeight <= 100 || parsedHeight >= 260) {
      setError('Height must be between 101 cm and 259 cm.');
      return;
    }
    if (!Number.isFinite(parsedTarget) || parsedTarget < 10 || parsedTarget > 180) {
      setError('Daily active-minute target must be between 10 and 180 minutes.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.signup({
        username: cleanUser,
        password,
        name: name.trim(),
        age: Math.round(parsedAge),
        weight_kg: parsedWeight,
        height_cm: parsedHeight,
        goal,
        experience,
        injuries: injuries.trim(),
        rest_days: restDays,
        daily_target_minutes: Math.round(parsedTarget),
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
      <div className="screen-content" style={{ paddingTop: 22 }}>
        <div style={{ textAlign: 'center', marginBottom: 4 }}>
          <HidiMascot mood="cheering" size={112} />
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

        {error && (
          <div className="error-box" role="alert">
            {error}
          </div>
        )}

        {mode === 'login' ? (
          <form className="card" onSubmit={handleLogin} style={{ display: 'grid', gap: 12 }}>
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Welcome back</h2>
            <div className="field">
              <label htmlFor="login-username">Username</label>
              <input
                id="login-username"
                name="username"
                className="input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                autoComplete="username"
                autoCapitalize="none"
                required
              />
            </div>
            <div className="field">
              <label htmlFor="login-password">Password</label>
              <div className="row" style={{ gap: 8 }}>
                <input
                  id="login-password"
                  name="password"
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ minWidth: 48, padding: 10 }}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
              {loading ? 'Logging in…' : 'Let’s move!'}
            </button>
          </form>
        ) : step === 1 ? (
          <form className="card" onSubmit={handleSignupNext} style={{ display: 'grid', gap: 12 }}>
            <div className="row-between">
              <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Create account</h2>
              <span className="badge badge-teal">Step 1 of 2</span>
            </div>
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
                autoCapitalize="none"
                required
              />
              <span className="muted" style={{ fontSize: '0.76rem', fontWeight: 700 }}>
                3–40 chars · letters, numbers, ., _, or - (no spaces)
              </span>
            </div>
            <div className="field">
              <label htmlFor="su-password">Password (6+ characters)</label>
              <div className="row" style={{ gap: 8 }}>
                <input
                  id="su-password"
                  name="password"
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  autoComplete="new-password"
                  required
                />
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ minWidth: 48, padding: 10 }}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            <button type="submit" className="btn btn-primary btn-block">
              Next: Fitness profile
            </button>
          </form>
        ) : (
          <form className="card" onSubmit={handleSignupFinish} style={{ display: 'grid', gap: 12 }}>
            <div className="row-between">
              <div>
                <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Your fitness profile</h2>
                <span className="muted" style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                  Signing up as @{username}
                </span>
              </div>
              <button type="button" className="btn btn-ghost" onClick={() => setStep(1)}>
                Back
              </button>
            </div>
            <div className="field">
              <label htmlFor="su-name">Display name</label>
              <input
                id="su-name"
                name="name"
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
                  name="age"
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
                  name="weight_kg"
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
                  name="height_cm"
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
                <select
                  id="su-goal"
                  name="goal"
                  className="select"
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                >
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
                  name="experience"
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
                name="injuries"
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
                name="daily_target_minutes"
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
