"""Idempotent seed script for exercises, ready-made plans, stickers, and meme templates."""
from __future__ import annotations

import logging

from sqlalchemy.orm import Session

from app import db as db_module
from app.models import Exercise, Plan, PlanItem
from app.mongo import mongo_repo
from app.seed_data import EXERCISES, MEME_TEMPLATES, READY_MADE_PLANS, STICKERS

logger = logging.getLogger("hidiji.seed")


def seed_all(db: Session | None = None) -> None:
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
            logger.warning("Skipping MongoDB asset seed (%s)", type(exc).__name__)
    finally:
        if own_session:
            db.close()


if __name__ == "__main__":
    seed_all()
    print("Seed completed: exercises, plans, stickers, and meme templates.")
