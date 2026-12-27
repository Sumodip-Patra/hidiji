"""Idempotent seed script for exercises, ready-made plans, assets, asha & ravi."""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

logger = logging.getLogger("hidiji.seed")

from app.config import get_settings
from app import db as db_module
from app.models import (
    Exercise,
    Friendship,
    Plan,
    PlanItem,
    Reading,
    User,
    WorkoutSession,
)
from app.mongo import mongo_repo
from app.points import IST, recalculate_daily_points, today_ist
from app.security import hash_password
from app.seed_data import EXERCISES, MEME_TEMPLATES, READY_MADE_PLANS, STICKERS


def seed_all(db: Session | None = None, seed_demo_users: bool | None = None) -> None:
    if seed_demo_users is None:
        seed_demo_users = get_settings().seed_demo_users
    own_session = db is None
    if db is None:
        db_module.init_db()
        db = db_module.SessionLocal()
    try:
        # 1. Exercises (idempotent)
        for ex in EXERCISES:
            existing = db.get(Exercise, ex["id"])
            if existing is None:
                db.add(Exercise(**ex))
            else:
                existing.name = ex["name"]
                existing.body_part = ex["body_part"]
                existing.instruction = ex["instruction"]
                existing.met_value = ex["met_value"]
                existing.equipment = ex["equipment"]
        db.commit()

        # 2. Ready-made plans (idempotent)
        for rp in READY_MADE_PLANS:
            existing_plan = (
                db.query(Plan)
                .filter(Plan.owner_id.is_(None), Plan.title == rp["title"])
                .first()
            )
            if existing_plan is None:
                plan = Plan(
                    owner_id=None,
                    title=rp["title"],
                    description=rp["description"],
                    kind="ready_made",
                    focus=rp["focus"],
                )
                db.add(plan)
                db.flush()
                for idx, item in enumerate(rp["items"]):
                    db.add(
                        PlanItem(
                            plan_id=plan.id,
                            exercise_id=item["exercise_id"],
                            sort_order=idx,
                            sets=item["sets"],
                            reps=item["reps"],
                            rest_seconds=item["rest_seconds"],
                        )
                    )
        db.commit()

        # 3. MongoDB stickers & meme templates
        try:
            mongo_repo.ensure_indexes()
            mongo_repo.seed_assets(STICKERS, MEME_TEMPLATES)
        except Exception as exc:
            # Keep startup resilient if Mongo is temporarily unreachable during unit tests
            logger.warning("Skipping MongoDB asset seed (%s)", type(exc).__name__)

        if not seed_demo_users:
            return

        # 4. Demo users: asha and ravi (password: demo1234)
        asha = _ensure_user(
            db,
            username="asha",
            name="Asha Nair",
            age=26,
            weight_kg=58.0,
            height_cm=163.0,
            goal="core_strength",
            experience="intermediate",
            injuries="",
            rest_days=[6],  # Sunday
            daily_target_minutes=30,
        )
        ravi = _ensure_user(
            db,
            username="ravi",
            name="Ravi Menon",
            age=28,
            weight_kg=74.0,
            height_cm=176.0,
            goal="build_arms",
            experience="beginner",
            injuries="mild left wrist soreness",
            rest_days=[2, 6],  # Wed, Sun
            daily_target_minutes=30,
        )

        # 5. Accepted friendship
        pair = (
            db.query(Friendship)
            .filter(
                ((Friendship.requester_id == asha.id) & (Friendship.addressee_id == ravi.id))
                | ((Friendship.requester_id == ravi.id) & (Friendship.addressee_id == asha.id))
            )
            .first()
        )
        if pair is None:
            db.add(
                Friendship(
                    requester_id=asha.id,
                    addressee_id=ravi.id,
                    status="accepted",
                )
            )
            db.commit()

        # 6. Seed a week of points/sessions for asha and ravi (idempotent by session id)
        abs_plan = (
            db.query(Plan)
            .filter(Plan.owner_id.is_(None), Plan.focus == "abs")
            .first()
        )
        today = today_ist()
        asha_minutes = [32, 28, 35, 22, 30, 34, 18]
        ravi_minutes = [25, 30, 15, 28, 32, 24, 12]
        for offset in range(6, -1, -1):
            day = today - timedelta(days=offset)
            day_str = day.isoformat()
            idx = 6 - offset
            _seed_day_session(
                db,
                user=asha,
                session_id=f"seed-asha-{day_str}",
                day=day,
                active_minutes=asha_minutes[idx],
                planned_sets=12,
                completed_sets=12 if asha_minutes[idx] >= 25 else 9,
                plan_id=abs_plan.id if abs_plan else None,
            )
            _seed_day_session(
                db,
                user=ravi,
                session_id=f"seed-ravi-{day_str}",
                day=day,
                active_minutes=ravi_minutes[idx],
                planned_sets=12,
                completed_sets=11 if ravi_minutes[idx] >= 24 else 7,
                plan_id=abs_plan.id if abs_plan else None,
            )
            recalculate_daily_points(db, asha, day_str)
            recalculate_daily_points(db, ravi, day_str)

        # 7. Friendly starter chat messages
        try:
            if mongo_repo.count_messages(asha.id, ravi.id) == 0:
                mongo_repo.add_message(
                    sender_id=ravi.id,
                    recipient_id=asha.id,
                    kind="text",
                    text="Hey Asha! Ready to fill our co-op juice jar this week?",
                )
                mongo_repo.add_message(
                    sender_id=asha.id,
                    recipient_id=ravi.id,
                    kind="sticker",
                    asset_id="high-five",
                    caption="Virtual high five!",
                )
        except Exception as exc:
            logger.warning("Skipping MongoDB starter chat seed (%s)", type(exc).__name__)
    finally:
        if own_session:
            db.close()


