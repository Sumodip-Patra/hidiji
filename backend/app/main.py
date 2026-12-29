"""Hidiji FastAPI backend application."""
from __future__ import annotations

import json
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import uuid4

from fastapi import (
    Depends,
    FastAPI,
    HTTPException,
    Query,
    WebSocket,
    WebSocketDisconnect,
    status,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.config import get_settings
from app import db as db_module
from app.db import get_db
from app.models import (
    Challenge,
    DailyPoints,
    Exercise,
    Friendship,
    Notification,
    Plan,
    PlanItem,
    Reading,
    User,
    WorkoutSession,
)
from app.mongo import mongo_repo
from app.points import (
    COOP_TARGET,
    calculate_points_breakdown,
    compute_hidi_mood,
    compute_streak,
    current_week_bounds,
    recalculate_daily_points,
    to_ist_date,
    today_ist,
    weekly_points_total,
)
from app.sarvam import (
    SAFETY_DISCLAIMER,
    ai_rate_limiter,
    generate_coaching_line,
    generate_meme_caption,
    generate_workout_plan_with_sarvam,
)
from app.schemas import (
    AIPlanRequest,
    ChallengeCreateRequest,
    ChatMessageInput,
    CoachRequest,
    ExerciseCreateRequest,
    FriendRequestInput,
    LoginRequest,
    MemeCaptionRequest,
    PlanCreateRequest,
    ProfileUpdateRequest,
    SessionSyncRequest,
    SignupRequest,
)
from app.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)
from app.seed import seed_all


@asynccontextmanager
async def lifespan(_: FastAPI):
    db_module.init_db()
    seed_all()
    yield


app = FastAPI(title="Hidiji API", version="1.0.0", lifespan=lifespan)

settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

bearer_scheme = HTTPBearer(auto_error=False)


# ---------------------------------------------------------------------------
# WebSocket Connection Manager for real-time 1:1 chat
# ---------------------------------------------------------------------------
class ChatManager:
    def __init__(self) -> None:
        self.connections: dict[int, set[WebSocket]] = {}

    async def connect(self, user_id: int, ws: WebSocket) -> None:
        await ws.accept()
        self.connections.setdefault(user_id, set()).add(ws)

    def disconnect(self, user_id: int, ws: WebSocket) -> None:
        sockets = self.connections.get(user_id)
        if sockets:
            sockets.discard(ws)
            if not sockets:
                self.connections.pop(user_id, None)

    async def send_to_user(self, user_id: int, payload: dict[str, Any]) -> None:
        sockets = list(self.connections.get(user_id, ()))
        dead: list[WebSocket] = []
        for ws in sockets:
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(user_id, ws)


chat_manager = ChatManager()


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if creds is None or not creds.credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing token")
    payload = decode_access_token(creds.credentials)
    if not payload or "sub" not in payload:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    user = db.get(User, int(payload["sub"]))
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    return user


def serialize_me(u: User) -> dict[str, Any]:
    return {
        "id": u.id,
        "username": u.username,
        "name": u.name,
        "email": u.email or "",
        "mood": u.mood or "energized",
        "about": u.about or "",
        "avatar_url": u.avatar_url or "",
        "age": u.age,
        "weight_kg": u.weight_kg,
        "height_cm": u.height_cm,
        "goal": u.goal,
        "experience": u.experience,
        "injuries": u.injuries,
        "rest_days": u.rest_days or [],
        "daily_target_minutes": u.daily_target_minutes,
    }


def serialize_friend_public(u: User) -> dict[str, Any]:
    """Never expose email, weight, height, injuries, or raw readings to friends."""
    return {
        "id": u.id,
        "username": u.username,
        "name": u.name,
        "mood": u.mood or "energized",
        "about": u.about or "",
        "avatar_url": u.avatar_url or "",
    }


def serialize_notification(n: Notification) -> dict[str, Any]:
    return {
        "id": n.id,
        "kind": n.kind,
        "actor_id": n.actor_id,
        "reference_id": n.reference_id,
        "message": n.message,
        "is_read": n.is_read,
        "created_at": n.created_at.isoformat() if n.created_at else "",
    }


def serialize_plan(plan: Plan) -> dict[str, Any]:
    return {
        "id": plan.id,
        "owner_id": plan.owner_id,
        "title": plan.title,
        "description": plan.description,
        "kind": plan.kind,
        "focus": plan.focus,
        "disclaimer": SAFETY_DISCLAIMER,
        "items": [
            {
                "id": it.id,
                "exercise_id": it.exercise_id,
                "name": it.exercise.name if it.exercise else it.exercise_id,
                "body_part": it.exercise.body_part if it.exercise else "",
                "instruction": it.exercise.instruction if it.exercise else "",
                "met_value": it.exercise.met_value if it.exercise else 3.5,
                "equipment": it.exercise.equipment if it.exercise else "Bodyweight",
                "sets": it.sets,
                "reps": it.reps,
                "rest_seconds": it.rest_seconds,
                "sort_order": it.sort_order,
            }
            for it in plan.items
        ],
    }


