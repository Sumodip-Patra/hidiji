import { Check, Flame, MessageCircle, Play, Plus, Swords, Trophy, UserPlus, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api';
import { AvatarBadge } from '../components/AvatarBadge';
import { CustomExerciseCard } from '../components/CustomExerciseCard';
import type {
  ChallengeItem,
  Exercise,
  FriendPublic,
  FriendsResponse,
  LeaderboardEntry,
  Plan,
} from '../types';

interface FriendsScreenProps {
  onOpenChat: (friend: FriendPublic) => void;
  onStartPlan: (plan: Plan) => void;
  refreshTick: number;
}

const DURATIONS = [
  { minutes: 15, label: '15 min' },
  { minutes: 60, label: '1 hour' },
  { minutes: 360, label: '6 hours' },
  { minutes: 1440, label: '24 hours' },
  { minutes: 4320, label: '3 days' },
];

function formatRemaining(endsAtIso: string): string {
  const diffMs = Date.parse(endsAtIso) - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 'Time ended';
  const totalMins = Math.ceil(diffMs / 60000);
  if (totalMins < 60) return `${totalMins}m left`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs < 24) return `${hrs}h ${mins}m left`;
  const days = Math.floor(hrs / 24);
  return `${days}d ${hrs % 24}h left`;
}

function JuiceJar({ total, target }: { total: number; target: number }) {
  const pct = Math.max(0, Math.min(1, total / Math.max(target, 1)));
  const liquidHeight = Math.round(pct * 96);
  const liquidY = 122 - liquidHeight;

  return (
    <svg width="108" height="142" viewBox="0 0 108 142" role="img" aria-label={`Co-op juice jar at ${total} of ${target}`}>
      <defs>
        <clipPath id="jar-clip">
          <rect x="20" y="26" width="68" height="96" rx="18" />
        </clipPath>
      </defs>
      <rect x="26" y="8" width="56" height="16" rx="7" fill="#FF6B5E" stroke="#2B2440" strokeWidth="3.5" />
      <rect x="18" y="24" width="72" height="100" rx="20" fill="#FFF8EC" stroke="#2B2440" strokeWidth="3.5" />
      <g clipPath="url(#jar-clip)">
        <rect x="20" y={liquidY} width="68" height={liquidHeight + 6} fill="#12B5A5" />
        <ellipse cx="54" cy={liquidY} rx="34" ry="6" fill="#3CD4C5" />
        <circle cx="38" cy={Math.min(116, liquidY + 18)} r="4" fill="#fff" opacity="0.55" />
        <circle cx="68" cy={Math.min(112, liquidY + 32)} r="5" fill="#fff" opacity="0.45" />
      </g>
      <text x="54" y="80" textAnchor="middle" fontWeight="900" fontSize="18" fill="#2B2440">
        {total}
      </text>
      <text x="54" y="96" textAnchor="middle" fontWeight="800" fontSize="10" fill="#2B2440">
        / {target}
      </text>
    </svg>
  );
}

