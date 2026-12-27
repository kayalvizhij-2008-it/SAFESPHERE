# SafeSphere AI — Industrial Safety Intelligence Platform

Full-stack application for industrial safety monitoring, video intelligence, incident workflow and compliance reporting.

- **Frontend:** React 19 + Vite 8 + TypeScript + Tailwind + Recharts + Three.js
- **Backend:** FastAPI + SQLite (local) / PostgreSQL (production) + OpenCV + ONNX Runtime
- **Models:** YOLOX-S (person detection, Apache-2.0) and nd_ppe_yolo11s (helmet/vest detection)
- **Auth:** PBKDF2-SHA256 password hashes + HMAC-SHA256 signed bearer tokens

## Live deployment

| Component | URL |
| --- | --- |
| Frontend (Vercel) | https://frontend-tau-kohl-99.vercel.app |
| Backend API (Render) | https://safesphere-ai-api.onrender.com |
| Database | Neon PostgreSQL (serverless, managed through the Vercel integration) |
| API docs | https://safesphere-ai-api.onrender.com/docs |

Seeded demo sign-in: `ravi@safesphere.ai` · `priya@safesphere.ai` · `arjun@safesphere.ai`, initial password `SafeSphere@2026` (set by `SAFESPHERE_DEMO_PASSWORD`). Change it for any real use.

## Repository layout

```
backend/
  app/
    main.py            FastAPI app, auth gate, facility/incident/report routes
    auth.py            PBKDF2 hashes, HMAC tokens, demo credentials
    db.py              SQLite + PostgreSQL access layer (schema, pool, bulk insert)
    seed.py            Demonstration seed data (facility records)
    analytics.py       Aggregated analytics computed from stored rows
    risk.py            Weighted risk score and 14-day trend
    workflow.py        Incident state machine
    video_analysis.py  Video Intelligence routes and analysis pipeline
    cv.py / ppe.py     ONNX person and PPE detectors
    copilot.py         Rule-based, records-grounded assistant
    reports.py         CSV / PDF facility reports
  models/              ONNX model files (download with scripts/download_models.py)
  scripts/             Model download + end-to-end smoke test
  tests/               pytest unit and API tests
  data/                Local SQLite DB and uploaded videos (gitignored)
frontend/
  src/pages/           Landing, sign-in and 16 application pages
  src/context/         Auth, facility and video-analysis state
  src/lib/api.ts       Typed API client (Bearer token, uploads, downloads)
  public/              Images, playable demo clips and 3D assets
docs/API.md            REST API reference
.env.example           Environment template
```

## Local development

### 1. Backend

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
pip install -r requirements.txt -r requirements-dev.txt
python scripts/download_models.py        # downloads the two ONNX models (~74 MB)
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

- The SQLite database `backend/data/safesphere.db` is created and seeded on first start.
- No environment variables are required locally. The auth gate is on with the seeded demo accounts.
- API docs: http://127.0.0.1:8000/docs

### 2. Frontend

```bash
cd frontend
npm install
npm run dev -- --port 5182 --strictPort
```

Open http://localhost:5182. Vite proxies `/api` and `/ws` to `http://127.0.0.1:8000` (override with `VITE_PROXY_TARGET`).

### 3. Sign in

Any dashboard route shows the sign-in page. Pick a seeded account, or type its email and password. The landing page `/` is public.

## Environment variables

Copy `.env.example` to `.env` and fill in values. Never commit `.env*` files.

| Variable | Where | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Backend | PostgreSQL URL. Empty → local SQLite. |
| `SAFESPHERE_SECRET` | Backend | HMAC secret for tokens. Required in production. |
| `SAFESPHERE_AUTH_REQUIRED` | Backend | `true` (default) protects all `/api` routes except health/login. |
| `SAFESPHERE_DEMO_PASSWORD` | Backend | Initial password for seeded demo users. |
| `SAFESPHERE_CORS_ORIGINS` | Backend | Comma-separated allowed browser origins. |
| `SAFESPHERE_TOKEN_TTL_SECONDS` | Backend | Token lifetime (default 43200). |
| `SAFESPHERE_PERSON_ONNX`, `SAFESPHERE_PPE_ONNX` | Backend | Optional model path overrides. |
| `VITE_API_BASE` | Frontend | API base URL for production builds (no `/api` suffix). |
| `VITE_PROXY_TARGET` | Frontend dev | Proxy target for local dev. |

