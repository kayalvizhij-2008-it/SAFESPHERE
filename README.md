# SafeSphere AI — Industrial Safety Intelligence Platform

## Structure

- `frontend/` — React + Vite + TypeScript + Tailwind + Three.js
- `backend/` — FastAPI + SQLite + OpenCV

## Backend

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
pip install -r requirements.txt
python -c "from app.db import init_db; init_db(); from app.seed import seed_all; print(seed_all())"
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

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

## Demo Mode

- Demo data is seeded automatically on backend startup.
- Use Settings → "Start Demo Replay" to broadcast a deterministic scenario.
- Clearly labels simulated events; live camera data and uploads are separate.

## Testing

- Backend: `curl http://127.0.0.1:8000/api/health`
- Frontend build: `npm run build` (verified passing)
- CV capabilities: `GET /api/cv/capabilities`

## 3D assets and performance

- The 3D factory uses realistic GLB models (building, forklift, worker, pallet, barrels) with embedded PBR textures, plus a concrete PBR floor and a local HDRI for lighting.
- All assets are CC0 1.0 (public domain): models from mint.gg, textures and HDRI from Poly Haven. See `frontend/public/models/CREDITS.md`.
- The 3D scene is lazy-loaded. Models are preloaded and local (no external network calls at runtime).
- Laptop performance: pixel ratio capped at 1.5, shadow map 1024 px, contact shadows baked once, small props instanced by cloning one loaded model.
- If WebGL is unavailable, the app shows a fallback instead of the 3D view.

## Landing page

- `/` shows the reference landing page: hero, command center preview, and six module preview cards (Live Monitoring, PPE Intelligence, Predictive Risk, Incident Intelligence, Safety Analytics, Copilot).
- CTAs and cards open the matching `/app` modules. The Risk Simulator sliders and "Run Simulation" button work on the preview card.
- The preview cards use fixed demo values and are labelled as simulated demo data in the footer.
- Images are local files in `frontend/public/images/landing/`. `hero-refinery.webp` and `factory-floor.webp` were generated for this project; the smaller images are crops from the supplied reference mockup.
- The landing page does not load Three.js. The 3D scene stays lazy-loaded on `/app/twin`.

## Notes

- CV person detection requires trained weights not bundled; capability endpoint reports honestly.
- Proximity distances are estimates unless camera calibration is configured.
- WebGL fallback shown if unavailable.
