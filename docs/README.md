# Hidiji Documentation

See root [README.md](../README.md) for setup, APK install steps, the 3-minute demo script, and verification status.
See [DECISIONS.md](../DECISIONS.md) for architecture and library decisions.

## Key API Endpoints
- `POST /auth/signup`, `POST /auth/login`, `GET /auth/me`, `PUT /auth/me`
- `GET /home` — today's target ring, server-computed points, streak, Hidi mood
- `GET /exercises` — 24 seeded exercises with MET values and equipment
- `GET /plans`, `POST /plans`, `PUT /plans/{id}`, `DELETE /plans/{id}`, `POST /plans/ai`
- `POST /sessions/sync`, `GET /sessions`, `GET /points/history`
- `GET /friends`, `POST /friends/request`, `POST /friends/{id}/accept`, `GET /friends/duel/{friend_id}`, `GET /leaderboard`
- `GET /stickers`, `GET /meme-templates`, `POST /ai/coach`, `POST /ai/meme-caption`
- `GET /chat/{friend_id}/messages`, `POST /chat/{friend_id}/messages`, `WS /ws/chat?token=...`
