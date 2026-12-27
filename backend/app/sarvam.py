"""Sarvam AI integration (the ONLY AI provider in Hidiji).

Calls POST https://api.sarvam.ai/v1/chat/completions
Header: api-subscription-key
Model: sarvam-105b
"""
from __future__ import annotations

import json
import logging
import time
from collections import defaultdict, deque
from typing import Any

import httpx
from pydantic import BaseModel, Field, ValidationError

from app.config import get_settings

logger = logging.getLogger("hidiji.sarvam")

SAFETY_DISCLAIMER = "General guidance, not medical advice. Stop if you feel pain or dizziness."

CANNED_COACHING_LINES = [
    "Steady reps today, Hidi is cheering!",
    "Breathe smooth and own every set.",
    "One more rep, you have got this!",
    "Form first, pace second, smile always.",
    "Strong core, calm mind, keep moving.",
]

CANNED_MEME_CAPTIONS = [
    "When one more set turns into three",
    "Rest timer ends way too fast",
    "Legs shaking, Hidi still cheering loud",
    "Plank seconds feel like full minutes",
    "Bicep pump unlocked, juice jar filling",
]


class AIPlanItemPayload(BaseModel):
    exercise_id: str
    sets: int = Field(ge=1, le=6)
    reps: int = Field(ge=1, le=30)
    rest_seconds: int = Field(ge=15, le=180)


class AIPlanPayload(BaseModel):
    title: str = Field(min_length=2, max_length=100)
    description: str = Field(default="", max_length=300)
    focus: str = Field(default="core", max_length=40)
    items: list[AIPlanItemPayload] = Field(min_length=3, max_length=8)


class RateLimiter:
    """Simple per-user sliding-window rate limiter."""

    def __init__(self, max_requests: int = 10, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[int, deque[float]] = defaultdict(deque)

    def allow(self, user_id: int) -> bool:
        now = time.monotonic()
        q = self._hits[user_id]
        while q and now - q[0] > self.window_seconds:
            q.popleft()
        if len(q) >= self.max_requests:
            return False
        q.append(now)
        return True


ai_rate_limiter = RateLimiter(max_requests=10, window_seconds=60)


def _trim_to_max_words(text: str, max_words: int = 8) -> str:
    cleaned = " ".join(text.replace('"', "").replace("\n", " ").split()).strip()
    words = cleaned.split(" ")
    return " ".join(words[:max_words])


async def _call_sarvam(body: dict[str, Any]) -> dict[str, Any]:
    s = get_settings()
    if not s.sarvam_api_key:
        raise RuntimeError("SARVAM_API_KEY is not configured")

    headers = {
        "api-subscription-key": s.sarvam_api_key,
        "Content-Type": "application/json",
    }
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(s.sarvam_base_url, headers=headers, json=body)
        resp.raise_for_status()
        return resp.json()


def _extract_content(data: dict[str, Any]) -> str:
    choices = data.get("choices") or []
    if not choices:
        raise ValueError("No choices returned by Sarvam")
    content = (choices[0].get("message") or {}).get("content")
    if not isinstance(content, str) or not content.strip():
        raise ValueError("Empty content returned by Sarvam")
    return content.strip()


def _build_plan_json_schema(valid_exercise_ids: list[str]) -> dict[str, Any]:
    return {
        "type": "json_schema",
        "json_schema": {
            "name": "hidiji_workout_plan",
            "strict": True,
            "schema": {
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "description": {"type": "string"},
                    "focus": {
                        "type": "string",
                        "enum": ["abs", "core", "biceps", "full_body"],
                    },
                    "items": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "exercise_id": {
                                    "type": "string",
                                    "enum": valid_exercise_ids,
                                },
                                "sets": {"type": "integer", "minimum": 1, "maximum": 6},
                                "reps": {"type": "integer", "minimum": 1, "maximum": 30},
                                "rest_seconds": {
                                    "type": "integer",
                                    "minimum": 15,
                                    "maximum": 180,
                                },
                            },
                            "required": ["exercise_id", "sets", "reps", "rest_seconds"],
                            "additionalProperties": False,
                        },
                    },
                },
                "required": ["title", "description", "focus", "items"],
                "additionalProperties": False,
            },
        },
    }


