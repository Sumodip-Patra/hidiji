import { Image, Send, Smile, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, buildWsUrl, getToken } from '../api';
import { MemeCard, StickerSvg } from '../components/StickersAndMemes';
import type {
  ChatMessage,
  FriendPublic,
  MemeTemplateAsset,
  StickerAsset,
  UserProfile,
} from '../types';

interface ChatScreenProps {
  user: UserProfile;
  initialFriend: FriendPublic | null;
}

export function ChatScreen({ user, initialFriend }: ChatScreenProps) {
  const [friends, setFriends] = useState<FriendPublic[]>([]);
  const [activeFriend, setActiveFriend] = useState<FriendPublic | null>(initialFriend);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [stickers, setStickers] = useState<StickerAsset[]>([]);
  const [memes, setMemes] = useState<MemeTemplateAsset[]>([]);

  const [text, setText] = useState('');
  const [drawer, setDrawer] = useState<'none' | 'stickers' | 'memes'>('none');
  const [selectedMeme, setSelectedMeme] = useState<MemeTemplateAsset | null>(null);
  const [topText, setTopText] = useState('');
  const [bottomText, setBottomText] = useState('');
  const [aiCaptionLoading, setAiCaptionLoading] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const wsRef = useRef<WebSocket | null>(null);
  const activeFriendRef = useRef<FriendPublic | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    activeFriendRef.current = activeFriend;
  }, [activeFriend]);

  useEffect(() => {
    let mounted = true;
    Promise.all([api.friends(), api.stickers(), api.memeTemplates()])
      .then(([fr, st, mm]) => {
        if (!mounted) return;
        const accepted = fr.accepted.map((a) => a.friend);
        setFriends(accepted);
        setStickers(st);
        setMemes(mm);
        if (mm.length) {
          setSelectedMeme(mm[0]);
          setTopText(mm[0].default_top);
          setBottomText(mm[0].default_bottom);
        }
        if (initialFriend) setActiveFriend(initialFriend);
        else if (accepted.length) setActiveFriend(accepted[0]);
      })
      .catch((err) => {
        if (mounted) setError(err instanceof Error ? err.message : 'Could not load chat');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [initialFriend]);

  // Load history when active friend changes
  useEffect(() => {
    if (!activeFriend) return;
    let mounted = true;
    api
      .chatMessages(activeFriend.id)
      .then((rows) => {
        if (mounted) setMessages(rows);
      })
      .catch((err) => {
        if (mounted) setError(err instanceof Error ? err.message : 'Could not load messages');
      });
    return () => {
      mounted = false;
    };
  }, [activeFriend]);

  // Live WebSocket connection with auto-reconnect and history reload on reconnect
  useEffect(() => {
    const token = getToken();
    if (!token) return;

    let unmounted = false;
    let attempt = 0;
    let reconnectTimer: number | null = null;
    let hasConnectedOnce = false;

    const connect = () => {
      if (unmounted) return;
      const ws = new WebSocket(buildWsUrl(token));
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmounted) {
          ws.close();
          return;
        }
        attempt = 0;
        if (hasConnectedOnce && activeFriendRef.current) {
          api
            .chatMessages(activeFriendRef.current.id)
            .then((rows) => {
              if (!unmounted) setMessages(rows);
            })
            .catch(() => {
              // retry on next reconnect or friend switch
            });
        }
        hasConnectedOnce = true;
      };

      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data);
          if (data.type === 'message' && data.message) {
            const msg = data.message as ChatMessage;
            const fid = activeFriendRef.current?.id;
            if (!fid || (msg.sender_id !== fid && msg.recipient_id !== fid)) return;
            setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          }
        } catch {
          // ignore malformed frame
        }
      };

      ws.onclose = () => {
        wsRef.current = null;
        if (unmounted) return;
        const delayMs = Math.min(15000, 1000 * Math.pow(2, attempt));
        attempt += 1;
        reconnectTimer = window.setTimeout(connect, delayMs);
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      const ws = wsRef.current;
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CLOSING)) {
        ws.close();
      }
      wsRef.current = null;
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendPayload = async (payload: Record<string, unknown>) => {
    if (!activeFriend) return;
    setError('');
    try {
      const msg = await api.sendChatMessage(activeFriend.id, payload);
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Send failed');
    }
  };

  const handleSendText = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const body = text.trim();
    setText('');
    await sendPayload({ kind: 'text', text: body });
  };

  const handleSendSticker = async (s: StickerAsset) => {
    await sendPayload({
      kind: 'sticker',
      asset_id: s.id,
      caption: s.default_caption,
    });
    setDrawer('none');
  };

  const handleSendMeme = async () => {
    if (!selectedMeme) return;
    await sendPayload({
      kind: 'meme',
      asset_id: selectedMeme.id,
      caption: `${topText} ${bottomText}`.trim(),
      top_text: topText,
      bottom_text: bottomText,
    });
    setDrawer('none');
  };

  const handleAiCaption = async () => {
    if (!selectedMeme) return;
    setAiCaptionLoading(true);
    setError('');
    try {
      const res = await api.memeCaption(selectedMeme.title);
      setBottomText(res.caption);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate AI caption');
    } finally {
      setAiCaptionLoading(false);
    }
  };

  return (
    <>
      <header className="page-header">
        <div>
          <h1 className="page-title">Chat</h1>
          <p className="page-subtitle">
            {activeFriend ? `With ${activeFriend.name} (@${activeFriend.username})` : 'Pick a friend'}
          </p>
        </div>
      </header>

      <div className="screen-content">
        {loading && <div className="card loading-box">Loading chat…</div>}
        {error && <div className="error-box" role="alert">{error}</div>}

        {!loading && friends.length === 0 && (
          <div className="card empty-box">
            Add and accept a friend in the Friends tab to start sending stickers and memes!
          </div>
        )}

        {friends.length > 1 && (
          <div style={{ display: 'flex', gap: 8, overflowX: 'auto' }}>
            {friends.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`pill-toggle ${activeFriend?.id === f.id ? 'active' : ''}`}
                onClick={() => setActiveFriend(f)}
              >
                {f.name.split(' ')[0]}
              </button>
            ))}
          </div>
        )}

        {activeFriend && (
          <>
            <div className="card">
              <div className="chat-list">
                {messages.length === 0 && (
                  <div className="empty-box">Say hi or send a Hidi sticker!</div>
                )}
                {messages.map((m) => {
                  const mine = m.sender_id === user.id;
                  return (
                    <div key={m.id} className={`bubble ${mine ? 'bubble-me' : 'bubble-them'}`}>
                      {m.kind === 'sticker' && m.asset_id ? (
                        <div style={{ textAlign: 'center' }}>
                          <StickerSvg id={m.asset_id} size={86} />
                          <div style={{ fontSize: '0.8rem', marginTop: 4 }}>{m.caption}</div>
                        </div>
                      ) : m.kind === 'meme' && m.asset_id ? (
                        <div style={{ width: 220 }}>
                          <MemeCard
                            templateId={m.asset_id}
                            topText={m.top_text || ''}
                            bottomText={m.bottom_text || m.caption || ''}
                            compact
                          />
                        </div>
                      ) : (
                        m.text
                      )}
                    </div>
                  );
                })}
                <div ref={endRef} />
              </div>
            </div>

            {drawer === 'stickers' && (
              <div className="card">
                <div className="row-between" style={{ marginBottom: 8 }}>
                  <strong>Pick a sticker</strong>
                  <button type="button" className="btn btn-ghost" onClick={() => setDrawer('none')}>
                    Close
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                  {stickers.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleSendSticker(s)}
                      style={{
                        background: '#FFF8EC',
                        border: '2px solid #EDE2CF',
                        borderRadius: 14,
                        padding: 6,
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 2,
                      }}
                    >
                      <StickerSvg id={s.id} size={54} />
                      <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#2B2440' }}>
                        {s.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {drawer === 'memes' && selectedMeme && (
              <div className="card" style={{ display: 'grid', gap: 10 }}>
                <div className="row-between">
                  <strong>Send a meme</strong>
                  <button type="button" className="btn btn-ghost" onClick={() => setDrawer('none')}>
                    Close
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 6, overflowX: 'auto' }}>
                  {memes.map((mm) => (
                    <button
                      key={mm.id}
                      type="button"
                      className={`pill-toggle ${selectedMeme.id === mm.id ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedMeme(mm);
                        setTopText(mm.default_top);
                        setBottomText(mm.default_bottom);
                      }}
                    >
                      {mm.title}
                    </button>
                  ))}
                </div>
                <MemeCard templateId={selectedMeme.id} topText={topText} bottomText={bottomText} />
                <div className="grid-2">
                  <input
                    className="input"
                    value={topText}
                    onChange={(e) => setTopText(e.target.value)}
                    placeholder="Top text"
                  />
                  <input
                    className="input"
                    value={bottomText}
                    onChange={(e) => setBottomText(e.target.value)}
                    placeholder="Bottom text"
                  />
                </div>
                <div className="grid-2">
                  <button
                    type="button"
                    className="btn btn-yellow"
                    disabled={aiCaptionLoading}
                    onClick={handleAiCaption}
                  >
                    <Sparkles size={16} /> {aiCaptionLoading ? 'Writing…' : 'AI caption'}
                  </button>
                  <button type="button" className="btn btn-primary" onClick={handleSendMeme}>
                    Send meme
                  </button>
                </div>
              </div>
            )}

            <form className="row" onSubmit={handleSendText}>
              <button
                type="button"
                className="btn btn-outline"
                style={{ minWidth: 48, padding: 10 }}
                aria-label="Open stickers"
                onClick={() => setDrawer((d) => (d === 'stickers' ? 'none' : 'stickers'))}
              >
                <Smile size={20} />
              </button>
              <button
                type="button"
                className="btn btn-outline"
                style={{ minWidth: 48, padding: 10 }}
                aria-label="Open memes"
                onClick={() => setDrawer((d) => (d === 'memes' ? 'none' : 'memes'))}
              >
                <Image size={20} />
              </button>
              <input
                className="input"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Write a message…"
                aria-label="Chat message"
              />
              <button
                type="submit"
                className="btn btn-primary"
                style={{ minWidth: 48, padding: 10 }}
                aria-label="Send message"
              >
                <Send size={20} />
              </button>
            </form>
          </>
        )}
      </div>
    </>
  );
}
