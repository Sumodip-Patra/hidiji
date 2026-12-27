# Issues: Review Against Master Prompt (`hidiji-antigravity-master-prompt.md`)

All blockers, majors, and minors have been resolved or documented below.

---

## Blocker

- **B1.** Missing root `.gitignore` exposing `.env` (`SARVAM_API_KEY`) — **FIXED**
- **B2.** `capacitor.config.ts` cleartext HTTP opt-in via `CAPACITOR_ENV === 'debug'` — **FIXED**
- **B3.** Debug APK (`app-debug.apk`, 6.65 MB) & Live Browser QA (`360×800`, LCP `256 ms`, CLS `0.00`, live `sarvam-105b` AI plan + coaching line, Session + Demo badge + confetti) — **VERIFIED**

---

## Major

- **M1.** `SessionScreen` health-sampling interval stabilized with `sampleCtxRef` — **FIXED**
- **M2.** `ChatScreen` WebSocket `onmessage` filters by `activeFriend` — **FIXED**
- **M3.** WebSocket/REST chat input & `asset_id` validation via `_validate_chat_payload()` — **FIXED**
- **M4.** Dynamic `TOKEN_SECRET` fallback with warning when unset — **FIXED**
- **M5.** `docker-compose.yml` binds `postgres` (`127.0.0.1:5433:5432`) and `mongo` (`127.0.0.1:27017:27017`) to loopback — **FIXED**
- **M6.** Server-side session sync caps `active_minutes` and `completed_sets` — **FIXED**
- **M7.** Health Connect workout laps fall back to in-app Lap button (`@capgo/capacitor-health` v8.14.1 limitation) — **DOCUMENTED** in [DECISIONS.md](file:///c:/Users/acer/Documents/sarvam_hackathon/DECISIONS.md)
- **M8.** Expanded backend tests for vital independence, AI retry/validation, and chat validation — **FIXED**
- **M9.** `app/package.json` dependency versions pinned — **FIXED**
- **M10.** `handleAiCaption` surfaces errors via `setError()` — **FIXED**

---

## Minor

- **m1.** Past chosen rest days preserve streaks after `user.created_at` in [backend/app/points.py](file:///c:/Users/acer/Documents/sarvam_hackathon/backend/app/points.py) — **FIXED**
- **m2.** `HealthConnectSource.prepare()` checks `Health.requestAuthorization` return value in [app/src/health/HealthSource.ts](file:///c:/Users/acer/Documents/sarvam_hackathon/app/src/health/HealthSource.ts) — **FIXED**
- **m3.** Meme SVG captions wrap cleanly across 2 `<tspan>` lines in [app/src/components/StickersAndMemes.tsx](file:///c:/Users/acer/Documents/sarvam_hackathon/app/src/components/StickersAndMemes.tsx) — **FIXED**
- **m4.** Settings panel in [app/src/screens/HomeScreen.tsx](file:///c:/Users/acer/Documents/sarvam_hackathon/app/src/screens/HomeScreen.tsx) now edits `daily_target_minutes`, `rest_days`, and `injuries` via `PUT /auth/me` — **FIXED**
- **m5.** `AuthScreen` weight (`26–299`) and height (`101–259`) bounds aligned with backend schema — **FIXED**
- **m6.** Added inline SVG favicon in [app/index.html](file:///c:/Users/acer/Documents/sarvam_hackathon/app/index.html) to eliminate `/favicon.ico` 404 — **FIXED**
- **m7.** Deferred `ws.close()` on `CONNECTING` state in [app/src/screens/ChatScreen.tsx](file:///c:/Users/acer/Documents/sarvam_hackathon/app/src/screens/ChatScreen.tsx) to avoid close-before-open warning — **FIXED**
- **m8.** Added `autoComplete="new-password"`, `id`, and `name` attributes on signup and add-friend inputs — **FIXED**
- **m9.** [backend/app/seed.py](file:///c:/Users/acer/Documents/sarvam_hackathon/backend/app/seed.py) logs MongoDB seed warnings instead of swallowing exceptions silently — **FIXED**
- **m10.** Added `/health` `healthcheck` to `backend` service in [docker-compose.yml](file:///c:/Users/acer/Documents/sarvam_hackathon/docker-compose.yml) — **FIXED**
- **m11.** `README.md` cleaned and synced for public GitHub publishing — **FIXED**
