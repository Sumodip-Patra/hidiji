export type HidiMood = 'sleepy' | 'ready' | 'cheering' | 'resting';
export type HealthSourceMode = 'health_connect';
export type StressLevel = 'low' | 'medium' | 'high';

export interface UserProfile {
  id: number;
  username: string;
  name: string;
  email: string;
  mood: string;
  about: string;
  avatar_url: string;
  age: number;
  weight_kg: number;
  height_cm: number;
  goal: string;
  experience: 'beginner' | 'intermediate' | 'advanced';
  injuries: string;
  rest_days: number[];
  daily_target_minutes: number;
}

export interface HomeData {
  date: string;
  timezone: string;
  daily_target_minutes: number;
  active_minutes: number;
  target_progress: number;
  today_points: number;
  active_score: number;
  sets_score: number;
  bonus_score: number;
  is_rest_day: boolean;
  streak: number;
  hidi_mood: HidiMood;
  weekly_points: number;
  week_start: string;
  week_end: string;
  disclaimer: string;
}

export interface Exercise {
  id: string;
  name: string;
  body_part: string;
  instruction: string;
  met_value: number;
  equipment: string;
  is_custom?: boolean;
}

export interface PlanItem {
  id?: number;
  exercise_id: string;
  name?: string;
  body_part?: string;
  instruction?: string;
  met_value?: number;
  equipment?: string;
  sets: number;
  reps: number;
  rest_seconds: number;
  sort_order?: number;
}

export interface Plan {
  id: number;
  owner_id: number | null;
  title: string;
  description: string;
  kind: 'ready_made' | 'custom' | 'ai';
  focus: string;
  disclaimer?: string;
  items: PlanItem[];
}

export interface FriendPublic {
  id: number;
  username: string;
  name: string;
  mood?: string;
  about?: string;
  avatar_url?: string;
}

export interface AppNotification {
  id: number;
  kind: 'friend_request' | 'friend_accepted' | 'challenge_invite' | 'challenge_accepted' | string;
  actor_id: number | null;
  reference_id: number | null;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface ChallengeItem {
  id: number;
  name: string;
  status: 'pending' | 'accepted' | 'declined' | 'completed';
  is_incoming: boolean;
  exercise_id: string;
  exercise_name: string;
  sets: number;
  reps: number;
  rest_seconds: number;
  duration_minutes: number;
  created_at: string;
  ends_at: string;
  my_score: number;
  friend_score: number;
  me: FriendPublic | null;
  friend: FriendPublic | null;
  winner_id: number | null;
  winner_name: string | null;
  plan: Plan | null;
}

export interface AcceptedFriendRow {
  friendship_id: number;
  friend: FriendPublic;
  my_weekly_points: number;
  their_weekly_points: number;
  coop_total: number;
  coop_target: number;
}

export interface FriendsResponse {
  accepted: AcceptedFriendRow[];
  incoming: { friendship_id: number; user: FriendPublic }[];
  outgoing: { friendship_id: number; user: FriendPublic }[];
  coop_target: number;
}

export interface LeaderboardEntry {
  rank: number;
  id: number;
  username: string;
  name: string;
  is_me: boolean;
  weekly_points: number;
}

export interface StickerAsset {
  id: string;
  label: string;
  default_caption: string;
}

export interface MemeTemplateAsset {
  id: string;
  title: string;
  default_top: string;
  default_bottom: string;
}

export interface ChatMessage {
  id: string;
  sender_id: number;
  recipient_id: number;
  kind: 'text' | 'sticker' | 'meme';
  text?: string;
  asset_id?: string | null;
  caption?: string;
  top_text?: string;
  bottom_text?: string;
  created_at: string;
}

export interface HealthSnapshot {
  source: HealthSourceMode;
  pulseBpm: number | null;
  spo2Pct: number | null;
  stressLevel: StressLevel | null;
  hrvMs: number | null;
  calories: number | null;
  laps: number | null;
  readingAgeSeconds: number | null;
  statusMessage?: string;
  errorCode?: 'not_installed' | 'permission_denied' | 'no_samples' | 'delayed_sync' | null;
}
