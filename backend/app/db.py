"""SQLAlchemy database setup for PostgreSQL (with SQLite support for tests)."""
from __future__ import annotations

from collections.abc import Generator

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings


class Base(DeclarativeBase):
    pass


def _make_engine(url: str):
    connect_args = {"check_same_thread": False} if url.startswith("sqlite") else {}
    return create_engine(url, pool_pre_ping=True, connect_args=connect_args)


_settings = get_settings()
engine = _make_engine(_settings.database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


def configure_database(url: str) -> None:
    """Rebind engine/sessionmaker (used by tests)."""
    global engine, SessionLocal
    engine = _make_engine(url)
    SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


def init_db() -> None:
    from app import models  # noqa: F401

    Base.metadata.create_all(bind=engine)
    _ensure_user_profile_columns()


def _ensure_user_profile_columns() -> None:
    """Idempotently add new columns to existing databases (e.g. Railway Postgres)."""
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    if "users" in tables:
        existing = {col["name"] for col in inspector.get_columns("users")}
        ddl = {
            "email": "VARCHAR(120) NOT NULL DEFAULT ''",
            "mood": "VARCHAR(40) NOT NULL DEFAULT 'energized'",
            "about": "TEXT NOT NULL DEFAULT ''",
            "avatar_url": "TEXT NOT NULL DEFAULT ''",
        }
        with engine.begin() as conn:
            for col_name, col_type in ddl.items():
                if col_name not in existing:
                    conn.execute(text(f"ALTER TABLE users ADD COLUMN {col_name} {col_type}"))

    if "exercises" in tables:
        ex_cols = {col["name"] for col in inspector.get_columns("exercises")}
        if "owner_id" not in ex_cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE exercises ADD COLUMN owner_id INTEGER NULL"))


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
