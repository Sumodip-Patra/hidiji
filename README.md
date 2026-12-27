# Hidiji

A joyful, phone-first Android fitness app built with **React + TypeScript + Vite + Capacitor 8**, **FastAPI**, **PostgreSQL**, **MongoDB**, and **Sarvam AI (`sarvam-105b`)**.

## Repo layout
- `/app` — React/TypeScript/Vite frontend + Capacitor 8 Android project (`@capgo/capacitor-health`, `minSdk 26`)
- `/backend` — FastAPI backend, SQLAlchemy (PostgreSQL), PyMongo (MongoDB), Sarvam AI client, seed script, pytest suite
- `/docs` — documentation
- `docker-compose.yml` — PostgreSQL 16, MongoDB 7, and FastAPI backend
- `.env.example` — environment template

## Quick start (Docker)
1. Copy `.env.example` to `.env` and set your `SARVAM_API_KEY` and `TOKEN_SECRET` (never commit `.env`).
2. Start PostgreSQL, MongoDB, and the backend (automatically seeds exercises, ready-made plans, stickers, and meme templates):
   ```bash
   docker compose up --build -d
   ```
   *(Optional: set `SEED_DEMO_USERS=true` in `.env` if you want local test accounts created automatically.)*
3. Start the web app:
   ```bash
   cd app
   cp .env.example .env.local   # set VITE_API_URL to http://<YOUR_LAN_IP>:8000 for phones
   npm install
   npm run dev
   ```
4. Open `http://localhost:5173` and create your account using **Sign up**.

## Running backend tests
```bash
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pytest -v
```
Covers daily points cap (100), rest-day scoring (75), half-target bonus (15), duplicate session sync idempotency, vital independence, Sarvam AI fallback, and friend-only privacy.

## Android APK build & Wi-Fi testing
Requires **Android Studio** (Android SDK) and **JDK 21** (note: Gradle 8.14.3 supports up to Java 24).
```bash
cd app
cp .env.example .env.local   # set VITE_API_URL=http://<YOUR_LAN_IP>:8000
npm run build
npx cap sync android
cd android
.\gradlew.bat assembleDebug
```
Install on an Android phone (API 26+):
```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
```
> **Windows Firewall:** Allow inbound TCP port `8000` on your Private Wi-Fi network so phones can reach the backend. Cleartext HTTP/WebSocket is enabled **only** in `app/android/app/src/debug/`.

## Security & privacy
- Only **Sarvam AI** (`sarvam-105b`) is used; `SARVAM_API_KEY` lives exclusively in the backend.
- Friends never see each other's `weight_kg`, `height_cm`, `injuries`, or raw health readings.
- Simulated tracking readings display a visible **Demo** badge.
- Plans include the safety disclaimer: *"General guidance, not medical advice. Stop if you feel pain or dizziness."*
