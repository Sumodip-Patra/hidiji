import type {
  AppNotification,
  ChallengeItem,
  ChatMessage,
  Exercise,
  FriendPublic,
  FriendsResponse,
  HomeData,
  LeaderboardEntry,
  MemeTemplateAsset,
  Plan,
  PlanItem,
  StickerAsset,
  UserProfile,
} from './types';

export const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(
  /\/+$/,
  ''
);

const TOKEN_KEY = 'hidiji_token';

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export function buildWsUrl(token: string): string {
  const wsBase = API_BASE_URL.replace(/^http/i, 'ws');
  return `${wsBase}/ws/chat?token=${encodeURIComponent(token)}`;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string>),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  let resp: Response;
  try {
    resp = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  } catch {
    throw new Error(
      `Cannot reach server at ${API_BASE_URL}. Ensure the backend is running and your phone is on the same Wi-Fi.`
    );
  }
  if (resp.status === 204) return undefined as T;
  const text = await resp.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text ? { detail: text } : null;
  }
  if (!resp.ok) {
    throw new Error(formatApiError(data, resp.status));
  }
  return data as T;
}

function formatApiError(data: any, status: number): string {
  const detail = data?.detail;
  if (typeof detail === 'string' && detail.trim()) {
    return detail;
  }
  if (Array.isArray(detail) && detail.length > 0) {
    const msgs = detail
      .map((item: any) => {
        if (typeof item === 'string') return item;
        const loc = Array.isArray(item?.loc)
          ? item.loc.filter((p: unknown) => p !== 'body').join('.')
          : '';
        const msg = item?.msg || 'Invalid value';
        return loc ? `${loc}: ${msg}` : msg;
      })
      .filter(Boolean);
    if (msgs.length > 0) return msgs.join(' · ');
  }
  if (detail && typeof detail === 'object') {
    return JSON.stringify(detail);
  }
  return `Request failed (${status})`;
}

export const api = {
  signup: (payload: Record<string, unknown>) =>
    request<{ token: string; user: UserProfile }>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (username: string, password: string) =>
    request<{ token: string; user: UserProfile }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  me: () => request<UserProfile>('/auth/me'),
  updateMe: (payload: Partial<UserProfile>) =>
    request<UserProfile>('/auth/me', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  home: () => request<HomeData>('/home'),
  exercises: () => request<Exercise[]>('/exercises'),
  createExercise: (payload: {
    name: string;
    body_part: string;
    instruction: string;
    equipment: string;
    met_value: number;
  }) =>
    request<Exercise>('/exercises', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  plans: () => request<Plan[]>('/plans'),
  createPlan: (payload: {
    title: string;
    description: string;
    focus: string;
    items: Pick<PlanItem, 'exercise_id' | 'sets' | 'reps' | 'rest_seconds'>[];
  }) =>
    request<Plan>('/plans', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updatePlan: (
    planId: number,
    payload: {
      title: string;
      description: string;
      focus: string;
      items: Pick<PlanItem, 'exercise_id' | 'sets' | 'reps' | 'rest_seconds'>[];
    }
  ) =>
    request<Plan>(`/plans/${planId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deletePlan: (planId: number) =>
    request<void>(`/plans/${planId}`, {
      method: 'DELETE',
    }),
  generateAiPlan: (payload: Record<string, unknown>) =>
    request<{
      fallback: boolean;
      reason?: string;
      message: string;
      plan: Plan;
      disclaimer: string;
    }>('/plans/ai', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  syncSession: (payload: Record<string, unknown>) =>
    request<{
      duplicate: boolean;
      session_id: string;
      daily_points: {
        date: string;
        total_points: number;
        active_minutes: number;
        is_rest_day: boolean;
      };
    }>('/sessions/sync', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  friends: () => request<FriendsResponse>('/friends'),
  friendSuggestions: () => request<FriendPublic[]>('/friends/suggestions'),
  sendFriendRequest: (username: string) =>
    request<{ status: string; friendship_id: number }>('/friends/request', {
      method: 'POST',
      body: JSON.stringify({ username }),
    }),
  acceptFriendRequest: (friendshipId: number) =>
    request<{ status: string; friendship_id: number }>(`/friends/${friendshipId}/accept`, {
      method: 'POST',
    }),
  leaderboard: () =>
    request<{ week_start: string; week_end: string; entries: LeaderboardEntry[] }>('/leaderboard'),
  stickers: () => request<StickerAsset[]>('/stickers'),
  memeTemplates: () => request<MemeTemplateAsset[]>('/meme-templates'),
  coachLine: (context: string) =>
    request<{ line: string; used_ai: boolean }>('/ai/coach', {
      method: 'POST',
      body: JSON.stringify({ context }),
    }),
  memeCaption: (topic: string) =>
    request<{ caption: string; used_ai: boolean }>('/ai/meme-caption', {
      method: 'POST',
      body: JSON.stringify({ topic }),
    }),
  chatMessages: (friendId: number) => request<ChatMessage[]>(`/chat/${friendId}/messages`),
  sendChatMessage: (friendId: number, payload: Record<string, unknown>) =>
    request<ChatMessage>(`/chat/${friendId}/messages`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  notifications: () =>
    request<{ unread_count: number; items: AppNotification[] }>('/notifications'),
  markNotificationRead: (id: number) =>
    request<{ ok: boolean }>(`/notifications/${id}/read`, { method: 'POST' }),
  markAllNotificationsRead: () =>
    request<{ ok: boolean }>('/notifications/read-all', { method: 'POST' }),
  challenges: () => request<ChallengeItem[]>('/challenges'),
  createChallenge: (payload: {
    friend_id: number;
    exercise_id: string;
    sets: number;
    reps: number;
    rest_seconds: number;
    duration_minutes: number;
  }) =>
    request<ChallengeItem>('/challenges', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  acceptChallenge: (id: number) =>
    request<ChallengeItem>(`/challenges/${id}/accept`, { method: 'POST' }),
  declineChallenge: (id: number) =>
    request<{ status: string; id: number }>(`/challenges/${id}/decline`, { method: 'POST' }),
};
