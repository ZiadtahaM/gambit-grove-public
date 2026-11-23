"""Pydantic v2 models — each mirrored by a TS interface in frontend/src/lib/types.ts."""
import uuid
from datetime import datetime, timezone
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def new_id() -> str:
    return str(uuid.uuid4())


# ---------- Profiles ----------
class Profile(BaseModel):
    user_id: str
    display_name: str = ""
    avatar_url: Optional[str] = None
    house: Optional[str] = None
    level: Optional[str] = None
    placement_score: Optional[int] = None
    rating: int = 800
    xp: int = 0
    completed: list[str] = []
    quiz_stars: list[str] = []
    achievements: list[str] = []
    games_played: int = 0
    wins: int = 0
    losses: int = 0
    draws: int = 0
    settings: dict[str, Any] = {}
    created_at: datetime = Field(default_factory=now_utc)


class PublicProfile(BaseModel):
    user_id: str
    display_name: str
    avatar_url: Optional[str] = None
    house: Optional[str] = None
    level: Optional[str] = None
    rating: int
    xp: int
    achievements: list[str]
    games_played: int
    wins: int


class ProfileUpdate(BaseModel):
    display_name: Optional[str] = Field(default=None, max_length=40)
    avatar_url: Optional[str] = None
    settings: Optional[dict[str, Any]] = None


# ---------- Academy ----------
class PlacementIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    answers: dict[str, int] = Field(min_length=9, max_length=9)


class CompleteIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    item_id: str = Field(min_length=1, max_length=60)
    move: Optional[str] = Field(default=None, pattern=r"^[a-h][1-8][a-h][1-8][qrbn]?$")


class QuizStarIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    quiz_id: str = Field(min_length=3, max_length=60, pattern=r"^[a-z0-9-]+:q[0-9]{1,2}$")
    move: str = Field(pattern=r"^[a-h][1-8][a-h][1-8][qrbn]?$")


# ---------- Games ----------
class GameIn(BaseModel):
    mode: Literal["engine", "room", "free"] = "engine"
    result: Literal["win", "loss", "draw"]
    pgn: str = Field(max_length=20000)
    difficulty: int = Field(default=2, ge=1, le=5)
    color: Literal["w", "b"] = "w"
    accuracy: Optional[int] = Field(default=None, ge=0, le=100)
    endgame_converted: bool = False


class GameRecord(GameIn):
    id: str = Field(default_factory=new_id)
    user_id: str
    created_at: datetime = Field(default_factory=now_utc)


# ---------- Tutor & voice ----------
class TutorChatIn(BaseModel):
    session_id: str = Field(min_length=4, max_length=80)
    personality: str = "sophia_mentor"
    mode: Literal["guided", "balanced", "independent"] = "balanced"
    fen: str = Field(default="", max_length=128)
    pgn: str = Field(default="", max_length=20000)
    message: str = Field(min_length=1, max_length=2000)
    engine_note: str = Field(default="", max_length=4000)


class SpeakIn(BaseModel):
    text: str = Field(min_length=1, max_length=1500)
    voice: str = "nova"


class SpeakOut(BaseModel):
    audio_b64: str


class TranscribeOut(BaseModel):
    text: str


# ---------- Multiplayer rooms ----------
class RoomPlayer(BaseModel):
    name: str
    user_id: Optional[str] = None


class Room(BaseModel):
    id: str = Field(default_factory=lambda: uuid.uuid4().hex[:8])
    fen: str
    moves: list[str] = []
    status: Literal["waiting", "active", "finished"] = "waiting"
    result: Optional[str] = None
    result_reason: Optional[str] = None
    white: Optional[RoomPlayer] = None
    black: Optional[RoomPlayer] = None
    public: bool = False
    created_at: datetime = Field(default_factory=now_utc)
    updated_at: datetime = Field(default_factory=now_utc)


class RoomCreateIn(BaseModel):
    name: str = Field(min_length=1, max_length=30)
    color: Literal["white", "black", "random"] = "white"
    public: bool = False


class RoomJoinIn(BaseModel):
    name: str = Field(min_length=1, max_length=30)


class RoomSeat(BaseModel):
    room: Room
    token: str
    color: Literal["w", "b"]


class RoomMoveIn(BaseModel):
    token: str
    uci: str = Field(min_length=4, max_length=5)


class RoomTokenIn(BaseModel):
    token: str


# ---------- Social ----------
class Invite(BaseModel):
    code: str
    inviter_id: str
    inviter_name: str
    created_at: datetime = Field(default_factory=now_utc)


class Friend(BaseModel):
    friend_id: str
    friend_name: str
    since: datetime = Field(default_factory=now_utc)


# ---------- Tournaments ----------
class Entrant(BaseModel):
    user_id: str
    name: str
    house: Optional[str] = None


class Tournament(BaseModel):
    id: str = Field(default_factory=new_id)
    name: str
    description: str
    starts_at: datetime
    min_players: int = 4
    max_players: int = 16
    entrants: list[Entrant] = []
    status: Literal["registration", "running", "finished"] = "registration"
    low_count_plan: str = ""
    eligibility: str = ""
