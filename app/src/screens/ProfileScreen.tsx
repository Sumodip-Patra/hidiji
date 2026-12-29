import { ArrowLeft, Camera, LogOut } from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { api } from '../api';
import { AVATAR_PRESETS, AvatarBadge } from '../components/AvatarBadge';
import type { UserProfile } from '../types';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MOODS = [
  { id: 'energized', label: 'Energized' },
  { id: 'focused', label: 'Focused' },
  { id: 'chill', label: 'Chill' },
  { id: 'sore', label: 'Sore' },
  { id: 'unstoppable', label: 'Unstoppable' },
];

interface ProfileScreenProps {
  user: UserProfile;
  onUpdated: (user: UserProfile) => void;
  onBack: () => void;
  onLogout: () => void;
}

function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => reject(new Error('Could not read image'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

export function ProfileScreen({ user, onUpdated, onBack, onLogout }: ProfileScreenProps) {
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email || '');
  const [mood, setMood] = useState(user.mood || 'energized');
  const [about, setAbout] = useState(user.about || '');
  const [avatarUrl, setAvatarUrl] = useState(user.avatar_url || 'preset:coral');
  const [targetMinutes, setTargetMinutes] = useState(String(user.daily_target_minutes));
  const [restDays, setRestDays] = useState<number[]>(user.rest_days || []);
  const [injuries, setInjuries] = useState(user.injuries || '');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      setAvatarUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load photo');
    }
  };

  const toggleRestDay = (dayIdx: number) => {
    setRestDays((prev) => {
      if (prev.includes(dayIdx)) return prev.filter((d) => d !== dayIdx);
      if (prev.length >= 3) return prev;
      return [...prev, dayIdx].sort((a, b) => a - b);
    });
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Display name cannot be empty.');
      return;
    }
    setSaving(true);
    setNotice('');
    setError('');
    try {
      const updated = await api.updateMe({
        name: name.trim(),
        email: email.trim(),
        mood,
        about: about.trim(),
        avatar_url: avatarUrl,
        daily_target_minutes: Math.min(180, Math.max(10, Number(targetMinutes) || 30)),
        rest_days: restDays,
        injuries: injuries.trim(),
      });
      onUpdated(updated);
      setNotice('Profile updated!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="app-shell no-tabs">
      <header className="page-header">
        <div className="row">
          <button
            type="button"
            className="btn btn-outline"
            style={{ minWidth: 48, padding: 10 }}
            aria-label="Back to Home"
            onClick={onBack}
          >
            <ArrowLeft size={20} />
          </button>
          <div>
            <h1 className="page-title" style={{ fontSize: '1.3rem' }}>My Profile</h1>
            <p className="page-subtitle">@{user.username}</p>
          </div>
        </div>
      </header>

      <div className="screen-content">
        {error && <div className="error-box" role="alert">{error}</div>}
        {notice && (
          <div className="disclaimer-box" style={{ background: '#D7F5F2', borderColor: '#12B5A5', color: '#0B5A53' }}>
            {notice}
          </div>
        )}

        <form className="card" onSubmit={handleSave} style={{ display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <AvatarBadge name={name || user.username} avatarUrl={avatarUrl} size={74} />
            <div style={{ flex: 1, display: 'grid', gap: 8 }}>
              <label className="btn btn-outline" style={{ cursor: 'pointer', minHeight: 44 }}>
                <Camera size={18} /> Upload photo
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                  style={{ display: 'none' }}
                />
              </label>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {AVATAR_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-label={`${p.label} avatar`}
                    onClick={() => setAvatarUrl(p.id)}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      background: p.bg,
                      border: avatarUrl === p.id ? '3px solid #2B2440' : '2px solid #EDE2CF',
                      cursor: 'pointer',
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="field">
            <label htmlFor="prof-name">Name</label>
            <input
              id="prof-name"
              name="name"
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="prof-email">Email (private)</label>
            <input
              id="prof-email"
              name="email"
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>

          <div className="field">
            <label>Current mood</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {MOODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`pill-toggle ${mood === m.id ? 'active' : ''}`}
                  onClick={() => setMood(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label htmlFor="prof-about">About</label>
            <textarea
              id="prof-about"
              name="about"
              className="textarea"
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              placeholder="Share your fitness vibe or favorite workout…"
              maxLength={400}
            />
          </div>

          <div className="field">
            <label htmlFor="prof-target-min">Daily active-minute target</label>
            <input
              id="prof-target-min"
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
            <label htmlFor="prof-inj">Injuries (private)</label>
            <input
              id="prof-inj"
              name="injuries"
              className="input"
              value={injuries}
              onChange={(e) => setInjuries(e.target.value)}
              placeholder="None"
            />
          </div>

          <button type="submit" className="btn btn-primary btn-block" disabled={saving}>
            {saving ? 'Saving…' : 'Save profile'}
          </button>
        </form>

        <button type="button" className="btn btn-danger btn-block" onClick={onLogout}>
          <LogOut size={18} /> Log out
        </button>
      </div>
    </div>
  );
}