export function FriendsScreen({ onOpenChat, onStartPlan, refreshTick }: FriendsScreenProps) {
  const [data, setData] = useState<FriendsResponse | null>(null);
  const [board, setBoard] = useState<LeaderboardEntry[]>([]);
  const [suggestions, setSuggestions] = useState<FriendPublic[]>([]);
  const [challenges, setChallenges] = useState<ChallengeItem[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [weekRange, setWeekRange] = useState('');
  const [username, setUsername] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // 1v1 challenge builder state
  const [showChallengeForm, setShowChallengeForm] = useState(false);
  const [chFriendId, setChFriendId] = useState<string>('');
  const [chExerciseId, setChExerciseId] = useState<string>('plank');
  const [chSets, setChSets] = useState('3');
  const [chReps, setChReps] = useState('12');
  const [chDuration, setChDuration] = useState('60');
  const [chSending, setChSending] = useState(false);
  const [showChCustomEx, setShowChCustomEx] = useState(false);

  // Duel quick custom-exercise workout state
  const [showDuelWorkout, setShowDuelWorkout] = useState(false);
  const [duelExerciseId, setDuelExerciseId] = useState('plank');
  const [duelSets, setDuelSets] = useState('3');
  const [duelReps, setDuelReps] = useState('12');
  const [showDuelCustomEx, setShowDuelCustomEx] = useState(false);
  const [startingDuel, setStartingDuel] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [fr, lb, sug, ch, ex] = await Promise.all([
        api.friends(),
        api.leaderboard(),
        api.friendSuggestions().catch(() => [] as FriendPublic[]),
        api.challenges().catch(() => [] as ChallengeItem[]),
        api.exercises().catch(() => [] as Exercise[]),
      ]);
      setData(fr);
      setBoard(lb.entries);
      setSuggestions(sug);
      setChallenges(ch);
      setExercises(ex);
      setWeekRange(`${lb.week_start} → ${lb.week_end}`);
      if (!chFriendId && fr.accepted.length > 0) {
        setChFriendId(String(fr.accepted[0].friend.id));
      }
      if (ex.length > 0 && !ex.some((e) => e.id === chExerciseId)) {
        setChExerciseId(ex[0].id);
      }
      if (ex.length > 0 && !ex.some((e) => e.id === duelExerciseId)) {
        setDuelExerciseId(ex[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load friends');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [refreshTick]);

  const sendRequestTo = async (targetUsername: string) => {
    const clean = targetUsername.trim().toLowerCase();
    if (!clean) return;
    setNotice('');
    setError('');
    try {
      const res = await api.sendFriendRequest(clean);
      setNotice(
        res.status === 'already_friends'
          ? 'You are already friends!'
          : `Friend request sent to @${clean}!`
      );
      setUsername('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add friend');
    }
  };

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    await sendRequestTo(username);
  };

  const handleAccept = async (id: number) => {
    try {
      await api.acceptFriendRequest(id);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not accept request');
    }
  };

  const handleCreateChallenge = async (e: FormEvent) => {
    e.preventDefault();
    if (!chFriendId) {
      setError('Pick a friend to invite to a 1v1 challenge.');
      return;
    }
    setChSending(true);
    setError('');
    setNotice('');
    try {
      await api.createChallenge({
        friend_id: Number(chFriendId),
        exercise_id: chExerciseId,
        sets: Math.min(6, Math.max(1, Number(chSets) || 3)),
        reps: Math.min(30, Math.max(1, Number(chReps) || 12)),
        rest_seconds: 45,
        duration_minutes: Number(chDuration) || 60,
      });
      setNotice('1v1 challenge invite sent! Waiting for your friend to accept.');
      setShowChallengeForm(false);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create 1v1 challenge');
    } finally {
      setChSending(false);
    }
  };

  const handleAcceptChallenge = async (id: number) => {
    try {
      await api.acceptChallenge(id);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not accept 1v1 challenge');
    }
  };

  const handleDeclineChallenge = async (id: number) => {
    try {
      await api.declineChallenge(id);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not decline 1v1 challenge');
    }
  };

  const handleStartDuelWorkout = async (e: FormEvent) => {
    e.preventDefault();
    const ex = exercises.find((x) => x.id === duelExerciseId);
    if (!ex) return;
    setStartingDuel(true);
    setError('');
    try {
      const plan = await api.createPlan({
        title: `Duel: ${ex.name}`,
        description: 'Quick duel session',
        focus: ex.body_part,
        items: [
          {
            exercise_id: ex.id,
            sets: Math.min(6, Math.max(1, Number(duelSets) || 3)),
            reps: Math.min(30, Math.max(1, Number(duelReps) || 12)),
            rest_seconds: 45,
          },
        ],
      });
      onStartPlan(plan);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start duel workout');
    } finally {
      setStartingDuel(false);
    }
  };

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Friends &amp; Duels</h1>
          <p className="page-subtitle">Weekly Monday–Sunday scores (IST)</p>
        </div>
      </header>

      <div className="screen-content">
        <form className="card row" onSubmit={handleAdd}>
          <input
            id="friend-username"
            name="friend_username"
            className="input"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Add friend by username"
            aria-label="Friend username"
          />
          <button type="submit" className="btn btn-primary" style={{ flexShrink: 0 }}>
            <UserPlus size={18} /> Add
          </button>
        </form>

        {notice && (
          <div className="disclaimer-box" style={{ background: '#D7F5F2', borderColor: '#12B5A5', color: '#0B5A53' }}>
            {notice}
          </div>
        )}
        {error && <div className="error-box" role="alert">{error}</div>}
        {loading && <div className="card loading-box">Loading friends &amp; leaderboard…</div>}

        {/* 1v1 challenge mode */}
        {!loading && data && (
          <div className="card" style={{ display: 'grid', gap: 12 }}>
            <div className="row-between">
              <div className="row" style={{ gap: 6 }}>
                <Flame size={20} color="#FF6B5E" />
                <strong style={{ fontSize: '1.1rem' }}>1v1 challenge</strong>
              </div>
              {data.accepted.length > 0 && (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ minHeight: 40, padding: '6px 12px', fontSize: '0.86rem' }}
                  onClick={() => setShowChallengeForm((v) => !v)}
                >
                  {showChallengeForm ? 'Cancel' : '+ Invite friend'}
                </button>
              )}
            </div>
            <p className="muted" style={{ margin: 0, fontSize: '0.82rem', fontWeight: 700 }}>
              Both players do the exact same exercise within the time limit. Highest score wins — only one winner!
            </p>

            {showChallengeForm && data.accepted.length > 0 && (
              <form
                onSubmit={handleCreateChallenge}
                style={{
                  background: '#FFF8EC',
                  border: '1.5px solid #EDE2CF',
                  borderRadius: 14,
                  padding: 12,
                  display: 'grid',
                  gap: 10,
                }}
              >
                <div className="field">
                  <label htmlFor="ch-friend">Invite friend</label>
                  <select
                    id="ch-friend"
                    className="select"
                    value={chFriendId}
                    onChange={(e) => setChFriendId(e.target.value)}
                  >
                    {data.accepted.map((a) => (
                      <option key={a.friend.id} value={a.friend.id}>
                        {a.friend.name} (@{a.friend.username})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <div className="row-between">
                    <label htmlFor="ch-exercise">Shared exercise (both players must do this)</label>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ minHeight: 32, padding: '2px 8px', fontSize: '0.8rem', color: '#0D8E82' }}
                      onClick={() => setShowChCustomEx((v) => !v)}
                    >
                      <Plus size={14} /> Custom exercise
                    </button>
                  </div>
                  <select
                    id="ch-exercise"
                    className="select"
                    value={chExerciseId}
                    onChange={(e) => setChExerciseId(e.target.value)}
                  >
                    {exercises.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name} ({ex.body_part}){ex.is_custom ? ' ★' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {showChCustomEx && (
                  <CustomExerciseCard
                    onCancel={() => setShowChCustomEx(false)}
                    onCreated={(ex) => {
                      setExercises((prev) => [ex, ...prev]);
                      setChExerciseId(ex.id);
                      setShowChCustomEx(false);
                    }}
                  />
                )}

                <div className="grid-3">
                  <div className="field">
                    <label htmlFor="ch-sets">Sets</label>
                    <input
                      id="ch-sets"
                      className="input"
                      type="number"
                      min={1}
                      max={6}
                      value={chSets}
                      onChange={(e) => setChSets(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="ch-reps">Reps</label>
                    <input
                      id="ch-reps"
                      className="input"
                      type="number"
                      min={1}
                      max={30}
                      value={chReps}
                      onChange={(e) => setChReps(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="ch-duration">Period</label>
                    <select
                      id="ch-duration"
                      className="select"
                      value={chDuration}
                      onChange={(e) => setChDuration(e.target.value)}
                    >
                      {DURATIONS.map((d) => (
                        <option key={d.minutes} value={d.minutes}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button type="submit" className="btn btn-primary btn-block" disabled={chSending}>
                  {chSending ? 'Sending invite…' : 'Send 1v1 challenge invite'}
                </button>
              </form>
            )}

            {challenges.length === 0 && !showChallengeForm && (
              <div className="empty-box" style={{ padding: '10px 6px' }}>
                {data.accepted.length > 0
                  ? 'No 1v1 challenges yet. Tap "+ Invite friend" to start one!'
                  : 'Add and accept a friend below to start a 1v1 challenge.'}
              </div>
            )}

            {challenges.map((ch) => (
              <div
                key={ch.id}
                style={{
                  background: ch.status === 'completed' ? '#FFF1C2' : '#FFF8EC',
                  border: '2px solid #EDE2CF',
                  borderRadius: 16,
                  padding: 12,
                  display: 'grid',
                  gap: 8,
                }}
              >
                <div className="row-between">
                  <strong>
                    1v1 challenge vs {ch.friend?.name || 'Friend'}
                  </strong>
                  <span
                    className={`badge ${
                      ch.status === 'accepted'
                        ? 'badge-teal'
                        : ch.status === 'completed'
                        ? 'badge-yellow'
                        : 'badge-coral'
                    }`}
                    style={{ textTransform: 'capitalize' }}
                  >
                    {ch.status === 'accepted' ? formatRemaining(ch.ends_at) : ch.status}
                  </span>
                </div>

                <div style={{ fontSize: '0.88rem', fontWeight: 800 }}>
                  Exercise: {ch.exercise_name} · {ch.sets}×{ch.reps} · {ch.duration_minutes} min
                </div>

                <div className="grid-2" style={{ textAlign: 'center' }}>
                  <div style={{ background: '#FFE4E0', borderRadius: 10, padding: '6px 10px' }}>
                    <div style={{ fontSize: '0.74rem', fontWeight: 800, color: '#A83026' }}>You</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 900 }}>{ch.my_score} pts</div>
                  </div>
                  <div style={{ background: '#D7F5F2', borderRadius: 10, padding: '6px 10px' }}>
                    <div style={{ fontSize: '0.74rem', fontWeight: 800, color: '#0D8E82' }}>
                      {ch.friend?.name.split(' ')[0] || 'Friend'}
                    </div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 900 }}>{ch.friend_score} pts</div>
                  </div>
                </div>

                {ch.is_incoming && (
                  <div className="grid-2">
                    <button
                      type="button"
                      className="btn btn-teal"
                      onClick={() => handleAcceptChallenge(ch.id)}
                    >
                      <Check size={16} /> Accept
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={() => handleDeclineChallenge(ch.id)}
                    >
                      <X size={16} /> Decline
                    </button>
                  </div>
                )}

                {ch.status === 'accepted' && ch.plan && (
                  <button
                    type="button"
                    className="btn btn-primary btn-block"
                    onClick={() => onStartPlan(ch.plan!)}
                  >
                    <Play size={18} /> Start 1v1 challenge
                  </button>
                )}

                {ch.status === 'completed' && (
                  <div style={{ fontWeight: 900, fontSize: '0.92rem', textAlign: 'center' }}>
                    {ch.winner_name ? `🏆 Winner: ${ch.winner_name}` : 'No points scored'}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {!loading && data && data.incoming.length > 0 && (
          <div className="card" style={{ display: 'grid', gap: 10 }}>
            <strong>Incoming requests</strong>
            {data.incoming.map((req) => (
              <div key={req.friendship_id} className="row-between">
                <span>
                  <strong>{req.user.name}</strong>{' '}
                  <span className="muted">@{req.user.username}</span>
                </span>
                <button
                  type="button"
                  className="btn btn-teal"
                  onClick={() => handleAccept(req.friendship_id)}
                >
                  <Check size={18} /> Accept
                </button>
              </div>
            ))}
          </div>
        )}

        {!loading && suggestions.length > 0 && (
          <div className="card" style={{ display: 'grid', gap: 10 }}>
            <strong>Suggested friends</strong>
            {suggestions.map((sug) => (
              <div key={sug.id} className="row-between">
                <div className="row" style={{ gap: 10 }}>
                  <AvatarBadge name={sug.name} avatarUrl={sug.avatar_url} size={40} />
                  <div>
                    <div>
                      <strong>{sug.name}</strong>{' '}
                      <span className="muted">@{sug.username}</span>
                    </div>
                    {sug.mood && (
                      <div className="muted" style={{ fontSize: '0.76rem', fontWeight: 700, textTransform: 'capitalize' }}>
                        {sug.mood}{sug.about ? ` · ${sug.about.slice(0, 36)}` : ''}
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => sendRequestTo(sug.username)}
                >
                  <UserPlus size={16} /> Add
                </button>
              </div>
            ))}
          </div>
        )}

        {!loading && data && data.accepted.length === 0 && (
          <div className="card empty-box">
            No accepted friends yet. Add a buddy by username to start a duel and fill your juice jar!
          </div>
        )}

        {!loading &&
          data &&
          data.accepted.map((row) => (
            <div key={row.friendship_id} className="card" style={{ display: 'grid', gap: 12 }}>
              <div className="row-between">
                <div>
                  <div className="row" style={{ gap: 6 }}>
                    <Swords size={18} color="#FF6B5E" />
                    <strong style={{ fontSize: '1.1rem' }}>Duel vs {row.friend.name}</strong>
                  </div>
                  <div className="muted" style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                    @{row.friend.username}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => onOpenChat(row.friend)}
                >
                  <MessageCircle size={18} /> Chat
                </button>
              </div>

              <div className="row-between" style={{ alignItems: 'center' }}>
                <div style={{ flex: 1, display: 'grid', gap: 8 }}>
                  <div style={{ background: '#FFE4E0', borderRadius: 12, padding: '8px 12px' }}>
                    <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#A83026' }}>You</div>
                    <div style={{ fontSize: '1.45rem', fontWeight: 900 }}>{row.my_weekly_points} pts</div>
                  </div>
                  <div style={{ background: '#D7F5F2', borderRadius: 12, padding: '8px 12px' }}>
                    <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#0D8E82' }}>
                      {row.friend.name.split(' ')[0]}
                    </div>
                    <div style={{ fontSize: '1.45rem', fontWeight: 900 }}>{row.their_weekly_points} pts</div>
                  </div>
                </div>

                <div style={{ textAlign: 'center' }}>
                  <JuiceJar total={row.coop_total} target={row.coop_target} />
                  <div className="muted" style={{ fontSize: '0.76rem', fontWeight: 800 }}>
                    Co-op jar
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-teal btn-block"
                onClick={() => setShowDuelWorkout((v) => !v)}
              >
                <Play size={18} /> {showDuelWorkout ? 'Hide duel workout' : 'Boost duel score (pick/add exercise)'}
              </button>

              {showDuelWorkout && (
                <form
                  onSubmit={handleStartDuelWorkout}
                  style={{
                    background: '#FFF8EC',
                    border: '1.5px solid #EDE2CF',
                    borderRadius: 14,
                    padding: 12,
                    display: 'grid',
                    gap: 10,
                  }}
                >
                  <div className="field">
                    <div className="row-between">
                      <label htmlFor="duel-ex">Exercise for duel points</label>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ minHeight: 32, padding: '2px 8px', fontSize: '0.8rem', color: '#0D8E82' }}
                        onClick={() => setShowDuelCustomEx((v) => !v)}
                      >
                        <Plus size={14} /> Custom exercise
                      </button>
                    </div>
                    <select
                      id="duel-ex"
                      className="select"
                      value={duelExerciseId}
                      onChange={(e) => setDuelExerciseId(e.target.value)}
                    >
                      {exercises.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.name} ({ex.body_part}){ex.is_custom ? ' ★' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  {showDuelCustomEx && (
                    <CustomExerciseCard
                      onCancel={() => setShowDuelCustomEx(false)}
                      onCreated={(ex) => {
                        setExercises((prev) => [ex, ...prev]);
                        setDuelExerciseId(ex.id);
                        setShowDuelCustomEx(false);
                      }}
                    />
                  )}

                  <div className="grid-2">
                    <div className="field">
                      <label htmlFor="duel-sets">Sets</label>
                      <input
                        id="duel-sets"
                        className="input"
                        type="number"
                        min={1}
                        max={6}
                        value={duelSets}
                        onChange={(e) => setDuelSets(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="duel-reps">Reps</label>
                      <input
                        id="duel-reps"
                        className="input"
                        type="number"
                        min={1}
                        max={30}
                        value={duelReps}
                        onChange={(e) => setDuelReps(e.target.value)}
                      />
                    </div>
                  </div>
                  <button type="submit" className="btn btn-primary btn-block" disabled={startingDuel}>
                    {startingDuel ? 'Starting…' : 'Start duel workout'}
                  </button>
                </form>
              )}
            </div>
          ))}

        {!loading && board.length > 0 && (
          <div className="card" style={{ display: 'grid', gap: 10 }}>
            <div className="row-between">
              <div className="row" style={{ gap: 6 }}>
                <Trophy size={18} color="#D39600" />
                <strong>Leaderboard</strong>
              </div>
              <span className="muted" style={{ fontSize: '0.76rem', fontWeight: 700 }}>
                {weekRange}
              </span>
            </div>
            {board.map((e) => (
              <div
                key={e.id}
                className="row-between"
                style={{
                  background: e.is_me ? '#FFF1C2' : '#FFF8EC',
                  borderRadius: 12,
                  padding: '10px 12px',
                  fontWeight: 800,
                }}
              >
                <span>
                  #{e.rank} {e.name} {e.is_me ? '(You)' : ''}
                </span>
                <span>{e.weekly_points} pts</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
