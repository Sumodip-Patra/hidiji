import { Dumbbell, Home, MessageCircle, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, getSavedHealthSource, getToken, saveHealthSource, setToken } from './api';
import { AuthScreen } from './screens/AuthScreen';
import { ChatScreen } from './screens/ChatScreen';
import { FriendsScreen } from './screens/FriendsScreen';
import { HomeScreen } from './screens/HomeScreen';
import { PlansScreen } from './screens/PlansScreen';
import { SessionScreen } from './screens/SessionScreen';
import type { FriendPublic, HealthSourceMode, Plan, UserProfile } from './types';

type Tab = 'home' | 'plans' | 'friends' | 'chat';

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [booting, setBooting] = useState(true);
  const [tab, setTab] = useState<Tab>('home');
  const [activePlan, setActivePlan] = useState<Plan | null>(null);
  const [chatFriend, setChatFriend] = useState<FriendPublic | null>(null);
  const [healthMode, setHealthMode] = useState<HealthSourceMode>(getSavedHealthSource());
  const [refreshTick, setRefreshTick] = useState(0);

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

  const handleChangeHealthMode = (mode: HealthSourceMode) => {
    setHealthMode(mode);
    saveHealthSource(mode);
  };

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    setActivePlan(null);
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

  if (activePlan) {
    return (
      <SessionScreen
        user={user}
        plan={activePlan}
        healthMode={healthMode}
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
      {tab === 'home' && (
        <HomeScreen
          user={user}
          healthMode={healthMode}
          onChangeHealthMode={handleChangeHealthMode}
          onUserUpdated={(updated) => {
            setUser(updated);
            setRefreshTick((n) => n + 1);
          }}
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
          <Users size={22} />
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
