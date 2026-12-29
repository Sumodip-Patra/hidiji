import { Bell, Check, Flame, LogOut, Settings, Sparkles, Trophy, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { AvatarBadge } from '../components/AvatarBadge';
import { HidiMascot } from '../components/HidiMascot';
import { createHealthSource } from '../health/HealthSource';
import type { AppNotification, HomeData, UserProfile } from '../types';

interface HomeScreenProps {
  user: UserProfile;
  notifications: AppNotification[];
  unreadCount: number;
  onRefreshNotifications: () => Promise<void>;
  onOpenProfile: () => void;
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
  notifications,
  unreadCount,
  onRefreshNotifications,
  onOpenProfile,
  onGoPlans,
  onLogout,
  refreshTick,
}: HomeScreenProps) {
  const [data, setData] = useState<HomeData | null>(null);
  const [coachLine, setCoachLine] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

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

  const handleAcceptFromNotif = async (notif: AppNotification) => {
    if (!notif.reference_id) return;
    try {
      if (notif.kind === 'challenge_invite') {
        await api.acceptChallenge(notif.reference_id);
      } else {
        await api.acceptFriendRequest(notif.reference_id);
      }
      await onRefreshNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not accept invitation');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.markAllNotificationsRead();
      await onRefreshNotifications();
    } catch {
      // ignore
    }
  };

  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const progress = data ? Math.max(0, Math.min(1, data.target_progress)) : 0;
  const dashOffset = circumference * (1 - progress);

  return (
    <>
      <header className="page-header">
        <button
          type="button"
          onClick={onOpenProfile}
          style={{
            background: 'transparent',
            border: 'none',
            padding: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            cursor: 'pointer',
            textAlign: 'left',
          }}
          aria-label="Open profile"
        >
          <AvatarBadge name={user.name} avatarUrl={user.avatar_url} size={46} />
          <div>
            <h1 className="page-title" style={{ fontSize: '1.3rem' }}>
              Hi, {user.name.split(' ')[0]}!
            </h1>
            <p className="page-subtitle" style={{ textTransform: 'capitalize' }}>
              Mood: {user.mood || 'energized'}
            </p>
          </div>
        </button>

        <div className="row" style={{ gap: 8 }}>
          <button
            type="button"
            className="btn btn-outline"
            style={{ minWidth: 48, padding: 10, position: 'relative' }}
            aria-label="Notifications"
            onClick={() => {
              setShowNotifications((v) => !v);
              setShowSettings(false);
            }}
          >
            <Bell size={20} />
            {unreadCount > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: 4,
                  right: 4,
                  minWidth: 18,
                  height: 18,
                  borderRadius: 999,
                  background: '#FF6B5E',
                  color: '#fff',
                  fontSize: '0.7rem',
                  fontWeight: 900,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '0 4px',
                }}
              >
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            className="btn btn-outline"
            style={{ minWidth: 48, padding: 10 }}
            aria-label="Open settings"
            onClick={() => {
              setShowSettings((s) => !s);
              setShowNotifications(false);
            }}
          >
            <Settings size={20} />
          </button>
        </div>
      </header>

      <div className="screen-content">
        {showNotifications && (
          <div className="card" style={{ display: 'grid', gap: 10 }}>
            <div className="row-between">
              <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Notifications</h2>
              <div className="row" style={{ gap: 6 }}>
                {unreadCount > 0 && (
                  <button type="button" className="btn btn-ghost" onClick={handleMarkAllRead}>
                    Mark read
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setShowNotifications(false)}
                >
                  Close
                </button>
              </div>
            </div>

            {notifications.length === 0 ? (
              <div className="empty-box" style={{ padding: 12 }}>
                No notifications yet.
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  style={{
                    background: n.is_read ? '#FFF8EC' : '#FFE4E0',
                    borderRadius: 12,
                    padding: '10px 12px',
                    display: 'grid',
                    gap: 8,
                  }}
                >
                  <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>{n.message}</div>
                  {(n.kind === 'friend_request' || n.kind === 'challenge_invite') &&
                    !n.is_read &&
                    n.reference_id && (
                      <button
                        type="button"
                        className="btn btn-teal"
                        style={{ minHeight: 40, padding: '6px 12px', fontSize: '0.88rem' }}
                        onClick={() => handleAcceptFromNotif(n)}
                      >
                        <Check size={16} />{' '}
                        {n.kind === 'challenge_invite'
                          ? 'Accept 1v1 challenge'
                          : 'Accept friend request'}
                      </button>
                    )}
                </div>
              ))
            )}
          </div>
        )}

        {showSettings && (
          <div className="card" style={{ display: 'grid', gap: 12 }}>
            <div className="row-between">
              <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Settings &amp; Health Connect</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setShowSettings(false)}>
                Close
              </button>
            </div>
            <button type="button" className="btn btn-primary btn-block" onClick={onOpenProfile}>
              <User size={18} /> Manage profile &amp; photo
            </button>
            <div className="disclaimer-box">
              <strong>Privacy &amp; Health Connect:</strong> Hidiji reads heart rate, SpO2, HRV, and
              calories only during your sessions. Friends never see your email, weight, height,
              injuries, or raw health readings.
            </div>
            <div className="grid-2">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => createHealthSource().openSettings?.()}
              >
                Open Settings
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => createHealthSource().showPrivacyPolicy?.()}
              >
                Privacy Details
              </button>
            </div>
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