async def generate_workout_plan_with_sarvam(
    profile: dict[str, Any],
    exercises: list[dict[str, Any]],
) -> tuple[AIPlanPayload | None, str | None]:
    """Generate a validated workout plan using Sarvam 105B. Retries once on failure."""
    s = get_settings()
    valid_ids = [e["id"] for e in exercises]
    valid_id_set = set(valid_ids)
    catalog_lines = "\n".join(
        f"- {e['id']}: {e['name']} ({e['body_part']}, {e['equipment']})"
        for e in exercises
    )

    system_prompt = (
        "You are Hidi, a joyful fitness coach. Create a safe workout plan in JSON "
        "using ONLY exercise_id values from the provided catalog. "
        "Never give diet, weight-loss, or calorie-restriction advice. "
        "Keep sets between 1 and 6, reps between 1 and 30, rest_seconds between 15 and 180. "
        "Respect any listed injuries by avoiding stressing them. Pick 4 to 6 exercises."
    )
    user_prompt = (
        f"Profile: age={profile.get('age')}, weight_kg={profile.get('weight_kg')}, "
        f"height_cm={profile.get('height_cm')}, goal={profile.get('goal')}, "
        f"experience={profile.get('experience')}, injuries={profile.get('injuries') or 'none'}.\n"
        f"Allowed exercises:\n{catalog_lines}"
    )

    body = {
        "model": s.sarvam_model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "reasoning_effort": None,
        "max_tokens": 2000,
        "temperature": 0.3,
        "response_format": _build_plan_json_schema(valid_ids),
    }

    last_error: str | None = None
    for attempt in range(2):
        try:
            raw = await _call_sarvam(body)
            content = _extract_content(raw)
            parsed = json.loads(content)
            plan = AIPlanPayload.model_validate(parsed)
            # Extra strict check: every exercise_id must be seeded
            if any(item.exercise_id not in valid_id_set for item in plan.items):
                raise ValueError("Model returned an unseeded exercise_id")
            return plan, None
        except (httpx.HTTPError, ValueError, ValidationError, RuntimeError) as exc:
            last_error = f"{type(exc).__name__}"
            logger.warning("Sarvam plan attempt %s failed: %s", attempt + 1, last_error)

    return None, last_error or "sarvam_unavailable"


async def generate_coaching_line(context: str, seed_idx: int = 0) -> tuple[str, bool]:
    """Short coaching line (max 8 words) with canned fallback. Returns (line, used_ai)."""
    s = get_settings()
    fallback = CANNED_COACHING_LINES[seed_idx % len(CANNED_COACHING_LINES)]
    if not s.sarvam_api_key:
        return fallback, False

    body = {
        "model": s.sarvam_model,
        "messages": [
            {
                "role": "system",
                "content": (
                    "You are Hidi, a cheerful fitness mascot. Reply with one joyful coaching "
                    "line of at most 8 words. No diet advice. Plain text only."
                ),
            },
            {"role": "user", "content": context[:240]},
        ],
        "reasoning_effort": None,
        "max_tokens": 80,
        "temperature": 0.6,
    }
    try:
        raw = await _call_sarvam(body)
        line = _trim_to_max_words(_extract_content(raw), 8)
        return (line or fallback), bool(line)
    except Exception:
        return fallback, False


async def generate_meme_caption(topic: str, seed_idx: int = 0) -> tuple[str, bool]:
    """Short meme caption (max 8 words) with canned fallback. Returns (caption, used_ai)."""
    s = get_settings()
    fallback = CANNED_MEME_CAPTIONS[seed_idx % len(CANNED_MEME_CAPTIONS)]
    if not s.sarvam_api_key:
        return fallback, False

    body = {
        "model": s.sarvam_model,
        "messages": [
            {
                "role": "system",
                "content": (
                    "Write a funny, wholesome workout meme caption of at most 8 words. "
                    "No diet advice, no body shaming. Plain text only."
                ),
            },
            {"role": "user", "content": f"Meme theme: {topic[:160]}"},
        ],
        "reasoning_effort": None,
        "max_tokens": 80,
        "temperature": 0.7,
    }
    try:
        raw = await _call_sarvam(body)
        caption = _trim_to_max_words(_extract_content(raw), 8)
        return (caption or fallback), bool(caption)
    except Exception:
        return fallback, False
