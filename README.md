# VoiceFirst Ledger

An offline-first, voice-powered digital khata (ledger) for small shopkeepers to record customer credit, payments received, and outstanding balances—with IndexedDB local persistence and FastAPI + SQLite synchronization.

---

## Architecture Overview

- **Frontend (`frontend/`):** React 19 + Vite 8 + Tailwind CSS v4 + IndexedDB (`voicefirst-ledger`) for offline-first storage, Quick Entry numeric keypad, Voice Entry interface, analytics, and customer-first batch synchronization.
- **Backend (`app/`):** FastAPI + SQLAlchemy + SQLite (`voice_ledger.db`) with REST endpoints for customers, transactions (amounts stored in integer paise), ledger history, dashboard summary, batch offline `/sync`, and optional Groq Whisper + LLM voice transcription/extraction.

---

## Prerequisites

- **For Docker:** Docker Desktop (with `docker compose`)
- **For Local Development:**
  - Python 3.12+
  - Node.js 20+ and npm

---

## Environment Setup

1. **Backend environment (root `.env`):**
   ```powershell
   copy .env.example .env
   ```
   - `GROQ_API_KEY` is **optional**. Manual Quick Entry, Customer management, Transactions, Dashboard analytics, and offline IndexedDB synchronization all work without a Groq API key. Voice transcription/extraction endpoints require a valid `GROQ_API_KEY`.
   - `CORS_ORIGINS` defaults to `http://localhost:5173,http://localhost:3000`.

2. **Frontend environment (`frontend/.env.local`):**
   ```powershell
   copy frontend\.env.example frontend\.env.local
   ```
   Set `VITE_API_BASE_URL`:
   ```env
   VITE_API_BASE_URL=http://localhost:8000
   ```

---

## Option 1: Run with Docker Compose

From the repository root (`c:\voicefirst-ledger`):

```powershell
docker compose up --build
```

- **Frontend:** http://localhost:5173
- **Backend API:** http://localhost:8000
- **Backend API Docs (Swagger):** http://localhost:8000/docs
- **SQLite Persistence:** Stored in the `backend_data` Docker volume (`/app/data/voice_ledger.db`).

To stop the containers:

```powershell
docker compose down
```

---

## Option 2: Run Locally (Development)

### 1. Start the FastAPI Backend

```powershell
cd c:\voicefirst-ledger
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### 2. Start the React + Vite Frontend

In a second terminal:

```powershell
cd c:\voicefirst-ledger\frontend
npm install
npm run dev
```

---

## Ports

| Service | URL | Notes |
|---|---|---|
| Frontend (Vite / Nginx) | http://localhost:5173 | Main web application |
| Backend (FastAPI) | http://localhost:8000 | REST API |
| API Health Check | http://localhost:8000/health | Returns `{"status": "ok"}` |
| Interactive API Docs | http://localhost:8000/docs | FastAPI Swagger UI |

---

## Running Tests & Verification

### Backend Tests (`pytest`)
```powershell
cd c:\voicefirst-ledger
.venv\Scripts\python.exe -m pytest -q --tb=short
```

### Frontend Production Build
```powershell
cd c:\voicefirst-ledger\frontend
npm run build
```

---

## Troubleshooting

- **Frontend shows "Backend not configured" or Sync Now is disabled:**
  Ensure `frontend/.env.local` contains `VITE_API_BASE_URL=http://localhost:8000` and restart the Vite dev server (`npm run dev`).
- **CORS errors in browser console:**
  Verify `CORS_ORIGINS` in root `.env` includes `http://localhost:5173` and restart `uvicorn`.
- **Voice Entry returns an error / unavailable:**
  Voice transcription (`/voice/transcribe`) and extraction (`/voice/extract`) require a valid `GROQ_API_KEY` in `.env` and internet access. Use **Quick Entry** for manual numeric keypad recording at any time.
- **Pending offline records not syncing:**
  Check that the backend is running (`http://localhost:8000/health`), then click **Sync Now** in **Dashboard** or **Settings**. Offline-created customers are synced first and their transactions are remapped to backend UUIDs automatically.
