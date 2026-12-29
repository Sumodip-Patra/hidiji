"""Pydantic request/response schemas for Hidiji API."""
from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator


class SignupRequest(BaseModel):
    username: str = Field(min_length=3, max_length=40, pattern=r"^[a-zA-Z0-9_.-]+$")
    password: str = Field(min_length=6, max_length=128)
    name: str = Field(min_length=1, max_length=80)
    age: int = Field(ge=18, le=100)
    weight_kg: float = Field(gt=25, lt=300)
    height_cm: float = Field(gt=100, lt=260)
    goal: str = Field(default="general_fitness", max_length=60)
    experience: Literal["beginner", "intermediate", "advanced"] = "beginner"
    injuries: str = Field(default="", max_length=300)
    rest_days: list[int] = Field(default_factory=list, max_length=3)
    daily_target_minutes: int = Field(default=30, ge=10, le=180)

    @field_validator("username", mode="before")
    @classmethod
    def normalize_username(cls, v: object) -> object:
        if isinstance(v, str):
            return v.strip().lower()
        return v

    @field_validator("rest_days")
    @classmethod
    def validate_rest_days(cls, v: list[int]) -> list[int]:
        unique = sorted(set(v))
        if len(unique) > 3:
            raise ValueError("Choose at most 3 rest days per week")
        if any(d < 0 or d > 6 for d in unique):
            raise ValueError("Rest days must be between 0 (Monday) and 6 (Sunday)")
        return unique


class LoginRequest(BaseModel):
    username: str
    password: str

    @field_validator("username", mode="before")
    @classmethod
    def normalize_login_username(cls, v: object) -> object:
        if isinstance(v, str):
            return v.strip().lower()
        return v


class ProfileUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    email: str | None = Field(default=None, max_length=120)
    mood: str | None = Field(default=None, max_length=40)
    about: str | None = Field(default=None, max_length=400)
    avatar_url: str | None = Field(default=None, max_length=350000)
    age: int | None = Field(default=None, ge=18, le=100)
    weight_kg: float | None = Field(default=None, gt=25, lt=300)
    height_cm: float | None = Field(default=None, gt=100, lt=260)
    goal: str | None = Field(default=None, max_length=60)
    experience: Literal["beginner", "intermediate", "advanced"] | None = None
    injuries: str | None = Field(default=None, max_length=300)
    rest_days: list[int] | None = Field(default=None, max_length=3)
    daily_target_minutes: int | None = Field(default=None, ge=10, le=180)

    @field_validator("rest_days")
    @classmethod
    def validate_rest_days(cls, v: list[int] | None) -> list[int] | None:
        if v is None:
            return None
        unique = sorted(set(v))
        if len(unique) > 3:
            raise ValueError("Choose at most 3 rest days per week")
        if any(d < 0 or d > 6 for d in unique):
            raise ValueError("Rest days must be between 0 (Monday) and 6 (Sunday)")
        return unique


class PlanItemInput(BaseModel):
    exercise_id: str
    sets: int = Field(ge=1, le=6)
    reps: int = Field(ge=1, le=30)
    rest_seconds: int = Field(ge=15, le=180)


class PlanCreateRequest(BaseModel):
    title: str = Field(min_length=2, max_length=120)
    description: str = Field(default="", max_length=400)
    focus: str = Field(default="core", max_length=40)
    items: list[PlanItemInput] = Field(min_length=1, max_length=12)


class AIPlanRequest(BaseModel):
    weight_kg: float | None = Field(default=None, gt=25, lt=300)
    height_cm: float | None = Field(default=None, gt=100, lt=260)
    age: int | None = Field(default=None, ge=18, le=100)
    goal: str | None = Field(default=None, max_length=60)
    experience: Literal["beginner", "intermediate", "advanced"] | None = None
    injuries: str | None = Field(default=None, max_length=300)


class ReadingInput(BaseModel):
    recorded_at: datetime
    pulse_bpm: float | None = None
    spo2_pct: float | None = None
    stress_level: Literal["low", "medium", "high"] | None = None
    hrv_ms: float | None = None
    source: Literal["health_connect"] = "health_connect"


class SessionSyncRequest(BaseModel):
    id: str = Field(min_length=4, max_length=64)
    plan_id: int | None = None
    source: Literal["health_connect"] = "health_connect"
    started_at: datetime
    ended_at: datetime
    active_minutes: float = Field(ge=0, le=360)
    planned_sets: int = Field(ge=0, le=100)
    completed_sets: int = Field(ge=0, le=100)
    laps_count: int = Field(default=0, ge=0, le=200)
    calories: float | None = Field(default=None, ge=0, le=5000)
    readings: list[ReadingInput] = Field(default_factory=list, max_length=500)


class FriendRequestInput(BaseModel):
    username: str = Field(min_length=3, max_length=40)


class ChatMessageInput(BaseModel):
    kind: Literal["text", "sticker", "meme"] = "text"
    text: str = Field(default="", max_length=1000)
    asset_id: str | None = Field(default=None, max_length=60)
    caption: str = Field(default="", max_length=160)
    top_text: str = Field(default="", max_length=80)
    bottom_text: str = Field(default="", max_length=80)


class CoachRequest(BaseModel):
    context: str = Field(default="Starting a joyful workout session!", max_length=240)


class MemeCaptionRequest(BaseModel):
    topic: str = Field(default="finishing leg day with Hidi", max_length=160)


class ChallengeCreateRequest(BaseModel):
    friend_id: int
    exercise_id: str
    sets: int = Field(default=3, ge=1, le=6)
    reps: int = Field(default=12, ge=1, le=30)
    rest_seconds: int = Field(default=45, ge=15, le=180)
    duration_minutes: int = Field(default=60, ge=5, le=10080)


class ExerciseCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    body_part: Literal["abs", "core", "biceps", "cardio", "legs", "upper", "full_body"] = "core"
    instruction: str = Field(min_length=4, max_length=300)
    equipment: str = Field(default="Bodyweight", min_length=1, max_length=80)
    met_value: float = Field(default=4.0, ge=1.5, le=15.0)
