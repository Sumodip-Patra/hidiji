"""Configuration loaded strictly from environment variables."""
from __future__ import annotations

import logging
import os
import secrets
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

logger = logging.getLogger("hidiji.config")

# Load .env from repo root or backend folder without overriding explicit env vars
_root_env = Path(__file__).resolve().parents[2] / ".env"
_local_env = Path(__file__).resolve().parents[1] / ".env"
if _root_env.exists():
    load_dotenv(_root_env, override=False)
if _local_env.exists():
    load_dotenv(_local_env, override=False)


class Settings:
    database_url: str = os.getenv(
        "DATABASE_URL", "postgresql+psycopg://hidiji:hidiji@localhost:5432/hidiji"
    )
    mongo_url: str = os.getenv("MONGO_URL", "mongodb://localhost:27017")
    mongo_db: str = os.getenv("MONGO_DB", "hidiji")
    sarvam_api_key: str = os.getenv("SARVAM_API_KEY", "").strip()
    sarvam_base_url: str = os.getenv(
        "SARVAM_BASE_URL", "https://api.sarvam.ai/v1/chat/completions"
    )
    sarvam_model: str = os.getenv("SARVAM_MODEL", "sarvam-105b")
    token_secret: str = os.getenv("TOKEN_SECRET", "").strip()
    if not token_secret:
        token_secret = secrets.token_urlsafe(32)
        logger.warning(
            "TOKEN_SECRET is not set; generated an ephemeral secret for this process."
        )
    token_ttl_hours: int = int(os.getenv("TOKEN_TTL_HOURS", "168"))
    timezone: str = "Asia/Kolkata"
    cors_origins: list[str] = [
        o.strip()
        for o in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,capacitor://localhost,http://localhost,https://localhost",
        ).split(",")
        if o.strip()
    ]
    use_memory_mongo: bool = os.getenv("USE_MEMORY_MONGO", "false").lower() in (
        "1",
        "true",
        "yes",
    )
    seed_demo_users: bool = os.getenv("SEED_DEMO_USERS", "false").lower() in (
        "1",
        "true",
        "yes",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
