"""Tests for points (rest day, cap, duplicate sync), AI plan fallback, and friend-only access."""
from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch

os.environ["USE_MEMORY_MONGO"] = "true"
os.environ["SARVAM_API_KEY"] = ""
os.environ["DATABASE_URL"] = "sqlite:///:memory:"

import pytest
from fastapi.testclient import TestClient

from app import db as db_module
from app.main import app
from app.mongo import mongo_repo
from app.points import calculate_points_breakdown, today_ist
from app.seed import seed_all


@pytest.fixture()
def client(tmp_path):
    test_db_path = tmp_path / "test_hidiji.sqlite"
    db_module.configure_database(f"sqlite:///{test_db_path}")
    db_module.init_db()
    mongo_repo.use_memory()
    with db_module.SessionLocal() as session:
        seed_all(session, seed_demo_users=True)

    # Override dependency to use our freshly configured SessionLocal
    def _override_get_db():
        s = db_module.SessionLocal()
        try:
            yield s
        finally:
            s.close()

    app.dependency_overrides[db_module.get_db] = _override_get_db
    with TestClient(app) as tc:
        yield tc
    app.dependency_overrides.clear()


def _login(client: TestClient, username: str, password: str = "demo1234") -> str:
    resp = client.post("/auth/login", json={"username": username, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()["token"]


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_points_cap_and_rest_day():
    # Normal day over target is capped at 100
    a, s, b, total = calculate_points_breakdown(
        active_minutes=120,
        daily_target_minutes=30,
        completed_sets=20,
        planned_sets=10,
        is_rest_day=False,
    )
    assert a == 60 and s == 25 and b == 15 and total == 100

    # Rest day with no session still earns 60 + 0 + 15 = 75
    a, s, b, total = calculate_points_breakdown(
        active_minutes=0,
        daily_target_minutes=30,
        completed_sets=0,
        planned_sets=0,
        is_rest_day=True,
    )
    assert a == 60 and s == 0 and b == 15 and total == 75

    # Half target reaches bonus (15) but not full active score (60)
    a, s, b, total = calculate_points_breakdown(
        active_minutes=15,
        daily_target_minutes=30,
        completed_sets=0,
        planned_sets=0,
        is_rest_day=False,
    )
    assert a == 30 and s == 0 and b == 15 and total == 45


def test_duplicate_session_sync_does_not_double_count(client: TestClient):
    token = _login(client, "asha")
    now = datetime.now(timezone.utc)
    sid = "dup-sync-session-001"
    payload = {
        "id": sid,
        "source": "demo",
        "started_at": (now - timedelta(minutes=20)).isoformat(),
        "ended_at": now.isoformat(),
        "active_minutes": 20,
        "planned_sets": 10,
        "completed_sets": 10,
        "laps_count": 2,
        "calories": 95.0,
        "readings": [
            {
                "recorded_at": now.isoformat(),
                "pulse_bpm": 135,
                "spo2_pct": 97,
                "stress_level": "medium",
                "source": "demo",
            }
        ],
    }

    r1 = client.post("/sessions/sync", json=payload, headers=_auth(token))
    assert r1.status_code == 200
    assert r1.json()["duplicate"] is False
    pts1 = r1.json()["daily_points"]["total_points"]
    mins1 = r1.json()["daily_points"]["active_minutes"]

    r2 = client.post("/sessions/sync", json=payload, headers=_auth(token))
    assert r2.status_code == 200
    assert r2.json()["duplicate"] is True
    assert r2.json()["daily_points"]["total_points"] == pts1
    assert r2.json()["daily_points"]["active_minutes"] == mins1


def test_pulse_spo2_stress_do_not_affect_points(client: TestClient):
    token = _login(client, "asha")
    now = datetime.now(timezone.utc)
    # Create a fresh user with no seeded points so we compare isolated days
    su = client.post(
        "/auth/signup",
        json={
            "username": "vitals_u1",
            "password": "password123",
            "name": "Vitals One",
            "age": 26,
            "weight_kg": 65,
            "height_cm": 170,
            "goal": "core",
            "experience": "beginner",
            "injuries": "",
            "rest_days": [],
            "daily_target_minutes": 30,
        },
    )
    assert su.status_code == 201
    t1 = su.json()["token"]
    su2 = client.post(
        "/auth/signup",
        json={
            "username": "vitals_u2",
            "password": "password123",
            "name": "Vitals Two",
            "age": 26,
            "weight_kg": 65,
            "height_cm": 170,
            "goal": "core",
            "experience": "beginner",
            "injuries": "",
            "rest_days": [],
            "daily_target_minutes": 30,
        },
    )
    assert su2.status_code == 201
    t2 = su2.json()["token"]
    assert token

    base = {
        "source": "demo",
        "started_at": (now - timedelta(minutes=25)).isoformat(),
        "ended_at": now.isoformat(),
        "active_minutes": 25,
        "planned_sets": 10,
        "completed_sets": 8,
        "laps_count": 2,
    }
    r1 = client.post(
        "/sessions/sync",
        json={
            **base,
            "id": "vitals-session-low",
            "calories": 40.0,
            "readings": [
                {
                    "recorded_at": now.isoformat(),
                    "pulse_bpm": 88,
                    "spo2_pct": 99,
                    "stress_level": "low",
                    "source": "demo",
                }
            ],
        },
        headers=_auth(t1),
    )
    r2 = client.post(
        "/sessions/sync",
        json={
            **base,
            "id": "vitals-session-high",
            "calories": 650.0,
            "readings": [
                {
                    "recorded_at": now.isoformat(),
                    "pulse_bpm": 182,
                    "spo2_pct": 91,
                    "stress_level": "high",
                    "source": "demo",
                }
            ],
        },
        headers=_auth(t2),
    )
    assert r1.status_code == 200 and r2.status_code == 200
    assert r1.json()["daily_points"]["total_points"] == r2.json()["daily_points"]["total_points"]


def test_ai_plan_retry_and_invalid_exercise_rejected(client: TestClient):
    token = _login(client, "asha")
    bad_payload = {
        "choices": [
            {
                "message": {
                    "content": (
                        '{"title":"Bad Plan","description":"desc","focus":"core",'
                        '"items":[{"exercise_id":"not-seeded","sets":3,"reps":10,"rest_seconds":45},'
                        '{"exercise_id":"plank","sets":3,"reps":10,"rest_seconds":45},'
                        '{"exercise_id":"crunch","sets":3,"reps":10,"rest_seconds":45}]}'
                    )
                }
            }
        ]
    }
    with patch("app.sarvam._call_sarvam", new_callable=AsyncMock) as mock_call:
        mock_call.return_value = bad_payload
        resp = client.post(
            "/plans/ai",
            json={"goal": "core", "experience": "beginner"},
            headers=_auth(token),
        )
    assert resp.status_code == 200, resp.text
    assert mock_call.call_count == 2
    assert resp.json()["fallback"] is True
    assert resp.json()["plan"]["kind"] == "ready_made"


def test_session_sync_caps_and_chat_validation(client: TestClient):
    asha_token = _login(client, "asha")
    ravi_token = _login(client, "ravi")
    ravi_id = client.get("/auth/me", headers=_auth(ravi_token)).json()["id"]

    # Reject unknown sticker asset_id on REST
    bad_sticker = client.post(
        f"/chat/{ravi_id}/messages",
        json={"kind": "sticker", "asset_id": "does-not-exist"},
        headers=_auth(asha_token),
    )
    assert bad_sticker.status_code == 400

    # WebSocket ignores malformed JSON and rejects unknown sticker
    with client.websocket_connect(f"/ws/chat?token={asha_token}") as ws:
        ws.send_text("{bad json")
        err1 = ws.receive_json()
        assert err1["type"] == "error"
        ws.send_json({"type": "send", "recipient_id": ravi_id, "kind": "sticker", "asset_id": "fake"})
        err2 = ws.receive_json()
        assert err2["type"] == "error"

    # Session active_minutes capped to elapsed time + 1m tolerance, completed_sets clamped to planned_sets
    now = datetime.now(timezone.utc)
    resp = client.post(
        "/sessions/sync",
        json={
            "id": "cap-check-001",
            "source": "demo",
            "started_at": (now - timedelta(minutes=2)).isoformat(),
            "ended_at": now.isoformat(),
            "active_minutes": 120,
            "planned_sets": 4,
            "completed_sets": 40,
            "laps_count": 1,
        },
        headers=_auth(asha_token),
    )
    assert resp.status_code == 200
    sessions = client.get("/sessions", headers=_auth(asha_token)).json()
    synced = next(s for s in sessions if s["id"] == "cap-check-001")
    assert synced["active_minutes"] <= 3.01
    assert synced["completed_sets"] == 4


def test_ai_plan_fallback_when_sarvam_fails(client: TestClient):
    token = _login(client, "asha")
    with patch("app.main.generate_workout_plan_with_sarvam", new_callable=AsyncMock) as mock_ai:
        mock_ai.return_value = (None, "TimeoutException")
        resp = client.post(
            "/plans/ai",
            json={"goal": "biceps strength", "experience": "beginner"},
            headers=_auth(token),
        )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["fallback"] is True
    assert data["plan"]["kind"] == "ready_made"
    assert data["plan"]["focus"] == "biceps"
    assert "not medical advice" in data["disclaimer"].lower()


def test_friend_only_access_and_privacy(client: TestClient):
    # Sign up a third user who is NOT friends with asha
    s = client.post(
        "/auth/signup",
        json={
            "username": "stranger1",
            "password": "password123",
            "name": "Stranger User",
            "age": 25,
            "weight_kg": 70,
            "height_cm": 175,
            "goal": "general_fitness",
            "experience": "beginner",
            "injuries": "secret knee pain",
            "rest_days": [6],
            "daily_target_minutes": 30,
        },
    )
    assert s.status_code == 201, s.text
    stranger_token = s.json()["token"]
    asha_token = _login(client, "asha")

    asha_me = client.get("/auth/me", headers=_auth(asha_token)).json()
    ravi_token = _login(client, "ravi")
    ravi_me = client.get("/auth/me", headers=_auth(ravi_token)).json()

    # Stranger cannot read or message Asha
    assert (
        client.get(f"/chat/{asha_me['id']}/messages", headers=_auth(stranger_token)).status_code
        == 403
    )
    assert (
        client.post(
            f"/chat/{asha_me['id']}/messages",
            json={"kind": "text", "text": "hi"},
            headers=_auth(stranger_token),
        ).status_code
        == 403
    )
    assert (
        client.get(f"/friends/duel/{asha_me['id']}", headers=_auth(stranger_token)).status_code
        == 403
    )

    # Accepted friend (Asha -> Ravi) CAN view duel, but NEVER sees weight, height, or injuries
    duel = client.get(f"/friends/duel/{ravi_me['id']}", headers=_auth(asha_token))
    assert duel.status_code == 200
    friend_obj = duel.json()["friend"]
    for private_key in ("weight_kg", "height_cm", "injuries", "readings"):
        assert private_key not in friend_obj

    # Accepted friend CAN send & read sticker messages
    msg = client.post(
        f"/chat/{ravi_me['id']}/messages",
        json={"kind": "sticker", "asset_id": "high-five", "caption": "Nice workout!"},
        headers=_auth(asha_token),
    )
    assert msg.status_code == 201
    inbox = client.get(f"/chat/{asha_me['id']}/messages", headers=_auth(ravi_token))
    assert inbox.status_code == 200
    assert any(m.get("asset_id") == "high-five" for m in inbox.json())

    # Friend suggestions exclude self & existing friends, include stranger1, and expose only public keys
    sug = client.get("/friends/suggestions", headers=_auth(asha_token))
    assert sug.status_code == 200
    sug_list = sug.json()
    assert any(u["username"] == "stranger1" for u in sug_list)
    assert all(u["username"] not in ("asha", "ravi") for u in sug_list)
    for u in sug_list:
        assert set(u.keys()) == {"id", "username", "name"}
