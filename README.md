# Focal — Attention Insights for Online Meetings

Focal is a multi-participant web app that runs alongside Zoom/Meet/Teams to give hosts a beautiful, real-time view of audience engagement and a host-only post-meeting analytics report.

- **Privacy by design:** every participant's webcam is processed locally in their browser using MediaPipe FaceLandmarker. **Video never leaves the device** — only a numeric attention score (0–100) is streamed to the server.
- **For hosts:** live dashboard while the meeting runs, then an in-depth analytics report (aggregate timeline, per-participant chart, distraction heatmap, leaderboard, CSV export, print-to-PDF) when the session ends. **Participants do not see analytics.**

## Architecture

```
frontend/   React + Vite + TypeScript + Tailwind + Framer Motion + Recharts
            MediaPipe FaceLandmarker (in-browser)
            WebSocket client → backend

backend/    FastAPI + Uvicorn
            REST: create / join / start / end session, host-only report (JSON + CSV)
            WebSocket: per-participant stream, host live broadcasts
            In-memory session store
```

### Attention score

For each frame (~5 Hz) the browser computes:
1. Face presence — no face for >2s ⇒ 0.
2. Head pose (yaw/pitch from facial transformation matrix).
3. Gaze direction (iris position relative to eye corners).
4. Eye aspect ratio (drowsiness / closed eyes).

The score is smoothed with an EMA and classified as `engaged` / `distracted` / `away`. Samples are streamed every ~2 s to the backend.

## Run locally

### 1. Backend (Python 3.10+)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Health check: http://localhost:8000/api/health

### 2. Frontend (Node 18+)

```powershell
cd frontend
copy .env.example .env
npm install
npm run dev
```

Open http://localhost:5173

> **Camera permissions:** modern browsers require a secure origin. `localhost` is treated as secure, so it works locally. If you expose the dev server on your LAN, use HTTPS or `localhost` only.

## How to use

1. **Host:** open the home page → enter your name + session title → *Start hosting*. Share the **room code** or **QR code** with your participants.
2. **Participants:** open the join link → enter their name → grant camera. They see only their own webcam preview and a calm "you're connected" status.
3. **Host:** click *Start session* in the lobby. The live dashboard shows each participant's attention score, status, sparkline, and an aggregate gauge.
4. **Host:** click *End meeting* — only the host is taken to a fully-visualized report (aggregate timeline, multi-line per-participant chart, heatmap, leaderboard, auto-generated insights, CSV download, Print/PDF). Participants see a friendly "Thanks!" screen.

## Project layout

```
backend/
  app/
    main.py        # FastAPI app + REST routes
    sessions.py    # Session/participant/room manager
    ws.py          # WebSocket endpoints (host + participant)
    reports.py     # Report aggregation + CSV
    models.py      # Pydantic schemas
  requirements.txt

frontend/
  src/
    pages/         # Home, HostLobby, HostDashboard, Join, Report, SessionEnded
    components/    # Background, Logo, Gauge, Sparkline
    lib/           # api, ws, attention (MediaPipe), useCamera, storage
    App.tsx, main.tsx, index.css, config.ts
  index.html
  tailwind.config.js, postcss.config.js, vite.config.ts
  package.json
```

## Tech notes

- **State:** simple in-memory session store on the backend. Restarting the server clears all sessions. Add SQLite/Postgres if you need persistence.
- **Auth:** room code + opaque host/participant tokens. The report endpoint requires `X-Host-Token`.
- **Performance:** MediaPipe runs on GPU via WebGL where available. The score loop targets ~5 Hz; samples are streamed every 2 s.
- **Accessibility:** WCAG-AA contrast, keyboard-accessible inputs, `prefers-reduced-motion` respected.

## Roadmap (out-of-scope for v1)

- Persistent storage + history page.
- Authentication / accounts.
- Per-segment annotations ("Q&A start" markers in the report).
- PDF export server-side (currently uses browser Print).
- Mobile-first capture optimizations.

## License

MIT — for hackathon / educational use. Use responsibly: always inform participants that their attention is being analyzed.
