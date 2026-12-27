"""Server-side points engine using Asia/Kolkata day boundaries.

Rules (daily max 100):
- Active minutes score: 60 * min(active_minutes / daily_target, 1); chosen rest day gets 60.
- Sets score: 25 * min(completed_sets / planned_sets, 1); 0 without a session.
- Bonus score: 15 if chosen rest day OR active_minutes >= daily_target / 2.
- Pulse, SpO2, stress and calories never affect points.
- Duel: weekly total, Monday to Sunday (Asia/Kolkata).
- Co-op: both totals added toward 800.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session

from app.models import DailyPoints, User, WorkoutSession

IST = ZoneInfo("Asia/Kolkata")
COOP_TARGET = 800


def to_ist_date(dt: datetime) -> str:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(IST).date().isoformat()


def today_ist() -> date:
    return datetime.now(IST).date()


def current_week_bounds(ref_date: date | None = None) -> tuple[date, date]:
    d = ref_date or today_ist()
    monday = d - timedelta(days=d.weekday())
    sunday = monday + timedelta(days=6)
    return monday, sunday


def calculate_points_breakdown(
    active_minutes: float,
    daily_target_minutes: int,
    completed_sets: int,
    planned_sets: int,
    is_rest_day: bool,
) -> tuple[int, int, int, int]:
    target = max(int(daily_target_minutes or 30), 1)
    safe_active = max(float(active_minutes or 0.0), 0.0)
    safe_completed = max(int(completed_sets or 0), 0)
    safe_planned = max(int(planned_sets or 0), 0)

    if is_rest_day:
        active_score = 60
    else:
        active_score = round(60 * min(safe_active / target, 1.0))

    if safe_planned > 0:
        sets_score = round(25 * min(safe_completed / safe_planned, 1.0))
    else:
        sets_score = 0

    bonus_score = 15 if (is_rest_day or safe_active >= target / 2.0) else 0
    total = min(100, active_score + sets_score + bonus_score)
    return active_score, sets_score, bonus_score, total


def recalculate_daily_points(db: Session, user: User, local_date_str: str) -> DailyPoints:
    """Recompute daily points strictly from persisted sessions (idempotent!)."""
    d = date.fromisoformat(local_date_str)
    is_rest_day = d.weekday() in (user.rest_days or [])

    sessions = (
        db.query(WorkoutSession)
        .filter(WorkoutSession.user_id == user.id, WorkoutSession.local_date == local_date_str)
        .all()
    )

    active_minutes = sum(float(s.active_minutes or 0.0) for s in sessions)
    completed_sets = sum(int(s.completed_sets or 0) for s in sessions)
    planned_sets = sum(int(s.planned_sets or 0) for s in sessions)
    has_demo_points = any(s.source == "demo" for s in sessions)

    active_score, sets_score, bonus_score, total = calculate_points_breakdown(
        active_minutes=active_minutes,
        daily_target_minutes=user.daily_target_minutes,
        completed_sets=completed_sets,
        planned_sets=planned_sets,
        is_rest_day=is_rest_day,
    )

    dp = (
        db.query(DailyPoints)
        .filter(DailyPoints.user_id == user.id, DailyPoints.local_date == local_date_str)
        .first()
    )
    if dp is None:
        dp = DailyPoints(user_id=user.id, local_date=local_date_str)
        db.add(dp)

    dp.active_minutes = round(active_minutes, 2)
    dp.completed_sets = completed_sets
    dp.planned_sets = planned_sets
    dp.is_rest_day = is_rest_day
    dp.has_demo_points = has_demo_points
    dp.active_score = active_score
    dp.sets_score = sets_score
    dp.bonus_score = bonus_score
    dp.total_points = total
    db.commit()
    db.refresh(dp)
    return dp


def compute_streak(db: Session, user: User, ref_date: date | None = None) -> int:
    """Count consecutive days up to today where points >= 60 or rest day."""
    today = ref_date or today_ist()
    rows = (
        db.query(DailyPoints)
        .filter(DailyPoints.user_id == user.id)
        .order_by(DailyPoints.local_date.desc())
        .limit(60)
        .all()
    )
    by_date = {r.local_date: r for r in rows}
    created_ist = None
    if user.created_at is not None:
        c = user.created_at
        if c.tzinfo is None:
            c = c.replace(tzinfo=timezone.utc)
        created_ist = c.astimezone(IST).date()

    streak = 0
    for offset in range(60):
        d = today - timedelta(days=offset)
        ds = d.isoformat()
        dp = by_date.get(ds)
        is_rest = d.weekday() in (user.rest_days or [])
        if dp and (dp.total_points >= 60 or dp.is_rest_day):
            streak += 1
        elif is_rest and (offset == 0 or (created_ist is not None and d >= created_ist)):
            streak += 1
        elif offset == 0:
            # Today not finished yet does not break yesterday's streak
            continue
        else:
            break
    return streak


def weekly_points_total(db: Session, user_id: int, ref_date: date | None = None) -> tuple[int, bool]:
    monday, sunday = current_week_bounds(ref_date)
    rows = (
        db.query(DailyPoints)
        .filter(
            DailyPoints.user_id == user_id,
            DailyPoints.local_date >= monday.isoformat(),
            DailyPoints.local_date <= sunday.isoformat(),
        )
        .all()
    )
    total = sum(int(r.total_points) for r in rows)
    has_demo = any(r.has_demo_points for r in rows)
    return total, has_demo


def compute_hidi_mood(total_points: int, is_rest_day: bool) -> str:
    if is_rest_day and total_points >= 60:
        return "resting"
    if total_points >= 80:
        return "cheering"
    if total_points >= 30:
        return "ready"
    return "sleepy"
