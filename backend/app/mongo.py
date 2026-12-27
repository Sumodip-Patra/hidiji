"""MongoDB repository for chat_messages, stickers, and meme_templates.

Includes an in-memory fallback strictly for automated tests when MongoDB is not running.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from pymongo import ASCENDING, MongoClient

from app.config import get_settings


class _MemoryStore:
    def __init__(self) -> None:
        self.chat_messages: list[dict[str, Any]] = []
        self.stickers: list[dict[str, Any]] = []
        self.meme_templates: list[dict[str, Any]] = []


class MongoRepo:
    def __init__(self) -> None:
        self._client: MongoClient | None = None
        self._memory: _MemoryStore | None = None
        if get_settings().use_memory_mongo:
            self._memory = _MemoryStore()

    def use_memory(self) -> None:
        self._memory = _MemoryStore()
        self._client = None

    def _db(self):
        if self._client is None:
            s = get_settings()
            self._client = MongoClient(s.mongo_url, serverSelectionTimeoutMS=2500)
        return self._client[get_settings().mongo_db]

    def ensure_indexes(self) -> None:
        if self._memory is not None:
            return
        db = self._db()
        db.chat_messages.create_index([("pair_key", ASCENDING), ("created_at", ASCENDING)])
        db.stickers.create_index("id", unique=True)
        db.meme_templates.create_index("id", unique=True)

    @staticmethod
    def pair_key(user_a: int, user_b: int) -> str:
        lo, hi = sorted([int(user_a), int(user_b)])
        return f"{lo}:{hi}"

    def seed_assets(self, stickers: list[dict[str, Any]], meme_templates: list[dict[str, Any]]) -> None:
        if self._memory is not None:
            existing_s = {s["id"] for s in self._memory.stickers}
            for s in stickers:
                if s["id"] not in existing_s:
                    self._memory.stickers.append(dict(s))
            existing_m = {m["id"] for m in self._memory.meme_templates}
            for m in meme_templates:
                if m["id"] not in existing_m:
                    self._memory.meme_templates.append(dict(m))
            return

        db = self._db()
        for s in stickers:
            db.stickers.update_one({"id": s["id"]}, {"$set": s}, upsert=True)
        for m in meme_templates:
            db.meme_templates.update_one({"id": m["id"]}, {"$set": m}, upsert=True)

    def list_stickers(self) -> list[dict[str, Any]]:
        if self._memory is not None:
            return list(self._memory.stickers)
        return list(self._db().stickers.find({}, {"_id": 0}).sort("id", ASCENDING))

    def list_meme_templates(self) -> list[dict[str, Any]]:
        if self._memory is not None:
            return list(self._memory.meme_templates)
        return list(self._db().meme_templates.find({}, {"_id": 0}).sort("id", ASCENDING))

    def add_message(
        self,
        sender_id: int,
        recipient_id: int,
        kind: str,
        text: str = "",
        asset_id: str | None = None,
        caption: str = "",
        top_text: str = "",
        bottom_text: str = "",
    ) -> dict[str, Any]:
        doc = {
            "id": str(uuid4()),
            "pair_key": self.pair_key(sender_id, recipient_id),
            "sender_id": int(sender_id),
            "recipient_id": int(recipient_id),
            "kind": kind,
            "text": text,
            "asset_id": asset_id,
            "caption": caption,
            "top_text": top_text,
            "bottom_text": bottom_text,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        if self._memory is not None:
            self._memory.chat_messages.append(doc)
            return dict(doc)
        self._db().chat_messages.insert_one(dict(doc))
        return doc

    def list_messages(self, user_a: int, user_b: int, limit: int = 100) -> list[dict[str, Any]]:
        pk = self.pair_key(user_a, user_b)
        if self._memory is not None:
            rows = [m for m in self._memory.chat_messages if m["pair_key"] == pk]
            return rows[-limit:]
        rows = list(
            self._db()
            .chat_messages.find({"pair_key": pk}, {"_id": 0})
            .sort("created_at", ASCENDING)
            .limit(limit)
        )
        return rows

    def count_messages(self, user_a: int, user_b: int) -> int:
        pk = self.pair_key(user_a, user_b)
        if self._memory is not None:
            return sum(1 for m in self._memory.chat_messages if m["pair_key"] == pk)
        return int(self._db().chat_messages.count_documents({"pair_key": pk}))


mongo_repo = MongoRepo()