def accepted_friend_ids(db: Session, user_id: int) -> set[int]:
    rows = (
        db.query(Friendship)
        .filter(
            Friendship.status == "accepted",
            or_(Friendship.requester_id == user_id, Friendship.addressee_id == user_id),
        )
        .all()
    )
    ids: set[int] = set()
    for f in rows:
        ids.add(f.addressee_id if f.requester_id == user_id else f.requester_id)
    return ids


def require_accepted_friend(db: Session, user_id: int, other_id: int) -> User:
    if other_id == user_id:
        raise HTTPException(status_code=400, detail="Cannot target yourself")
    if other_id not in accepted_friend_ids(db, user_id):
        raise HTTPException(status_code=403, detail="Only accepted friends can access this")
    other = db.get(User, other_id)
    if other is None:
        raise HTTPException(status_code=404, detail="Friend not found")
    return other


# ---------------------------------------------------------------------------
# Health & Auth
# ---------------------------------------------------------------------------
@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "hidiji-backend"}


@app.post("/auth/signup", status_code=201)
def signup(req: SignupRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    existing = db.query(User).filter(User.username == req.username.lower()).first()
    if existing:
        raise HTTPException(status_code=409, detail="Username is already taken")

    user = User(
        username=req.username.lower(),
        password_hash=hash_password(req.password),
        name=req.name.strip(),
        age=req.age,
        weight_kg=req.weight_kg,
        height_cm=req.height_cm,
        goal=req.goal,
        experience=req.experience,
        injuries=req.injuries.strip(),
        rest_days=req.rest_days,
        daily_target_minutes=req.daily_target_minutes,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.username)
    return {"token": token, "user": serialize_me(user)}


@app.post("/auth/login")
def login(req: LoginRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    user = db.query(User).filter(User.username == req.username.lower().strip()).first()
    if user is None or not verify_password(req.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    token = create_access_token(user.id, user.username)
    return {"token": token, "user": serialize_me(user)}


@app.get("/auth/me")
def get_me(user: User = Depends(get_current_user)) -> dict[str, Any]:
    return serialize_me(user)


@app.put("/auth/me")
def update_me(
    req: ProfileUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    for field in (
        "name",
        "email",
        "mood",
        "about",
        "avatar_url",
        "age",
        "weight_kg",
        "height_cm",
        "goal",
        "experience",
        "injuries",
        "rest_days",
        "daily_target_minutes",
    ):
        val = getattr(req, field)
        if val is not None:
            setattr(user, field, val)
    db.commit()
    db.refresh(user)
    recalculate_daily_points(db, user, today_ist().isoformat())
    return serialize_me(user)


# ---------------------------------------------------------------------------
# Home & Exercises
# ---------------------------------------------------------------------------
@app.get("/home")
def get_home(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    today = today_ist()
    today_str = today.isoformat()
    dp = recalculate_daily_points(db, user, today_str)
    streak = compute_streak(db, user, today)
    weekly_total, _ = weekly_points_total(db, user.id, today)
    mood = compute_hidi_mood(dp.total_points, dp.is_rest_day)
    monday, sunday = current_week_bounds(today)

    return {
        "date": today_str,
        "timezone": "Asia/Kolkata",
        "daily_target_minutes": user.daily_target_minutes,
        "active_minutes": dp.active_minutes,
        "target_progress": round(
            1.0
            if dp.is_rest_day
            else min(dp.active_minutes / max(user.daily_target_minutes, 1), 1.0),
            3,
        ),
        "today_points": dp.total_points,
        "active_score": dp.active_score,
        "sets_score": dp.sets_score,
        "bonus_score": dp.bonus_score,
        "is_rest_day": dp.is_rest_day,
        "streak": streak,
        "hidi_mood": mood,
        "weekly_points": weekly_total,
        "week_start": monday.isoformat(),
        "week_end": sunday.isoformat(),
        "disclaimer": SAFETY_DISCLAIMER,
    }


@app.get("/exercises")
def list_exercises(
    body_part: str | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[dict[str, Any]]:
    q = db.query(Exercise).filter(or_(Exercise.owner_id.is_(None), Exercise.owner_id == user.id))
    if body_part:
        q = q.filter(Exercise.body_part == body_part.lower())
    rows = q.order_by(Exercise.owner_id.is_(None), Exercise.body_part, Exercise.name).all()
    return [
        {
            "id": e.id,
            "name": e.name,
            "body_part": e.body_part,
            "instruction": e.instruction,
            "met_value": e.met_value,
            "equipment": e.equipment,
            "is_custom": e.owner_id is not None,
        }
        for e in rows
    ]


@app.post("/exercises", status_code=201)
def create_custom_exercise(
    req: ExerciseCreateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    ex = Exercise(
        id=f"custom-{user.id}-{uuid4().hex[:8]}",
        owner_id=user.id,
        name=req.name.strip(),
        body_part=req.body_part,
        instruction=req.instruction.strip(),
        met_value=req.met_value,
        equipment=req.equipment.strip(),
    )
    db.add(ex)
    db.commit()
    db.refresh(ex)
    return {
        "id": ex.id,
        "name": ex.name,
        "body_part": ex.body_part,
        "instruction": ex.instruction,
        "met_value": ex.met_value,
        "equipment": ex.equipment,
        "is_custom": True,
    }


# ---------------------------------------------------------------------------
# Plans (ready-made, custom, AI)
# ---------------------------------------------------------------------------
@app.get("/plans")
def list_plans(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    plans = (
        db.query(Plan)
        .options(joinedload(Plan.items).joinedload(PlanItem.exercise))
        .filter(
            Plan.kind != "challenge",
            or_(Plan.owner_id.is_(None), Plan.owner_id == user.id),
        )
        .order_by(Plan.owner_id.is_(None).desc(), Plan.created_at.desc())
        .all()
    )
    return [serialize_plan(p) for p in plans]


@app.post("/plans", status_code=201)
def create_plan(
    req: PlanCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    valid_ids = {e.id for e in db.query(Exercise.id).all()}
    for item in req.items:
        if item.exercise_id not in valid_ids:
            raise HTTPException(
                status_code=400, detail=f"Unknown exercise_id: {item.exercise_id}"
            )

    plan = Plan(
        owner_id=user.id,
        title=req.title.strip(),
        description=req.description.strip(),
        kind="custom",
        focus=req.focus,
    )
    db.add(plan)
    db.flush()
    for idx, item in enumerate(req.items):
        db.add(
            PlanItem(
                plan_id=plan.id,
                exercise_id=item.exercise_id,
                sort_order=idx,
                sets=item.sets,
                reps=item.reps,
                rest_seconds=item.rest_seconds,
            )
        )
    db.commit()
    loaded = (
        db.query(Plan)
        .options(joinedload(Plan.items).joinedload(PlanItem.exercise))
        .filter(Plan.id == plan.id)
        .first()
    )
    return serialize_plan(loaded)


@app.put("/plans/{plan_id}")
def update_plan(
    plan_id: int,
    req: PlanCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    plan = db.query(Plan).filter(Plan.id == plan_id, Plan.owner_id == user.id).first()
    if plan is None:
        raise HTTPException(status_code=404, detail="Custom plan not found")

    valid_ids = {e.id for e in db.query(Exercise.id).all()}
    for item in req.items:
        if item.exercise_id not in valid_ids:
            raise HTTPException(
                status_code=400, detail=f"Unknown exercise_id: {item.exercise_id}"
            )

    plan.title = req.title.strip()
    plan.description = req.description.strip()
    plan.focus = req.focus
    db.query(PlanItem).filter(PlanItem.plan_id == plan.id).delete()
    for idx, item in enumerate(req.items):
        db.add(
            PlanItem(
                plan_id=plan.id,
                exercise_id=item.exercise_id,
                sort_order=idx,
                sets=item.sets,
                reps=item.reps,
                rest_seconds=item.rest_seconds,
            )
        )
    db.commit()
    loaded = (
        db.query(Plan)
        .options(joinedload(Plan.items).joinedload(PlanItem.exercise))
        .filter(Plan.id == plan.id)
        .first()
    )
    return serialize_plan(loaded)


@app.delete("/plans/{plan_id}", status_code=204)
def delete_plan(
    plan_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    plan = db.query(Plan).filter(Plan.id == plan_id, Plan.owner_id == user.id).first()
    if plan is None:
        raise HTTPException(status_code=404, detail="Custom plan not found")
    db.delete(plan)
    db.commit()


def _pick_closest_ready_made(db: Session, goal: str) -> Plan:
    g = (goal or "").lower()
    target_focus = "core"
    if "ab" in g:
        target_focus = "abs"
    elif "arm" in g or "bicep" in g:
        target_focus = "biceps"
    plan = (
        db.query(Plan)
        .options(joinedload(Plan.items).joinedload(PlanItem.exercise))
        .filter(Plan.owner_id.is_(None), Plan.focus == target_focus)
        .first()
    )
    if plan is None:
        plan = (
            db.query(Plan)
            .options(joinedload(Plan.items).joinedload(PlanItem.exercise))
            .filter(Plan.owner_id.is_(None))
            .first()
        )
    return plan


@app.post("/plans/ai")
async def create_ai_plan(
    req: AIPlanRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    if not ai_rate_limiter.allow(user.id):
        raise HTTPException(status_code=429, detail="Too many AI requests. Try again in a minute.")

    profile = {
        "age": req.age or user.age,
        "weight_kg": req.weight_kg or user.weight_kg,
        "height_cm": req.height_cm or user.height_cm,
        "goal": req.goal or user.goal,
        "experience": req.experience or user.experience,
        "injuries": req.injuries if req.injuries is not None else user.injuries,
    }
    exercises = [
        {
            "id": e.id,
            "name": e.name,
            "body_part": e.body_part,
            "equipment": e.equipment,
        }
        for e in db.query(Exercise).filter(Exercise.owner_id.is_(None)).all()
    ]

    ai_plan, err = await generate_workout_plan_with_sarvam(profile, exercises)
    if ai_plan is not None:
        plan = Plan(
            owner_id=user.id,
            title=ai_plan.title,
            description=ai_plan.description,
            kind="ai",
            focus=ai_plan.focus,
        )
        db.add(plan)
        db.flush()
        for idx, item in enumerate(ai_plan.items):
            db.add(
                PlanItem(
                    plan_id=plan.id,
                    exercise_id=item.exercise_id,
                    sort_order=idx,
                    sets=item.sets,
                    reps=item.reps,
                    rest_seconds=item.rest_seconds,
                )
            )
        db.commit()
        loaded = (
            db.query(Plan)
            .options(joinedload(Plan.items).joinedload(PlanItem.exercise))
            .filter(Plan.id == plan.id)
            .first()
        )
        return {
            "fallback": False,
            "message": "Created with Sarvam AI (sarvam-105b).",
            "plan": serialize_plan(loaded),
            "disclaimer": SAFETY_DISCLAIMER,
        }

    fallback_plan = _pick_closest_ready_made(db, profile["goal"])
    return {
        "fallback": True,
        "reason": err,
        "message": (
            "Hidi's AI coach is unavailable right now, so here is the closest "
            f"ready-made plan: {fallback_plan.title}."
        ),
        "plan": serialize_plan(fallback_plan),
        "disclaimer": SAFETY_DISCLAIMER,
    }


# ---------------------------------------------------------------------------
# Sessions & Points
# ---------------------------------------------------------------------------
@app.post("/sessions/sync")
def sync_session(
    req: SessionSyncRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    local_date_str = to_ist_date(req.started_at)
    existing = db.get(WorkoutSession, req.id)
    if existing is not None:
        if existing.user_id != user.id:
            raise HTTPException(status_code=403, detail="Session id belongs to another user")
        # Idempotent sync: never double-count points
        dp = recalculate_daily_points(db, user, existing.local_date)
        return {
            "duplicate": True,
            "session_id": existing.id,
            "daily_points": {
                "date": dp.local_date,
                "active_minutes": dp.active_minutes,
                "active_score": dp.active_score,
                "sets_score": dp.sets_score,
                "bonus_score": dp.bonus_score,
                "total_points": dp.total_points,
                "is_rest_day": dp.is_rest_day,
            },
        }

    if req.plan_id is not None:
        plan = db.get(Plan, req.plan_id)
        if plan is None:
            raise HTTPException(status_code=403, detail="Plan not accessible")
        if plan.kind == "challenge":
            ch_access = (
                db.query(Challenge)
                .filter(
                    Challenge.plan_id == plan.id,
                    or_(Challenge.challenger_id == user.id, Challenge.opponent_id == user.id),
                )
                .first()
            )
            if ch_access is None:
                raise HTTPException(status_code=403, detail="Challenge plan not accessible")
        elif plan.owner_id is not None and plan.owner_id != user.id:
            raise HTTPException(status_code=403, detail="Plan not accessible")

    started = req.started_at if req.started_at.tzinfo else req.started_at.replace(tzinfo=timezone.utc)
    ended = req.ended_at if req.ended_at.tzinfo else req.ended_at.replace(tzinfo=timezone.utc)
    elapsed_minutes = max(0.0, (ended - started).total_seconds() / 60.0)
    capped_active_minutes = round(min(req.active_minutes, elapsed_minutes + 1.0), 2)
    capped_completed_sets = min(req.completed_sets, req.planned_sets)

    ws = WorkoutSession(
        id=req.id,
        user_id=user.id,
        plan_id=req.plan_id,
        source=req.source,
        started_at=req.started_at,
        ended_at=req.ended_at,
        local_date=local_date_str,
        active_minutes=capped_active_minutes,
        planned_sets=req.planned_sets,
        completed_sets=capped_completed_sets,
        laps_count=req.laps_count,
        calories=req.calories,
    )
    db.add(ws)
    db.flush()

    for r in req.readings:
        db.add(
            Reading(
                session_id=ws.id,
                user_id=user.id,
                recorded_at=r.recorded_at,
                pulse_bpm=r.pulse_bpm,
                spo2_pct=r.spo2_pct,
                stress_level=r.stress_level,
                hrv_ms=r.hrv_ms,
                source=r.source,
                is_demo=False,
            )
        )
    db.commit()

    # Credit active 1v1 challenge score if this session used the challenge's exact plan/exercise
    if req.plan_id is not None:
        now_utc = datetime.now(timezone.utc)
        active_challenges = (
            db.query(Challenge)
            .filter(
                Challenge.plan_id == req.plan_id,
                Challenge.status == "accepted",
                or_(Challenge.challenger_id == user.id, Challenge.opponent_id == user.id),
            )
            .all()
        )
        for ch in active_challenges:
            ends = ch.ends_at if ch.ends_at.tzinfo else ch.ends_at.replace(tzinfo=timezone.utc)
            if now_utc <= ends:
                _, _, _, sess_pts = calculate_points_breakdown(
                    active_minutes=capped_active_minutes,
                    daily_target_minutes=user.daily_target_minutes,
                    completed_sets=capped_completed_sets,
                    planned_sets=req.planned_sets,
                    is_rest_day=False,
                )
                # Ensure completing at least 1 set awards meaningful challenge progress
                if capped_completed_sets > 0 and sess_pts == 0:
                    sess_pts = 10
                if ch.challenger_id == user.id:
                    ch.challenger_score += sess_pts
                    ch.challenger_completed_at = now_utc
                else:
                    ch.opponent_score += sess_pts
                    ch.opponent_completed_at = now_utc
        db.commit()

    dp = recalculate_daily_points(db, user, local_date_str)
    return {
        "duplicate": False,
        "session_id": ws.id,
        "daily_points": {
            "date": dp.local_date,
            "active_minutes": dp.active_minutes,
            "active_score": dp.active_score,
            "sets_score": dp.sets_score,
            "bonus_score": dp.bonus_score,
            "total_points": dp.total_points,
            "is_rest_day": dp.is_rest_day,
        },
    }


@app.get("/sessions")
def list_sessions(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    rows = (
        db.query(WorkoutSession)
        .filter(WorkoutSession.user_id == user.id)
        .order_by(WorkoutSession.started_at.desc())
        .limit(30)
        .all()
    )
    return [
        {
            "id": s.id,
            "plan_id": s.plan_id,
            "source": s.source,
            "local_date": s.local_date,
            "started_at": s.started_at.isoformat(),
            "ended_at": s.ended_at.isoformat(),
            "active_minutes": s.active_minutes,
            "planned_sets": s.planned_sets,
            "completed_sets": s.completed_sets,
            "laps_count": s.laps_count,
            "calories": s.calories,
        }
        for s in rows
    ]


@app.get("/points/history")
def points_history(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    rows = (
        db.query(DailyPoints)
        .filter(DailyPoints.user_id == user.id)
        .order_by(DailyPoints.local_date.desc())
        .limit(14)
        .all()
    )
    return [
        {
            "date": r.local_date,
            "active_minutes": r.active_minutes,
            "completed_sets": r.completed_sets,
            "planned_sets": r.planned_sets,
            "is_rest_day": r.is_rest_day,
            "active_score": r.active_score,
            "sets_score": r.sets_score,
            "bonus_score": r.bonus_score,
            "total_points": r.total_points,
        }
        for r in rows
    ]


# ---------------------------------------------------------------------------
# Friends, Duel, Co-op, Leaderboard
# ---------------------------------------------------------------------------
@app.get("/friends")
def list_friends(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    rows = (
        db.query(Friendship)
        .filter(or_(Friendship.requester_id == user.id, Friendship.addressee_id == user.id))
        .order_by(Friendship.updated_at.desc())
        .all()
    )
    accepted: list[dict[str, Any]] = []
    incoming: list[dict[str, Any]] = []
    outgoing: list[dict[str, Any]] = []
    my_week, _ = weekly_points_total(db, user.id)

    for f in rows:
        other_id = f.addressee_id if f.requester_id == user.id else f.requester_id
        other = db.get(User, other_id)
        if not other:
            continue
        if f.status == "accepted":
            their_week, _ = weekly_points_total(db, other.id)
            accepted.append(
                {
                    "friendship_id": f.id,
                    "friend": serialize_friend_public(other),
                    "my_weekly_points": my_week,
                    "their_weekly_points": their_week,
                    "coop_total": my_week + their_week,
                    "coop_target": COOP_TARGET,
                }
            )
        elif f.addressee_id == user.id:
            incoming.append(
                {
                    "friendship_id": f.id,
                    "user": serialize_friend_public(other),
                }
            )
        else:
            outgoing.append(
                {
                    "friendship_id": f.id,
                    "user": serialize_friend_public(other),
                }
            )

    return {
        "accepted": accepted,
        "incoming": incoming,
        "outgoing": outgoing,
        "coop_target": COOP_TARGET,
    }


@app.get("/friends/suggestions")
def friend_suggestions(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    """Suggest other users not yet connected (accepted or pending). Public fields only."""
    existing_rows = (
        db.query(Friendship)
        .filter(or_(Friendship.requester_id == user.id, Friendship.addressee_id == user.id))
        .all()
    )
    excluded_ids = {user.id}
    for f in existing_rows:
        excluded_ids.add(f.requester_id)
        excluded_ids.add(f.addressee_id)

    candidates = (
        db.query(User)
        .filter(~User.id.in_(excluded_ids))
        .order_by(User.created_at.desc())
        .limit(10)
        .all()
    )
    return [serialize_friend_public(u) for u in candidates]


@app.post("/friends/request", status_code=201)
async def send_friend_request(
    req: FriendRequestInput,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    target = db.query(User).filter(User.username == req.username.lower().strip()).first()
    if target is None:
        raise HTTPException(status_code=404, detail="User not found")
    if target.id == user.id:
        raise HTTPException(status_code=400, detail="You cannot add yourself")

    existing = (
        db.query(Friendship)
        .filter(
            or_(
                (Friendship.requester_id == user.id) & (Friendship.addressee_id == target.id),
                (Friendship.requester_id == target.id) & (Friendship.addressee_id == user.id),
            )
        )
        .first()
    )
    if existing:
        if existing.status == "accepted":
            return {"status": "already_friends", "friendship_id": existing.id}
        return {"status": "pending", "friendship_id": existing.id}

    fr = Friendship(requester_id=user.id, addressee_id=target.id, status="pending")
    db.add(fr)
    db.flush()

    notif = Notification(
        user_id=target.id,
        kind="friend_request",
        actor_id=user.id,
        reference_id=fr.id,
        message=f"{user.name} (@{user.username}) sent you a friend request!",
        is_read=False,
    )
    db.add(notif)
    db.commit()
    db.refresh(fr)
    db.refresh(notif)

    await chat_manager.send_to_user(
        target.id,
        {"type": "notification", "notification": serialize_notification(notif)},
    )
    return {
        "status": "pending",
        "friendship_id": fr.id,
        "user": serialize_friend_public(target),
    }


@app.post("/friends/{friendship_id}/accept")
async def accept_friend_request(
    friendship_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    fr = db.get(Friendship, friendship_id)
    if fr is None or fr.addressee_id != user.id:
        raise HTTPException(status_code=404, detail="Friend request not found")
    fr.status = "accepted"

    # Mark matching friend_request notification as read
    db.query(Notification).filter(
        Notification.user_id == user.id,
        Notification.kind == "friend_request",
        Notification.reference_id == fr.id,
    ).update({"is_read": True})

    notif = Notification(
        user_id=fr.requester_id,
        kind="friend_accepted",
        actor_id=user.id,
        reference_id=fr.id,
        message=f"{user.name} (@{user.username}) accepted your friend request!",
        is_read=False,
    )
    db.add(notif)
    db.commit()
    db.refresh(notif)

    await chat_manager.send_to_user(
        fr.requester_id,
        {"type": "notification", "notification": serialize_notification(notif)},
    )
    return {"status": "accepted", "friendship_id": fr.id}


@app.get("/notifications")
def list_notifications(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    rows = (
        db.query(Notification)
        .filter(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(30)
        .all()
    )
    unread = sum(1 for n in rows if not n.is_read)
    return {
        "unread_count": unread,
        "items": [serialize_notification(n) for n in rows],
    }


@app.post("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    n = (
        db.query(Notification)
        .filter(Notification.id == notification_id, Notification.user_id == user.id)
        .first()
    )
    if n is None:
        raise HTTPException(status_code=404, detail="Notification not found")
    n.is_read = True
    db.commit()
    return {"ok": True}


@app.post("/notifications/read-all")
def mark_all_notifications_read(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    db.query(Notification).filter(
        Notification.user_id == user.id, Notification.is_read.is_(False)
    ).update({"is_read": True})
    db.commit()
    return {"ok": True}


@app.get("/friends/duel/{friend_id}")
def get_duel(
    friend_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    friend = require_accepted_friend(db, user.id, friend_id)
    monday, sunday = current_week_bounds()
    my_total, _ = weekly_points_total(db, user.id)
    their_total, _ = weekly_points_total(db, friend.id)
    return {
        "week_start": monday.isoformat(),
        "week_end": sunday.isoformat(),
        "me": {
            "id": user.id,
            "username": user.username,
            "name": user.name,
            "weekly_points": my_total,
        },
        "friend": {
            "id": friend.id,
            "username": friend.username,
            "name": friend.name,
            "weekly_points": their_total,
        },
        "coop_total": my_total + their_total,
        "coop_target": COOP_TARGET,
    }


@app.get("/leaderboard")
def get_leaderboard(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict[str, Any]:
    monday, sunday = current_week_bounds()
    ids = list(accepted_friend_ids(db, user.id)) + [user.id]
    entries: list[dict[str, Any]] = []
    for uid in ids:
        u = db.get(User, uid)
        if not u:
            continue
        pts, _ = weekly_points_total(db, uid)
        entries.append(
            {
                "id": u.id,
                "username": u.username,
                "name": u.name,
                "is_me": u.id == user.id,
                "weekly_points": pts,
            }
        )
    entries.sort(key=lambda e: (-e["weekly_points"], e["name"]))
    for rank, e in enumerate(entries, start=1):
        e["rank"] = rank
    return {
        "week_start": monday.isoformat(),
        "week_end": sunday.isoformat(),
        "entries": entries,
    }


# ---------------------------------------------------------------------------
# 1v1 Challenge Mode
# ---------------------------------------------------------------------------
def _finalize_challenge_if_expired(ch: Challenge) -> bool:
    if ch.status != "accepted":
        return False
    now_utc = datetime.now(timezone.utc)
    ends = ch.ends_at if ch.ends_at.tzinfo else ch.ends_at.replace(tzinfo=timezone.utc)
    if now_utc < ends:
        return False
    ch.status = "completed"
    if ch.challenger_score > ch.opponent_score:
        ch.winner_id = ch.challenger_id
    elif ch.opponent_score > ch.challenger_score:
        ch.winner_id = ch.opponent_id
    elif ch.challenger_score > 0:
        # Tie-breaker: whoever finished earlier wins so there is only one winner
        c_at = ch.challenger_completed_at or ends
        o_at = ch.opponent_completed_at or ends
        ch.winner_id = ch.challenger_id if c_at <= o_at else ch.opponent_id
    else:
        ch.winner_id = None
    return True


def _serialize_challenge(db: Session, ch: Challenge, me_id: int) -> dict[str, Any]:
    challenger = db.get(User, ch.challenger_id)
    opponent = db.get(User, ch.opponent_id)
    exercise = db.get(Exercise, ch.exercise_id)
    plan = (
        db.query(Plan)
        .options(joinedload(Plan.items).joinedload(PlanItem.exercise))
        .filter(Plan.id == ch.plan_id)
        .first()
    )
    i_am_challenger = ch.challenger_id == me_id
    me_user = challenger if i_am_challenger else opponent
    friend_user = opponent if i_am_challenger else challenger
    my_score = ch.challenger_score if i_am_challenger else ch.opponent_score
    friend_score = ch.opponent_score if i_am_challenger else ch.challenger_score
    winner_user = db.get(User, ch.winner_id) if ch.winner_id else None

    return {
        "id": ch.id,
        "name": "1v1 challenge",
        "status": ch.status,
        "is_incoming": ch.opponent_id == me_id and ch.status == "pending",
        "exercise_id": ch.exercise_id,
        "exercise_name": exercise.name if exercise else ch.exercise_id,
        "sets": ch.sets,
        "reps": ch.reps,
        "rest_seconds": ch.rest_seconds,
        "duration_minutes": ch.duration_minutes,
        "created_at": ch.created_at.isoformat() if ch.created_at else "",
        "ends_at": ch.ends_at.isoformat() if ch.ends_at else "",
        "my_score": my_score,
        "friend_score": friend_score,
        "me": serialize_friend_public(me_user) if me_user else None,
        "friend": serialize_friend_public(friend_user) if friend_user else None,
        "winner_id": ch.winner_id,
        "winner_name": winner_user.name if winner_user else None,
        "plan": serialize_plan(plan) if plan else None,
    }


@app.get("/challenges")
def list_challenges(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[dict[str, Any]]:
    rows = (
        db.query(Challenge)
        .filter(or_(Challenge.challenger_id == user.id, Challenge.opponent_id == user.id))
        .order_by(Challenge.created_at.desc())
        .limit(20)
        .all()
    )
    changed = False
    for ch in rows:
        if _finalize_challenge_if_expired(ch):
            changed = True
    if changed:
        db.commit()
    return [_serialize_challenge(db, ch, user.id) for ch in rows]


@app.post("/challenges", status_code=201)
async def create_challenge(
    req: ChallengeCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    friend = require_accepted_friend(db, user.id, req.friend_id)
    ex = db.get(Exercise, req.exercise_id)
    if ex is None:
        raise HTTPException(status_code=404, detail="Exercise not found")

    plan = Plan(
        owner_id=None,
        title=f"1v1 challenge: {ex.name}",
        description=f"Both players complete {ex.name} ({req.sets}×{req.reps}) within {req.duration_minutes} min. Higher score wins!",
        kind="challenge",
        focus=ex.body_part,
    )
    db.add(plan)
    db.flush()
    db.add(
        PlanItem(
            plan_id=plan.id,
            exercise_id=ex.id,
            sort_order=0,
            sets=req.sets,
            reps=req.reps,
            rest_seconds=req.rest_seconds,
        )
    )
    now_utc = datetime.now(timezone.utc)
    ch = Challenge(
        challenger_id=user.id,
        opponent_id=friend.id,
        exercise_id=ex.id,
        plan_id=plan.id,
        sets=req.sets,
        reps=req.reps,
        rest_seconds=req.rest_seconds,
        duration_minutes=req.duration_minutes,
        status="pending",
        created_at=now_utc,
        ends_at=now_utc + timedelta(minutes=req.duration_minutes),
    )
    db.add(ch)
    db.flush()

    notif = Notification(
        user_id=friend.id,
        kind="challenge_invite",
        actor_id=user.id,
        reference_id=ch.id,
        message=f"{user.name} invited you to a 1v1 challenge: {ex.name} ({req.duration_minutes} min)!",
        is_read=False,
    )
    db.add(notif)
    db.commit()
    db.refresh(ch)
    db.refresh(notif)

    await chat_manager.send_to_user(
        friend.id,
        {"type": "notification", "notification": serialize_notification(notif)},
    )
    return _serialize_challenge(db, ch, user.id)


@app.post("/challenges/{challenge_id}/accept")
async def accept_challenge(
    challenge_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ch = db.get(Challenge, challenge_id)
    if ch is None or ch.opponent_id != user.id or ch.status != "pending":
        raise HTTPException(status_code=404, detail="Pending 1v1 challenge not found")

    now_utc = datetime.now(timezone.utc)
    ch.status = "accepted"
    ch.ends_at = now_utc + timedelta(minutes=ch.duration_minutes)

    db.query(Notification).filter(
        Notification.user_id == user.id,
        Notification.kind == "challenge_invite",
        Notification.reference_id == ch.id,
    ).update({"is_read": True})

    notif = Notification(
        user_id=ch.challenger_id,
        kind="challenge_accepted",
        actor_id=user.id,
        reference_id=ch.id,
        message=f"{user.name} accepted your 1v1 challenge! Timer started.",
        is_read=False,
    )
    db.add(notif)
    db.commit()
    db.refresh(ch)
    db.refresh(notif)

    await chat_manager.send_to_user(
        ch.challenger_id,
        {"type": "notification", "notification": serialize_notification(notif)},
    )
    return _serialize_challenge(db, ch, user.id)


@app.post("/challenges/{challenge_id}/decline")
def decline_challenge(
    challenge_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ch = db.get(Challenge, challenge_id)
    if ch is None or ch.opponent_id != user.id or ch.status != "pending":
        raise HTTPException(status_code=404, detail="Pending 1v1 challenge not found")
    ch.status = "declined"
    db.query(Notification).filter(
        Notification.user_id == user.id,
        Notification.kind == "challenge_invite",
        Notification.reference_id == ch.id,
    ).update({"is_read": True})
    db.commit()
    return {"status": "declined", "id": ch.id}


# ---------------------------------------------------------------------------
# Stickers, Memes, AI Coaching
# ---------------------------------------------------------------------------
@app.get("/stickers")
def get_stickers(_: User = Depends(get_current_user)) -> list[dict[str, Any]]:
    return mongo_repo.list_stickers()


@app.get("/meme-templates")
def get_meme_templates(_: User = Depends(get_current_user)) -> list[dict[str, Any]]:
    return mongo_repo.list_meme_templates()


@app.post("/ai/coach")
async def ai_coach(
    req: CoachRequest,
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    if not ai_rate_limiter.allow(user.id):
        raise HTTPException(status_code=429, detail="Too many AI requests. Try again soon.")
    line, used_ai = await generate_coaching_line(req.context, seed_idx=user.id + datetime.now().second)
    return {"line": line, "used_ai": used_ai}


@app.post("/ai/meme-caption")
async def ai_meme_caption(
    req: MemeCaptionRequest,
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    if not ai_rate_limiter.allow(user.id):
        raise HTTPException(status_code=429, detail="Too many AI requests. Try again soon.")
    caption, used_ai = await generate_meme_caption(req.topic, seed_idx=user.id + datetime.now().second)
    return {"caption": caption, "used_ai": used_ai}


# ---------------------------------------------------------------------------
# Chat (REST + WebSocket)
# ---------------------------------------------------------------------------
@app.get("/chat/{friend_id}/messages")
def get_chat_messages(
    friend_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    require_accepted_friend(db, user.id, friend_id)
    return mongo_repo.list_messages(user.id, friend_id)


def _validate_chat_payload(kind: str, text: str, asset_id: str | None) -> str | None:
    if kind == "text":
        if not text.strip():
            return "Message text cannot be empty"
        return None
    if kind == "sticker":
        valid_ids = {s["id"] for s in mongo_repo.list_stickers()}
        if not asset_id or asset_id not in valid_ids:
            return "Unknown sticker asset_id"
        return None
    if kind == "meme":
        valid_ids = {m["id"] for m in mongo_repo.list_meme_templates()}
        if not asset_id or asset_id not in valid_ids:
            return "Unknown meme asset_id"
        return None
    return "Invalid message kind"


@app.post("/chat/{friend_id}/messages", status_code=201)
async def send_chat_message(
    friend_id: int,
    req: ChatMessageInput,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    require_accepted_friend(db, user.id, friend_id)
    err = _validate_chat_payload(req.kind, req.text, req.asset_id)
    if err:
        raise HTTPException(status_code=400, detail=err)

    msg = mongo_repo.add_message(
        sender_id=user.id,
        recipient_id=friend_id,
        kind=req.kind,
        text=req.text.strip(),
        asset_id=req.asset_id,
        caption=req.caption.strip(),
        top_text=req.top_text.strip(),
        bottom_text=req.bottom_text.strip(),
    )
    payload = {"type": "message", "message": msg}
    await chat_manager.send_to_user(friend_id, payload)
    await chat_manager.send_to_user(user.id, payload)
    return msg


@app.websocket("/ws/chat")
async def websocket_chat(ws: WebSocket, token: str = Query(default="")):
    payload = decode_access_token(token)
    if not payload or "sub" not in payload:
        await ws.close(code=4401)
        return
    user_id = int(payload["sub"])
    await chat_manager.connect(user_id, ws)
    try:
        while True:
            raw = await ws.receive_text()
            try:
                data = json.loads(raw)
            except (json.JSONDecodeError, TypeError):
                await ws.send_json({"type": "error", "detail": "Invalid JSON message"})
                continue
            if not isinstance(data, dict):
                await ws.send_json({"type": "error", "detail": "Message must be a JSON object"})
                continue
            if data.get("type") == "ping":
                await ws.send_json({"type": "pong"})
                continue
            if data.get("type") != "send":
                continue

            try:
                recipient_id = int(data.get("recipient_id", 0))
            except (TypeError, ValueError):
                await ws.send_json({"type": "error", "detail": "Invalid recipient_id"})
                continue
            db = db_module.SessionLocal()
            try:
                if recipient_id not in accepted_friend_ids(db, user_id):
                    await ws.send_json({"type": "error", "detail": "Not accepted friends"})
                    continue
            finally:
                db.close()

            kind = str(data.get("kind", "text"))
            msg_text = str(data.get("text", "")).strip()[:1000]
            asset_id = data.get("asset_id")
            err = _validate_chat_payload(kind, msg_text, asset_id)
            if err:
                await ws.send_json({"type": "error", "detail": err})
                continue
            msg = mongo_repo.add_message(
                sender_id=user_id,
                recipient_id=recipient_id,
                kind=kind,
                text=msg_text,
                asset_id=asset_id,
                caption=str(data.get("caption", "")).strip()[:160],
                top_text=str(data.get("top_text", "")).strip()[:80],
                bottom_text=str(data.get("bottom_text", "")).strip()[:80],
            )
            event = {"type": "message", "message": msg}
            await chat_manager.send_to_user(recipient_id, event)
            await chat_manager.send_to_user(user_id, event)
    except WebSocketDisconnect:
        pass
    finally:
        chat_manager.disconnect(user_id, ws)
