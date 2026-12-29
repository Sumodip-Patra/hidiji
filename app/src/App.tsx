import { Dumbbell, Home, MessageCircle, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api, buildWsUrl, getToken, setToken } from './api';
import { AuthScreen } from './screens/AuthScreen';
import { ChatScreen } from './screens/ChatScreen';
import { FriendsScreen } from './screens/FriendsScreen';
import { HomeScreen } from './screens/HomeScreen';
import { PlansScreen } from './screens/PlansScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { SessionScreen } from './screens/SessionScreen';
import type { AppNotification, FriendPublic, Plan, UserProfile } from './types';

type Tab = 'home' | 'plans' | 'friends' | 'chat';

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [booting, setBooting] = useState(true);
  const [tab, setTab] = useState<Tab>('home');
  const [activePlan, setActivePlan] = useState<Plan | null>(null);
  const [showProfile, setShowProfile] = useState(false);
  const [chatFriend, setChatFriend] = useState<FriendPublic | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const refreshNotifications = useCallback(async () => {
    if (!getToken()) return;
    try {
      const res = await api.notifications();
      setNotifications(res.items);
      setUnreadCount(res.unread_count);
    } catch {
      // ignore background poll errors
    }
  }, []);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setBooting(false);
      return;
    }
    api
      .me()
      .then((u) => setUser(u))
      .catch(() => setToken(null))
      .finally(() => setBooting(false));
  }, []);

  // Poll notifications + listen for real-time WebSocket notification events
  useEffect(() => {
    if (!user) return;
    refreshNotifications();
    const pollId = window.setInterval(refreshNotifications, 15000);

    const token = getToken();
    let ws: WebSocket | null = null;
    let unmounted = false;
    if (token) {
      ws = new WebSocket(buildWsUrl(token));
      ws.onopen = () => {
        if (unmounted) ws?.close();
      };
      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data);
          if (data.type === 'notification' && data.notification) {
            const notif = data.notification as AppNotification;
            setNotifications((prev) =>
              prev.some((n) => n.id === notif.id) ? prev : [notif, ...prev]
            );
            setUnreadCount((c) => c + 1);
            setToastMsg(notif.message);
            setRefreshTick((n) => n + 1);
            window.setTimeout(() => setToastMsg((cur) => (cur === notif.message ? null : cur)), 5000);
          }
        } catch {
          // ignore
        }
      };
    }

    return () => {
      unmounted = true;
      window.clearInterval(pollId);
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CLOSING)) {
        ws.close();
      }
    };
  }, [user, refreshNotifications]);

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    setActivePlan(null);
    setShowProfile(false);
    setNotifications([]);
    setUnreadCount(0);
    setTab('home');
  };

  if (booting) {
    return (
      <div className="app-shell no-tabs">
        <div className="screen-content loading-box" style={{ paddingTop: 120 }}>
          Waking Hidi up…
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={(u) => setUser(u)} />;
  }

  if (showProfile) {
    return (
      <ProfileScreen
        user={user}
        onUpdated={(updated) => {
          setUser(updated);
          setRefreshTick((n) => n + 1);
        }}
        onBack={() => setShowProfile(false)}
        onLogout={handleLogout}
      />
    );
  }

  if (activePlan) {
    return (
      <SessionScreen
        user={user}
        plan={activePlan}
        onExit={() => {
          setActivePlan(null);
          setTab('home');
          setRefreshTick((n) => n + 1);
        }}
        onCompleted={() => setRefreshTick((n) => n + 1)}
      />
    );
  }

  return (
    <div className="app-shell">
      {toastMsg && (
        <div
          role="status"
          style={{
            position: 'fixed',
            top: 'calc(var(--safe-top) + 10px)',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 60,
            width: 'calc(100% - 32px)',
            maxWidth: 440,
            background: '#2B2440',
            color: '#FFF8EC',
            padding: '12px 16px',
            borderRadius: 16,
            fontWeight: 800,
            fontSize: '0.9rem',
            boxShadow: '0 8px 24px rgba(43, 36, 64, 0.25)',
          }}
        >
          {toastMsg}
        </div>
      )}

      {tab === 'home' && (
        <HomeScreen
          user={user}
          notifications={notifications}
          unreadCount={unreadCount}
          onRefreshNotifications={refreshNotifications}
          onOpenProfile={() => setShowProfile(true)}
          onGoPlans={() => setTab('plans')}
          onLogout={handleLogout}
          refreshTick={refreshTick}
        />
      )}
      {tab === 'plans' && (
        <PlansScreen user={user} onStartPlan={(plan) => setActivePlan(plan)} />
      )}
      {tab === 'friends' && (
        <FriendsScreen
          refreshTick={refreshTick}
          onStartPlan={(plan) => setActivePlan(plan)}
          onOpenChat={(friend) => {
            setChatFriend(friend);
            setTab('chat');
          }}
        />
      )}
      {tab === 'chat' && <ChatScreen user={user} initialFriend={chatFriend} />}

      <nav className="bottom-nav" aria-label="Main navigation">
        <button
          type="button"
          className={`tab-btn ${tab === 'home' ? 'active' : ''}`}
          onClick={() => setTab('home')}
        >
          <Home size={22} />
          Home
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'plans' ? 'active' : ''}`}
          onClick={() => setTab('plans')}
        >
          <Dumbbell size={22} />
          Plans
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'friends' ? 'active' : ''}`}
          onClick={() => setTab('friends')}
        >
          <span style={{ position: 'relative', display: 'inline-flex' }}>
            <Users size={22} />
            {unreadCount > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: -4,
                  right: -8,
                  minWidth: 16,
                  height: 16,
                  borderRadius: 999,
                  background: '#FF6B5E',
                  color: '#fff',
                  fontSize: '0.65rem',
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
          </span>
          Friends
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'chat' ? 'active' : ''}`}
          onClick={() => setTab('chat')}
        >
          <MessageCircle size={22} />
          Chat
        </button>
      </nav>
    </div>
  );
}
