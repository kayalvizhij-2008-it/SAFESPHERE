# SafeSphere AI — Industrial Safety Intelligence Platform

## Structure

- `frontend/` — React + Vite + TypeScript + Tailwind + Three.js
- `backend/` — FastAPI + SQLite + OpenCV + onnxruntime

## Backend

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
pip install -r requirements.txt
python scripts/download_models.py
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

`scripts/download_models.py` downloads the two ONNX model files into `backend/models/` (about 74 MB total). On a host that builds from Git, run it in the build step. Without the files, the matching detector reports as unavailable.

Database and seed data are created on startup.

## Frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://127.0.0.1:5173

## Environment

No required env vars for local PoC. Optional:

- `VITE_API_BASE` (default proxied via Vite to /api)
- `SAFESPHERE_CORS_ORIGINS` (comma-separated allowed browser origins)
- `SAFESPHERE_PERSON_ONNX` (override path for the person model)
- `SAFESPHERE_PPE_ONNX` (override path for the PPE model)

## Demo Mode

- Demo data is seeded automatically on backend startup.
- Use Settings → "Start Demo Replay" to broadcast a deterministic scenario.
- Facility records are seeded demonstration data and are tagged "Demo data" in the UI.
- Measured results (video analysis) are not tagged as demo data.

## Pages

- `/` — Landing page with platform overview and module cards.
- `/app/command` — Safety Command Center.
- `/app/twin` — 3D Digital Twin with risk heat floor, hologram labels, data streams, exploded view.
- `/app/monitoring` — Live Monitoring (camera feeds, detection, capabilities).
- `/video-intelligence` — Video Intelligence Engine (upload, demo library, URL import, analysis, player, evidence, reports).
- `/app/ppe`, `/app/zones`, `/app/proximity`, `/app/risk`, `/app/incidents`, `/app/analytics`, `/app/compliance`, `/app/workforce`, `/app/reports`, `/app/copilot`, `/app/settings`.

## Video Intelligence Engine

- Endpoints under `/api/video-analysis/*`: capabilities, library, upload, from-url, sessions (CRUD), start, status, results, events (with review PATCH), detections, frames, report (pdf/csv/json), media, poster, evidence.
- Person detection: YOLOX-S (COCO) via onnxruntime CPU. Only COCO person class.
- PPE detection: nd_ppe_yolo11s (YOLO11s, ONNX) detects helmet, no-helmet, vest and no-vest. Model file `backend/models/ppe_yolo11s.onnx`. If the file is missing, the API reports PPE as unavailable; no fake PPE data is produced.
- Tracking: IoU + centre-distance association on sampled frames (~1 fps, capped 45 frames).
- Detection output: `/sessions/{sid}/detections` returns timestamp, class, confidence, box, status and evidence frame URL. Detections below 0.5 confidence are marked `Uncertain`. PPE findings also return class, mean confidence, box and evidence URL.
- Findings: PPE violations use the persistence threshold (`ppe_persistence_seconds`, default 15s). Close proximity and possible fall/bending are heuristics. Zone and machine events are not generated for uploaded video.
- Camera states: `connecting`, `connected`, `disconnected`, `error`, `demo`, with a retry endpoint (`POST /api/cameras/{id}/retry`).
- Risk score: highest finding score + 10 per extra finding, capped 100. Thresholds LOW <25, MEDIUM 25–49.9, HIGH 50–74.9, CRITICAL ≥75.
- Confidence (detector mean) is separate from severity/risk.
- Background jobs with progress; WebSocket broadcast `{type:"video_session"}`.
- Video Analysis Mode feeds Command Center, Digital Twin, PPE, Restricted Zones, Machine Proximity, Predictive Risk, Incident Intelligence, Analytics, Reports and Copilot when a completed session is selected.

## Model and licence credits

- Person detector: YOLOX-S ONNX (Apache-2.0, OpenCV Model Zoo). Model file `backend/models/yolox_s.onnx`.
- PPE detector: nd_ppe_yolo11s (YOLO11s, ONNX) from https://huggingface.co/nduka1999/nd_ppe_yolo11s. Dataset: Construction Site Safety (Roboflow), SHWD and Pictor-PPE (~10k images). Licence: model card lists MIT; the YOLO11s architecture and Ultralytics runtime are AGPL-3.0. Check dataset licences before redistribution. Model file `backend/models/ppe_yolo11s.onnx` (not committed because of size).
- Demo clips (Wikimedia Commons): factory-floor-surveillance (Public domain, Matt Carracino/cctvdoc.com), warehouse-loading-docks (CC BY 4.0, domdomegg), gigaset-mainboard and gigaset-smt-line (CC BY 3.0, Sound: Kathinka Engels; Photo/Video: Inke Pickhardt). Credits shown in the Video Intelligence UI.
- 3D assets: CC0 1.0 models (mint.gg) and PBR textures/HDRI (Poly Haven). See `frontend/public/models/CREDITS.md`.

## Camera feeds

- Browser playback only for direct HTTP(S) streams (MP4, WebM, HLS where supported).
- RTSP is not playable in a browser; use a gateway such as MediaMTX to republish as HLS or WebRTC, then paste the URL. `PUT /api/cameras/{id}/source` rejects RTSP with a setup message.

## Testing

- Backend: `curl http://127.0.0.1:8000/api/health`
- Frontend build: `npm run build` (verified passing)
- CV capabilities: `GET /api/cv/capabilities`
- Video capabilities: `GET /api/video-analysis/capabilities`

## Notes

- PPE detection requires `backend/models/ppe_yolo11s.onnx`. If the file is missing, PPE stays reported as unavailable.
- Proximity distances are estimates unless camera calibration is configured.
- WebGL fallback shown if unavailable.
- No spatial mapping for uploaded video; video findings are linked to the clip, not to twin coordinates.
- Render free hosting has no persistent disk: SQLite rows, uploaded videos and evidence frames reset on restart. Configure hosted Postgres and file storage before production use.