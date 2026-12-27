# Master build prompt: Hidiji

## Your task
Build the complete Hidiji app described below in **one continuous run**. Do not stop for phase approvals or ask me questions. Where something is unspecified, pick the simplest option and record it in `DECISIONS.md`. Work in whatever internal order you like, but finish everything under "Done means". Stop only if a step is impossible without me (for example a missing API key or a physical phone); in that case build around it, finish the rest and list it in `README.md`.

This is a hackathon demo with a 24-hour limit. Working end to end beats extra features.

## Product
A joyful Android fitness app, English only. Users follow ready-made, custom or AI-made workout plans, track sessions with a watch or demo mode, and duel or team up with a friend. A mascot called Hidi cheers them on.

## Hard rules
1. The only AI provider in the app is **Sarvam AI**, using Sarvam's own models. No OpenAI, Gemini, Anthropic or other AI APIs or SDKs. No third-party models hosted by Sarvam. No AI image generation.
2. The Sarvam key lives only in the backend, read from `SARVAM_API_KEY`. Never put it in app code, logs or git.
3. Every simulated reading shows a visible **Demo** badge. Never present simulated data as real.
4. Check current official docs before using any library or API, and pin versions. If the docs differ from this prompt, follow the docs and note it in `DECISIONS.md`.

## Stack
- App: React, TypeScript, Vite, HTML, CSS, wrapped with Capacitor 8 for Android (minSdk 26)
- Health data: `@capgo/capacitor-health` (Health Connect). Read its README for exact type names.
- Backend: Python, FastAPI, Pydantic, httpx, WebSocket
- PostgreSQL: users, friendships, exercises, plans, plan_items, sessions, readings, daily_points
- MongoDB: chat_messages, stickers, meme_templates
- `docker-compose.yml` runs both databases and the backend
- Repo layout: `/app`, `/backend`, `/docs`

## Screens (bottom tab bar: Home, Plans, Friends, Chat)
1. **Sign up:** username and password, then name, age (18+), weight, height, goal, experience, injuries, rest days (at most 3 a week) and daily active-minute target (default 30).
2. **Home:** today's target ring, points, streak, Hidi whose mood follows progress.
3. **Plans:** large cards for Abs, Core, Biceps; "Build my own"; "Ask Hidi (AI)".
4. **Session:** exercise, sets, reps, rest timer, pause, lap button, live readings, confetti and summary at the end.
5. **Friends:** add by username, accept, duel scores, co-op meter drawn as a filling juice jar, leaderboard of me and my friends.
6. **Chat:** one-to-one text, stickers, memes.

## Design
- Playful and bright: coral `#FF6B5E` actions, yellow `#FFC93C` rewards, teal `#12B5A5` health, cream `#FFF8EC` background, dark text `#2B2440`.
- Rounded cards, buttons at least 48 px, readable contrast, one rounded font bundled locally.
- Draw Hidi as an original SVG with four moods: sleepy, ready, cheering, resting.
- At least 8 original SVG stickers and 6 original meme templates (SVG with top and bottom text).
- Respect reduced-motion settings. Provide loading, empty and error states on every screen.
- Phone-first: test at 360 x 800, respect safe areas.

## Plans
- Seed at least 20 exercises with id, name, body part, instruction, MET value and equipment.
- Ready-made Abs, Core and Biceps plans, usable without AI.
- Custom: pick exercises, set sets, reps and rest, save, edit, delete.
- AI plan: input weight, height, age, goal, experience, injuries. Output may use only seeded exercise ids. Validate with Pydantic (sets 1-6, reps 1-30, rest 15-180 s). On any failure retry once, then return the closest ready-made plan and say so.
- Show: "General guidance, not medical advice. Stop if you feel pain or dizziness." Give no diet or calorie-restriction advice.

## Sarvam integration
- `POST https://api.sarvam.ai/v1/chat/completions`, header `api-subscription-key`, model `sarvam-105b`
- For plans: set `"reasoning_effort": null`, `"max_tokens": 2000`, `"temperature": 0.3`, and `response_format` with a JSON schema. Reasoning is on by default and can use up the token budget.
- Also use it for short coaching lines and meme captions (max 8 words), with a canned fallback for each.
- 20-second timeout. Rate-limit AI endpoints per user.
- Docs: https://docs.sarvam.ai/api-reference/chat/chat-completions-v1

## Health tracking
Define one `HealthSource` interface with two implementations, `HealthConnectSource` and `DemoSource`, switchable in Settings.

| Reading | Health Connect | Demo |
|---|---|---|
| Pulse | heart rate samples | smooth curve: warm-up, work, rest |
| SpO2 | oxygen saturation | 95-99% |
| Stress | estimate from HRV against the user's own baseline: low, medium, high | changes slowly |
| Calories | watch value, else calculated | calculated |
| Laps | from workout data if available | lap button |

- Calculated calories: `MET * 3.5 * weight_kg / 200 * active_minutes`.
- Missing data shows "--", never zero or an invented value.
- Handle: Health Connect not installed, permission denied, no samples, delayed sync (show the reading's age).
- If a real SpO2 is under 92% or pulse is over 90% of (220 - age), suggest pausing to rest. Do not diagnose.

## Points (calculated on the server only)
Daily, maximum 100, day boundaries in Asia/Kolkata:
- `60 * min(active_minutes / daily_target, 1)`; a chosen rest day gets all 60
- `25 * min(completed_sets / planned_sets, 1)`; 0 without a session
- `15` if it is a rest day or active minutes reach half the target

Pulse, SpO2, stress and calories never affect points. **Duel:** weekly total, Monday to Sunday. **Co-op:** both totals added toward 800. Repeated syncs of one session must not add points twice. Mark points earned in demo mode.

## Chat and security
- Token login, hashed passwords. Every request and WebSocket checks the user's identity.
- Only accepted friends can chat or see each other's scores. Friends never see each other's weight, height, injuries or raw readings.
- Messages are stored, delivered live and reloaded after reconnecting. Stickers and memes send as an id plus caption.

## Running on phones
- API base URL comes from `VITE_API_URL` so two phones can reach the backend over Wi-Fi.
- For the debug build, configure Capacitor and Android so local HTTP and WebSocket are not blocked. Keep this out of release builds.
- Add the Health Connect permissions and privacy rationale screen the plugin requires.

## Done means
Run these yourself and fix failures before finishing:
1. `docker compose up` starts everything, and a seed script creates users `asha` and `ravi` (password `demo1234`), who are friends with a week of points.
2. Backend tests pass for points (rest day, cap, duplicate sync), AI plan fallback and friend-only access.
3. The app type-checks and builds, `npx cap sync android` succeeds and a debug APK builds.
4. In two browser sessions: create an AI plan, finish a demo session, see the leaderboard update, send a sticker and receive it.
5. `README.md` has setup, `.env.example`, APK install steps, a 3-minute demo script and an honest list of what was and was not tested, including anything that needs a real phone or watch.
