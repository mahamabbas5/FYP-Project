# FitCheck — integrated project

One repository, four runnable services + a mobile/web client.

| Folder | What | Tech | Port | Database / external |
|---|---|---|---|---|
| `app/mobile` | Main client (Android / iOS / web): auth, body scan, vendors (Module 8), **Style tab = Glam Bot** | Expo / React Native | 8081 | Firebase Auth |
| `app/backend` | REST API: users, measurements, vendors, tailor portal, phone OTP | Node + Express 5 | **5000** | Neon **branch #1**, Firebase Admin, Supabase Storage (photos), Twilio (OTP) |
| `app/ml-service` | Body-measurement / skin-tone estimation | FastAPI + MediaPipe | **8000** | – |
| `app/module4-glambot` | Module 4 Glam Bot chat (text, voice, photo, sketch) | FastAPI + Ollama + Whisper | **8001** | Neon **branch #2** |
| `index.html`, `pages/`, `css/`, `js/`, `data/` | Legacy static web prototype (mock data); its *AI Stylist* page embeds Glam Bot | HTML/JS | 5500 | – |

## Prerequisites
Node 20+ · Python 3.12 (3.10–3.12 OK) · [Ollama](https://ollama.com) · Expo Go on your phone (or an emulator) · accounts/keys: two Neon branches, Firebase project, Supabase project, (optional) Twilio.

## One-time setup (Windows, from the repo root)
```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup.ps1
ollama pull gemma3:4b
```
Then fill in the three `.env` files the script created (templates: `app/backend/.env.example`, `app/module4-glambot/.env.example`, `app/mobile/.env.example`) and put the Firebase service-account JSON at `app/backend/firebase-service-account.json`.

## Run everything
```powershell
powershell -ExecutionPolicy Bypass -File scripts\start-all.ps1
```
or manually, one terminal each:
```powershell
cd app\backend;           npm start
cd app\ml-service;        .\.venv\Scripts\python -m uvicorn main:app --host 0.0.0.0 --port 8000
cd app\module4-glambot;   .\.venv\Scripts\python -m uvicorn main:app --host 0.0.0.0 --port 8001
cd app\mobile;            npm start          # press w = web, or scan the QR with Expo Go
npx serve -l 5500 .       # (repo root) optional legacy web prototype
```
Health checks: `http://localhost:5000/api/health` · `http://localhost:8000/health` · `http://localhost:8001/api/chat/health`

## Tests
```powershell
cd app\backend;         npm test
cd app\mobile;          npm test
cd app\ml-service;      .\.venv\Scripts\python -m pip install -r requirements-test.txt; .\.venv\Scripts\python -m pytest
cd app\module4-glambot; .\.venv\Scripts\python module4_tests.py unit; .\.venv\Scripts\python module4_tests.py rules
```

## Environment & secrets
Never commit real `.env`, Firebase service-account JSON or `google-services.json` (all git-ignored; only `.env.example` files are committed).
`EXPO_PUBLIC_*` values are bundled into the app — never put secrets there.
For a real phone set `EXPO_PUBLIC_HOST=<PC LAN IP>` in `app/mobile/.env`.

## Databases
* **Neon branch #1** → `app/backend/.env` `DATABASE_URL` (app data). Schema changes live in `app/backend/migrations/` (002–004; the base tables were created earlier directly in Neon — see "Known gaps").
* **Neon branch #2** → `app/module4-glambot/.env` `DATABASE_URL` (chat). Tables are created automatically on first start.
* Firebase = authentication only. Supabase = private image bucket `fitcheck-tailor-porfolio-images`.

## Known gaps
* No base-schema SQL (`users`, `tailor_profiles`, `vendors`, `body_measurements`, `vendor_reviews`, `vendor_requests`, `phone_otps`) is in the repo. Export it once from Neon: `pg_dump --schema-only "<branch-1 url>" > app/backend/migrations/000_base_schema.sql`.
* `app/mobile/app.config.js` points to `google-services.json` (git-ignored) — needed only for EAS/Android builds, not for Expo Go.
