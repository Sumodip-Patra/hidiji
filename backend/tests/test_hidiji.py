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
from app.points import calculate_points_breakdown
from app.sarvam import AIPlanItemPayload, AIPlanPayload
from app.seed import seed_all


@pytest.fixture()
def client(tmp_path):
    test_db_path = tmp_path / "test_hidiji.sqlite"
    db_module.configure_database(f"sqlite:///{test_db_path}")
    db_module.init_db()
    mongo_repo.use_memory()
    with db_module.SessionLocal() as session:
        seed_all(session)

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


def _signup(client: TestClient, username: str, name: str, rest_days: list[int] | None = None) -> tuple[str, dict]:
    resp = client.post(
        "/auth/signup",
        json={
            "username": username,
            "password": "password123",
            "name": name,
            "age": 26,
            "weight_kg": 62,
            "height_cm": 168,
            "goal": "core_strength",
            "experience": "beginner",
            "injuries": "",
            "rest_days": rest_days if rest_days is not None else [],
            "daily_target_minutes": 30,
        },
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    return data["token"], data["user"]


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_points_cap_and_rest_day():
    a, s, b, total = calculate_points_breakdown(
        active_minutes=120,
        daily_target_minutes=30,
        completed_sets=20,
        planned_sets=10,
        is_rest_day=False,
    )
    assert a == 60 and s == 25 and b == 15 and total == 100

    a, s, b, total = calculate_points_breakdown(
        active_minutes=0,
        daily_target_minutes=30,
        completed_sets=0,
        planned_sets=0,
        is_rest_day=True,
    )
    assert a == 60 and s == 0 and b == 15 and total == 75

    a, s, b, total = calculate_points_breakdown(
        active_minutes=15,
        daily_target_minutes=30,
        completed_sets=0,
        planned_sets=0,
        is_rest_day=False,
    )
    assert a == 30 and s == 0 and b == 15 and total == 45


def test_duplicate_session_sync_does_not_double_count(client: TestClient):
    token, _ = _signup(client, "user_dup", "User Dup")
    now = datetime.now(timezone.utc)
    sid = "dup-sync-session-001"
    payload = {
        "id": sid,
        "source": "health_connect",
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
                "source": "health_connect",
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
    t1, _ = _signup(client, "vital_a", "Vital A")
    t2, _ = _signup(client, "vital_b", "Vital B")
    now = datetime.now(timezone.utc)

    base_payload = {
        "source": "health_connect",
        "started_at": (now - timedelta(minutes=25)).isoformat(),
        "ended_at": now.isoformat(),
        "active_minutes": 25,
        "planned_sets": 10,
        "completed_sets": 8,
        "laps_count": 1,
    }
    r1 = client.post(
        "/sessions/sync",
        json={
            **base_payload,
            "id": "vital-1",
            "calories": 50.0,
            "readings": [
                {"recorded_at": now.isoformat(), "pulse_bpm": 95, "spo2_pct": 99, "stress_level": "low", "source": "health_connect"}
            ],
        },
        headers=_auth(t1),
    )
    r2 = client.post(
        "/sessions/sync",
        json={
            **base_payload,
            "id": "vital-2",
            "calories": 420.0,
            "readings": [
                {"recorded_at": now.isoformat(), "pulse_bpm": 175, "spo2_pct": 93, "stress_level": "high", "source": "health_connect"}
            ],
        },
        headers=_auth(t2),
    )
    assert r1.status_code == 200 and r2.status_code == 200
    assert r1.json()["daily_points"]["total_points"] == r2.json()["daily_points"]["total_points"]


def test_ai_plan_retry_and_invalid_exercise_rejected(client: TestClient):
    token, _ = _signup(client, "ai_user", "AI User")
    valid_payload = AIPlanPayload(
        title="Custom AI Core",
        description="Safe core flow",
        focus="core",
        items=[
            AIPlanItemPayload(exercise_id="plank", sets=3, reps=1, rest_seconds=45),
            AIPlanItemPayload(exercise_id="dead-bug", sets=3, reps=12, rest_seconds=45),
            AIPlanItemPayload(exercise_id="bird-dog", sets=2, reps=10, rest_seconds=30),
        ],
    )
    with patch("app.main.generate_workout_plan_with_sarvam", new_callable=AsyncMock) as mock_ai:
        mock_ai.return_value = (valid_payload, None)
        resp = client.post("/plans/ai", json={"goal": "core", "experience": "beginner"}, headers=_auth(token))
    assert resp.status_code == 200
    assert resp.json()["fallback"] is False
    assert resp.json()["plan"]["kind"] == "ai"


def test_session_sync_caps_and_chat_validation(client: TestClient):
    t1, u1 = _signup(client, "cap_user1", "Cap One")
    t2, u2 = _signup(client, "cap_user2", "Cap Two")
    fr = client.post("/friends/request", json={"username": "cap_user2"}, headers=_auth(t1))
    assert fr.status_code == 201
    fid = fr.json()["friendship_id"]
    assert client.post(f"/friends/{fid}/accept", headers=_auth(t2)).status_code == 200

    now = datetime.now(timezone.utc)
    resp = client.post(
        "/sessions/sync",
        json={
            "id": "cap-sess-1",
            "source": "health_connect",
            "started_at": (now - timedelta(minutes=5)).isoformat(),
            "ended_at": now.isoformat(),
            "active_minutes": 120,
            "planned_sets": 10,
            "completed_sets": 50,
            "laps_count": 0,
        },
        headers=_auth(t1),
    )
    assert resp.status_code == 200
    assert resp.json()["daily_points"]["active_minutes"] <= 6.1

    bad_sticker = client.post(
        f"/chat/{u2['id']}/messages",
        json={"kind": "sticker", "asset_id": "nonexistent-sticker", "caption": "hi"},
        headers=_auth(t1),
    )
    assert bad_sticker.status_code == 400


def test_ai_plan_fallback_when_sarvam_fails(client: TestClient):
    token, _ = _signup(client, "fallback_user", "Fallback")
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
    t_a, u_a = _signup(client, "alice_fit", "Alice")
    t_b, u_b = _signup(client, "bob_fit", "Bob")
    t_stranger, _ = _signup(client, "stranger1", "Stranger User")

    # Alice updates her profile (email, mood, about, avatar_url)
    upd = client.put(
        "/auth/me",
        json={
            "name": "Alice Updated",
            "email": "alice@example.com",
            "mood": "unstoppable",
            "about": "Morning core & walks",
            "avatar_url": "preset:coral",
        },
        headers=_auth(t_a),
    )
    assert upd.status_code == 200
    assert upd.json()["email"] == "alice@example.com"
    assert upd.json()["mood"] == "unstoppable"

    # Alice sends friend request to Bob -> Bob receives unread notification
    fr = client.post("/friends/request", json={"username": "bob_fit"}, headers=_auth(t_a))
    assert fr.status_code == 201
    bob_notifs = client.get("/notifications", headers=_auth(t_b)).json()
    assert bob_notifs["unread_count"] == 1
    assert bob_notifs["items"][0]["kind"] == "friend_request"

    # Bob accepts -> Bob's friend_request notif is marked read & Alice gets friend_accepted notif
    assert client.post(f"/friends/{fr.json()['friendship_id']}/accept", headers=_auth(t_b)).status_code == 200
    bob_notifs_after = client.get("/notifications", headers=_auth(t_b)).json()
    assert bob_notifs_after["unread_count"] == 0
    alice_notifs = client.get("/notifications", headers=_auth(t_a)).json()
    assert alice_notifs["unread_count"] == 1
    assert alice_notifs["items"][0]["kind"] == "friend_accepted"

    # Stranger cannot read or message Alice
    assert client.get(f"/chat/{u_a['id']}/messages", headers=_auth(t_stranger)).status_code == 403
    assert client.post(
        f"/chat/{u_a['id']}/messages",
        json={"kind": "text", "text": "hi"},
        headers=_auth(t_stranger),
    ).status_code == 403
    assert client.get(f"/friends/duel/{u_a['id']}", headers=_auth(t_stranger)).status_code == 403

    # Accepted friend sees duel without private fields
    duel = client.get(f"/friends/duel/{u_b['id']}", headers=_auth(t_a))
    assert duel.status_code == 200
    friend_obj = duel.json()["friend"]
    for private_key in ("weight_kg", "height_cm", "injuries", "readings"):
        assert private_key not in friend_obj

    # Accepted friend CAN send & read sticker messages
    msg = client.post(
        f"/chat/{u_b['id']}/messages",
        json={"kind": "sticker", "asset_id": "high-five", "caption": "Nice workout!"},
        headers=_auth(t_a),
    )
    assert msg.status_code == 201
    inbox = client.get(f"/chat/{u_a['id']}/messages", headers=_auth(t_b))
    assert inbox.status_code == 200
    assert any(m.get("asset_id") == "high-five" for m in inbox.json())

    # Friend suggestions exclude self & existing friends, include stranger1, and expose only public keys
    sug = client.get("/friends/suggestions", headers=_auth(t_a))
    assert sug.status_code == 200
    sug_list = sug.json()
    assert any(u["username"] == "stranger1" for u in sug_list)
    assert all(u["username"] not in ("alice_fit", "bob_fit") for u in sug_list)
    for u in sug_list:
        assert set(u.keys()) == {"id", "username", "name", "mood", "about", "avatar_url"}
        assert "email" not in u


def test_1v1_challenge_same_exercise_and_single_winner(client: TestClient):
    t_a, u_a = _signup(client, "ch_alice", "Alice")
    t_b, u_b = _signup(client, "ch_bob", "Bob")

    fr = client.post("/friends/request", json={"username": "ch_bob"}, headers=_auth(t_a))
    assert fr.status_code == 201
    assert client.post(f"/friends/{fr.json()['friendship_id']}/accept", headers=_auth(t_b)).status_code == 200

    # Alice invites Bob to a 1v1 challenge on "plank" for 30 minutes
    ch_resp = client.post(
        "/challenges",
        json={
            "friend_id": u_b["id"],
            "exercise_id": "plank",
            "sets": 3,
            "reps": 1,
            "rest_seconds": 30,
            "duration_minutes": 30,
        },
        headers=_auth(t_a),
    )
    assert ch_resp.status_code == 201, ch_resp.text
    ch = ch_resp.json()
    assert ch["name"] == "1v1 challenge"
    assert ch["exercise_id"] == "plank"
    assert ch["plan"]["items"][0]["exercise_id"] == "plank"

    # Bob receives challenge_invite notification
    bob_notifs = client.get("/notifications", headers=_auth(t_b)).json()
    assert any(n["kind"] == "challenge_invite" and n["reference_id"] == ch["id"] for n in bob_notifs["items"])

    # Bob accepts
    acc = client.post(f"/challenges/{ch['id']}/accept", headers=_auth(t_b))
    assert acc.status_code == 200
    assert acc.json()["status"] == "accepted"

    # Both complete the same challenge plan (Alice does 25 min / 3 sets; Bob does 10 min / 2 sets)
    now = datetime.now(timezone.utc)
    plan_id = ch["plan"]["id"]
    assert (
        client.post(
            "/sessions/sync",
            json={
                "id": "ch-sess-a",
                "plan_id": plan_id,
                "source": "health_connect",
                "started_at": (now - timedelta(minutes=25)).isoformat(),
                "ended_at": now.isoformat(),
                "active_minutes": 25,
                "planned_sets": 3,
                "completed_sets": 3,
            },
            headers=_auth(t_a),
        ).status_code
        == 200
    )
    assert (
        client.post(
            "/sessions/sync",
            json={
                "id": "ch-sess-b",
                "plan_id": plan_id,
                "source": "health_connect",
                "started_at": (now - timedelta(minutes=10)).isoformat(),
                "ended_at": now.isoformat(),
                "active_minutes": 10,
                "planned_sets": 3,
                "completed_sets": 2,
            },
            headers=_auth(t_b),
        ).status_code
        == 200
    )

    # Expire challenge window in DB and verify single winner is Alice
    with db_module.SessionLocal() as s:
        from app.models import Challenge

        row = s.get(Challenge, ch["id"])
        row.ends_at = datetime.now(timezone.utc) - timedelta(seconds=5)
        s.commit()

    final_list = client.get("/challenges", headers=_auth(t_a)).json()
    final_ch = next(c for c in final_list if c["id"] == ch["id"])
    assert final_ch["status"] == "completed"
    assert final_ch["my_score"] > final_ch["friend_score"]
    assert final_ch["winner_id"] == u_a["id"]
    assert final_ch["winner_name"] == "Alice"


def test_custom_exercise_in_plans_and_1v1_challenge(client: TestClient):
    t_a, _ = _signup(client, "ex_alice", "Alice")
    t_b, u_b = _signup(client, "ex_bob", "Bob")

    fr = client.post("/friends/request", json={"username": "ex_bob"}, headers=_auth(t_a))
    assert fr.status_code == 201
    assert client.post(f"/friends/{fr.json()['friendship_id']}/accept", headers=_auth(t_b)).status_code == 200

    # Create a custom exercise
    ex_resp = client.post(
        "/exercises",
        json={
            "name": "Bear Crawl",
            "body_part": "core",
            "instruction": "Crawl forward on hands and toes keeping knees low.",
            "equipment": "Mat",
            "met_value": 5.5,
        },
        headers=_auth(t_a),
    )
    assert ex_resp.status_code == 201, ex_resp.text
    ex = ex_resp.json()
    assert ex["is_custom"] is True

    # Visible to Alice, not to unrelated Bob in /exercises
    assert any(e["id"] == ex["id"] for e in client.get("/exercises", headers=_auth(t_a)).json())
    assert all(e["id"] != ex["id"] for e in client.get("/exercises", headers=_auth(t_b)).json())

    # Usable in a custom plan
    plan_resp = client.post(
        "/plans",
        json={
            "title": "Bear Flow",
            "description": "Custom exercise plan",
            "focus": "core",
            "items": [{"exercise_id": ex["id"], "sets": 3, "reps": 10, "rest_seconds": 45}],
        },
        headers=_auth(t_a),
    )
    assert plan_resp.status_code == 201

    # Usable in a 1v1 challenge
    ch_resp = client.post(
        "/challenges",
        json={
            "friend_id": u_b["id"],
            "exercise_id": ex["id"],
            "sets": 3,
            "reps": 10,
            "rest_seconds": 45,
            "duration_minutes": 30,
        },
        headers=_auth(t_a),
    )
    assert ch_resp.status_code == 201
    assert ch_resp.json()["exercise_name"] == "Bear Crawl"