## Database

- Schema is created automatically on startup (`backend/app/db.py`: 15 tables, 4 indexes, additive column migrations, legacy incident-status migration).
- Works on SQLite (`?` placeholders) and PostgreSQL (`%s` translation, connection pool, bulk inserts).
- Tables: `facilities`, `sites`, `cameras`, `zones`, `machines`, `workers`, `events`, `incidents`, `alerts`, `audit`, `settings`, `users`, `video_sessions`, `video_events`, `video_detections`.
- Seed data is inserted on first start when `facilities` is empty. Every seeded row is demonstration data; the UI labels facility records as demo data while the `demo_mode` setting is on.
- Migration/seed instructions: start the backend against an empty database, or reset seed data with `python -c "from app.seed import seed_all; print(seed_all(reset=True))"` from `backend/`. Wiping a production database is destructive; confirm the target first.
- Deletion: video sessions delete their rows and uploaded files (`DELETE /api/video-analysis/sessions/{id}`). Facility records are read-mostly; incidents, settings, zones, alerts and camera sources support updates.

## Features

- **Landing page** — hero, platform overview, live KPI/risk preview from the API, module cards, workflow strip and footer.
- **Safety Command Center** — KPIs, risk trend, severity distribution, risk factors, alerts with acknowledge, incident feed.
- **Video Intelligence** — upload/drop, URL import, credited demo library, real ONNX analysis, progress, player with authenticated media, interactive timeline, findings, evidence frames, detections table, tracks, review workflow, JSON/CSV/PDF reports, session compare. Completed sessions feed Command Center, PPE, Incidents, Analytics-in-video-mode, Reports and Copilot.
- **PPE Intelligence** — zone compliance, missing-PPE distribution, PPE event register with filter, model status.
- **Restricted Zones** — risk ranking, zone status updates, zone-entry register.
- **Machine Proximity** — warnings by machine, machine register, filterable event table (distances are estimates).
- **Predictive Risk** — weighted risk model, factor breakdown, scenario simulation (labelled as a simulation, not a validated prediction).
- **Incident Intelligence** — workflow transitions enforced by the backend, resolution note requirement, filters/search, audit history.
- **Safety Analytics** — 10 computed views (8 charts + heatmap + not-measured response card) with 24h/7d/30d ranges from `/api/analytics/summary`.
- **Model Metrics** — live model availability, pipeline capabilities, honest "Not measured" accuracy fields, evaluation protocol.
- **Compliance Center** — policy, PPE by zone, audit log, users and roles.
- **Workforce Safety** — tracking-ID records, compliance by zone, event frequency, search and filter.
- **Reports** — facility CSV/PDF exports and video session JSON/CSV/PDF downloads from the backend.
- **Live Monitoring** — webcam, local upload, synthetic demo feed, direct HTTP(S) stream URL, single-frame detection (`/api/cv/detect`).
- **AI Copilot** — rule-based answers from stored records (no external LLM).
- **Settings** — demo-mode toggle, PPE persistence threshold, proximity threshold, risk weights with validation, stored config, demo replay.
- **3D Digital Twin** — Three.js plant model with zone risk overlay.
- **Auth** — sign-in page, protected routes, token expiry, sign-out.

## Testing

```bash
# Backend unit + API tests (isolated temporary SQLite DB)
cd backend && python -m pytest -q

# End-to-end smoke test against a running API (includes a real video analysis)
python scripts/smoke_test.py --base http://127.0.0.1:8000

# Frontend type-check + production build
cd frontend && npm run build
```

