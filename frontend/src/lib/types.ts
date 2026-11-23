// Hand-written mirrors of backend/models/schemas.py — keep in sync.
export interface Profile {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  house: string | null;
  level: string | null;
  placement_score: number | null;
  rating: number;
  xp: number;
  completed: string[];
  quiz_stars: string[];
  achievements: string[];
  games_played: number;
  wins: number;
  losses: number;
  draws: number;
  settings: Record<string, unknown>;
  created_at: string;
}

export interface PublicProfile {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  house: string | null;
  level: string | null;
  rating: number;
  xp: number;
  achievements: string[];
  games_played: number;
  wins: number;
}

export interface ProfileUpdate {
  display_name?: string;
  avatar_url?: string;
  settings?: Record<string, unknown>;
}

export interface PlacementIn {
  answers: Record<string, number>;
}

export interface CompleteIn {
  item_id: string;
  move?: string;
}

export interface QuizStarIn {
  quiz_id: string;
  move: string;
}

export interface GameIn {
  mode: "engine" | "room" | "free";
  result: "win" | "loss" | "draw";
  pgn: string;
  difficulty: number;
  color: "w" | "b";
  accuracy?: number | null;
  endgame_converted: boolean;
}

export interface GameRecord extends GameIn {
  id: string;
  user_id: string;
  created_at: string;
}

export interface TutorChatIn {
  session_id: string;
  personality: string;
  mode: "guided" | "balanced" | "independent";
  fen: string;
  pgn: string;
  message: string;
  engine_note: string;
}

export interface SpeakOut {
  audio_b64: string;
}
export interface TranscribeOut {
  text: string;
}

export interface RoomPlayer {
  name: string;
  user_id: string | null;
}

export interface Room {
  id: string;
  fen: string;
  moves: string[];
  status: "waiting" | "active" | "finished";
  result: string | null;
  result_reason: string | null;
  white: RoomPlayer | null;
  black: RoomPlayer | null;
  public: boolean;
  created_at: string;
  updated_at: string;
}

export interface RoomSeat {
  room: Room;
  token: string;
  color: "w" | "b";
}

export interface Invite {
  code: string;
  inviter_id: string;
  inviter_name: string;
  created_at: string;
}

export interface Friend {
  friend_id: string;
  friend_name: string;
  since: string;
}

export interface Entrant {
  user_id: string;
  name: string;
  house: string | null;
}

export interface Tournament {
  id: string;
  name: string;
  description: string;
  starts_at: string;
  min_players: number;
  max_players: number;
  entrants: Entrant[];
  status: "registration" | "running" | "finished";
  low_count_plan: string;
  eligibility: string;
}
