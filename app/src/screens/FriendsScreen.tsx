import { Check, MessageCircle, Swords, Trophy, UserPlus } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api';
import { AvatarBadge } from '../components/AvatarBadge';
import type { FriendPublic, FriendsResponse, LeaderboardEntry } from '../types';

interface FriendsScreenProps {
  onOpenChat: (friend: FriendPublic) => void;
  refreshTick: number;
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
      {/* Jar lid */}
      <rect x="26" y="8" width="56" height="16" rx="7" fill="#FF6B5E" stroke="#2B2440" strokeWidth="3.5" />
      {/* Jar glass */}
      <rect x="18" y="24" width="72" height="100" rx="20" fill="#FFF8EC" stroke="#2B2440" strokeWidth="3.5" />
      {/* Filling juice */}
      <g clipPath="url(#jar-clip)">
        <rect x="20" y={liquidY} width="68" height={liquidHeight + 6} fill="#12B5A5" />
        <ellipse cx="54" cy={liquidY} rx="34" ry="6" fill="#3CD4C5" />
        <circle cx="38" cy={Math.min(116, liquidY + 18)} r="4" fill="#fff" opacity="0.55" />
        <circle cx="68" cy={Math.min(112, liquidY + 32)} r="5" fill="#fff" opacity="0.45" />
      </g>
      {/* Score text */}
      <text x="54" y="80" textAnchor="middle" fontWeight="900" fontSize="18" fill="#2B2440">
        {total}
      </text>
      <text x="54" y="96" textAnchor="middle" fontWeight="800" fontSize="10" fill="#2B2440">
        / {target}
      </text>
    </svg>
  );
}

export function FriendsScreen({ onOpenChat, refreshTick }: FriendsScreenProps) {
  const [data, setData] = useState<FriendsResponse | null>(null);
  const [board, setBoard] = useState<LeaderboardEntry[]>([]);
  const [suggestions, setSuggestions] = useState<FriendPublic[]>([]);
  const [weekRange, setWeekRange] = useState('');
  const [username, setUsername] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [fr, lb, sug] = await Promise.all([
        api.friends(),
        api.leaderboard(),
        api.friendSuggestions().catch(() => [] as FriendPublic[]),
      ]);
      setData(fr);
      setBoard(lb.entries);
      setSuggestions(sug);
      setWeekRange(`${lb.week_start} → ${lb.week_end}`);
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