Latest verified results (local): 24 pytest tests passed; smoke test passed (analysis completed: 17 frames, 10 workers, 4 findings, risk 65.0 HIGH, PDF report generated); `npm run build` passed; all 17 routes rendered with live API data and no broken images; sign-in, protected routes, workflow updates, settings persistence, downloads and authenticated video playback verified.

Live deployment verified (27 Dec 2026): the Vercel frontend at https://frontend-tau-kohl-99.vercel.app sends all API requests to https://safesphere-ai-api.onrender.com; sign-in with `ravi@safesphere.ai` worked in the browser; Command Center, Safety Analytics and Video Intelligence rendered live data with no console errors; `/api/health` returned `database: postgres`; protected routes returned 401 without a token; the same checks as `scripts/smoke_test.py` passed, including a real analysis on the live server (17 frames, 9 workers, 4 findings, risk 65.0 HIGH, media and PDF report returned, session deleted afterwards).

## Deployment

- **Frontend:** Vercel project `frontend`, production build with `VITE_API_BASE` set to the Render API URL. `frontend/vercel.json` rewrites all paths to `/index.html` for client-side routing.
- **Backend:** Render web service `safesphere-ai-api` from `backend/render.yaml` settings: Python runtime, root `backend`, build `pip install -r requirements.txt && python scripts/download_models.py`, start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, health check `/api/health`, branch `feat/safesphere-rebuild`.
- **Database:** Neon PostgreSQL (free plan) created through the Vercel integration; `DATABASE_URL` is a Render environment variable and never stored in the repository.

## Known limitations

- **Seeded facility data:** events, incidents, zones, workers and KPI history are generated seed records. They are labelled as demonstration data and are not real-world measurements.
- **Model accuracy:** no hand-labelled test set exists, so precision/recall are shown as "Not measured". Model-card numbers are not presented as SafeSphere results.
- **Uploaded video files on Render:** the Render free web service has an ephemeral filesystem. Uploaded videos and evidence frames live under `backend/data/video_uploads` and are lost on restart/redeploy, while database rows persist in Neon. Bundled demo clips are part of the repository and work after a restart; sessions created from them can be re-analysed. Use object storage and re-link files for production.
- **Live camera feeds:** browsers play only direct HTTP(S) streams (MP4/WebM/HLS). RTSP needs a gateway such as MediaMTX. Camera calibration is not configured, so distances are estimates.
- **Copilot:** rule-based retrieval over stored records. No language model is called.
- **Risk simulation:** a transparent weighted formula with configurable assumptions, not a validated prediction model.
- **Response time KPI:** not measured; the database stores no alert acknowledgement timestamps.
- **Free-tier expiry:** Neon free plan and Render free web service are subject to provider limits (idle spin-down/first-request cold start). Review plans for long-term production use.
- **Free-tier analysis speed:** on the Render free CPU, one 17-frame clip takes about 5 minutes to analyse. The smoke test waits up to 7 minutes for the analysis.
- **No self-service password reset:** users are seeded; changing the demo password requires `SAFESPHERE_DEMO_PASSWORD` before first seed or re-running credential setup.
- **Incident evidence:** incident records store no image evidence; evidence frames belong to video analysis findings.

## Credits and licences

- Person detector: YOLOX-S ONNX (Apache-2.0, OpenCV Model Zoo).
- PPE detector: nd_ppe_yolo11s (model card MIT; YOLO11s/Ultralytics runtime AGPL-3.0; training data: Construction Site Safety/Roboflow, SHWD, Pictor-PPE). Check dataset licences before redistribution.
- Demo clips (Wikimedia Commons): factory floor surveillance (Public domain, Matt Carracino/cctvdoc.com), warehouse loading docks (CC BY 4.0, domdomegg), Gigaset mainboard and SMT line (CC BY 3.0, Sound: Kathinka Engels; Photo/Video: Inke Pickhardt).
- 3D assets: CC0 models (mint.gg) and PBR textures/HDRI (Poly Haven) — see `frontend/public/models/CREDITS.md`.