def _ensure_user(
    db: Session,
    username: str,
    name: str,
    age: int,
    weight_kg: float,
    height_cm: float,
    goal: str,
    experience: str,
    injuries: str,
    rest_days: list[int],
    daily_target_minutes: int,
) -> User:
    user = db.query(User).filter(User.username == username).first()
    if user is None:
        user = User(
            username=username,
            password_hash=hash_password("demo1234"),
            name=name,
            age=age,
            weight_kg=weight_kg,
            height_cm=height_cm,
            goal=goal,
            experience=experience,
            injuries=injuries,
            rest_days=rest_days,
            daily_target_minutes=daily_target_minutes,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    return user


def _seed_day_session(
    db: Session,
    user: User,
    session_id: str,
    day,
    active_minutes: float,
    planned_sets: int,
    completed_sets: int,
    plan_id: int | None,
) -> None:
    if db.get(WorkoutSession, session_id) is not None:
        return
    start_ist = datetime(day.year, day.month, day.day, 7, 30, tzinfo=IST)
    end_ist = start_ist + timedelta(minutes=active_minutes)
    calories = round(4.0 * 3.5 * user.weight_kg / 200.0 * active_minutes, 1)
    ws = WorkoutSession(
        id=session_id,
        user_id=user.id,
        plan_id=plan_id,
        source="demo",
        started_at=start_ist.astimezone(timezone.utc),
        ended_at=end_ist.astimezone(timezone.utc),
        local_date=day.isoformat(),
        active_minutes=active_minutes,
        planned_sets=planned_sets,
        completed_sets=completed_sets,
        laps_count=3,
        calories=calories,
    )
    db.add(ws)
    db.flush()
    db.add(
        Reading(
            session_id=ws.id,
            user_id=user.id,
            recorded_at=end_ist.astimezone(timezone.utc),
            pulse_bpm=128.0,
            spo2_pct=98.0,
            stress_level="low",
            hrv_ms=52.0,
            source="demo",
            is_demo=True,
        )
    )
    db.commit()


if __name__ == "__main__":
    seed_all()
    print("Seed completed: exercises, plans, stickers, memes, asha & ravi.")
