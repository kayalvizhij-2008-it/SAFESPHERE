# SafeSphere AI — API Documentation

Base URL (local): `http://127.0.0.1:8000`
Interactive Swagger UI: `/docs` · OpenAPI JSON: `/openapi.json`

## Authentication

All `/api/*` routes require a token, except:

- `GET /api/health`
- `GET /api/auth/config`
- `POST /api/auth/login`
- `GET /api/video-analysis/library` and `/api/video-analysis/library/{id}/file|poster` (static demo clips and posters)

Send the token as `Authorization: Bearer <token>`. For `<img>`, `<video>` and new-tab links, the API also accepts `?token=<token>` on `GET` requests.

Tokens are HMAC-SHA256 signed (secret: `SAFESPHERE_SECRET`), valid for `SAFESPHERE_TOKEN_TTL_SECONDS` (default 12 h). Passwords are stored as PBKDF2-SHA256 hashes (120,000 iterations).

Seeded demo accounts (initial password set by `SAFESPHERE_DEMO_PASSWORD`, default `SafeSphere@2026`):

| Email | Role |
| --- | --- |
| ravi@safesphere.ai | safety_officer |
| priya@safesphere.ai | ehs_manager |
| arjun@safesphere.ai | plant_manager |

### Auth endpoints

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/auth/config` | Public: auth required flag and demo account list (emails/roles only) |
| POST | `/api/auth/login` | Body `{email, password}` → `{token, expiresAt, user}`; 401 on bad credentials |
| GET | `/api/auth/me` | Current user |

## Facility API

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Health check (status, database backend, auth flag) |
| GET | `/api/facilities`, `/api/sites`, `/api/cameras`, `/api/machines`, `/api/workers`, `/api/zones` | Facility records (optional `facilityId` / `siteId` filters) |
| GET | `/api/users` | Users without password hashes |
| GET | `/api/events` | Filters: `kind` (ppe, zone, proximity), `zoneId`, `cameraId`, `limit` (default 200) |
| POST | `/api/events` | Create event (validated fields, broadcasts over WebSocket) |
| GET | `/api/incidents` | Filters: `status`, `severity`, `limit`. Each row includes `allowedNext` |
| GET | `/api/incidents/{id}` | One incident; 404 when missing |
| PUT | `/api/incidents/{id}` | Body `{status?, note?, actor?, assignedTo?}`. Enforces the workflow; 409 on invalid transition; 404 when missing |
| GET | `/api/alerts` | Alerts (optional `acknowledged=0/1`) |
| PUT | `/api/alerts/{id}/ack` | Acknowledge an alert |
| GET | `/api/audit` | Latest 100 audit entries |
| GET | `/api/kpis` | KPI summary with `dataOrigin` (`demo_seed` or `live`) |
| GET | `/api/risk` | Weighted risk score, dimensions, factors, 14-day trend and method notes |
| POST | `/api/risk/simulate` | Scenario simulation (`ppeComplianceDelta`, `machineActivityDelta`, `zoneViolationDelta`, `repeatViolation`) |
| POST | `/api/copilot` | Body `{question, sessionId?}`. Rule-based answer from stored records; no external LLM |
| GET | `/api/analytics/summary?range=24h\|7d\|30d` | Aggregated analytics computed from stored rows (buckets, PPE by zone, zone risk, kinds, hourly, radar, totals, method notes) |
| GET | `/api/settings` / `PUT /api/settings/{key}` | Settings. Key must match `^[a-z0-9_]{1,50}$`; body `{value}`; writes an audit row |
| POST | `/api/demo/replay` | Starts the deterministic demonstration replay (labelled demo event/incident) |
| GET | `/api/cameras/{id}` | One camera |
| PUT | `/api/cameras/{id}/source` | Body `{streamUrl}`. Accepts http(s) only; rejects RTSP with setup guidance |
| POST | `/api/cameras/{id}/connect\|retry\|disconnect\|demo` | Camera state control |

### Incident workflow

`detected → acknowledged → investigating → resolved → closed`

- Invalid transitions return HTTP 409.
- `resolved` requires a non-empty `note`.
- Every change appends to the incident `actions` array and the audit log.
- Legacy names (`open`, `reviewed`, `assigned`) are accepted by the state machine for compatibility.

### Reports

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/reports/csv?kind=incidents\|events\|ppe\|zones` | CSV generated from the database |
| GET | `/api/reports/pdf?kind=incidents\|events\|ppe\|zones` | PDF generated from the database |

### Computer vision

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/cv/capabilities` | Model availability, runtime, licences (snake_case keys) |
| POST | `/api/cv/detect` | Multipart `file` (image). Runs YOLOX-S person + PPE model; returns boxes, statuses and annotated image |

## Video Intelligence API (`/api/video-analysis`)

| Method | Path | Description |
| --- | --- | --- |
| GET | `/capabilities` | Person/PPE/tracking/calibration availability (camelCase keys) |
| GET | `/library` | Credited demo clips |
| POST | `/library/{clipId}/import` | Create a session from a demo clip |
| POST | `/upload` | Multipart `file` (MP4, WebM, MOV, MKV; max 200 MB; 0.5 s–15 min) |
| POST | `/from-url` | Body `{url}`. Public http(s) only; private hosts rejected |
| GET | `/sessions` | Session list (newest first) |
| GET | `/sessions/{sid}` | Session details including events, summary, risk, `mediaUrl`, `posterUrl`, `reportUrls` |
| POST | `/sessions/{sid}/start` | Start or restart analysis (background worker) |
| GET | `/sessions/{sid}/status` / `/results` / `/events` / `/detections` | Session results |
| PATCH | `/sessions/{sid}/events/{eid}` | Review body `{status: unreviewed\|acknowledged\|dismissed\|escalated, note?}` |
| GET | `/sessions/{sid}/report?format=pdf\|csv\|json` | Download report |
| GET | `/sessions/{sid}/media` · `/poster` · `/evidence/{eid}` · `/frames/{n}` | Media and evidence files (token required; `?token=` accepted) |
| DELETE | `/sessions/{sid}` | Delete session, rows and stored files |

### Analysis pipeline

1. Validate type, size, duration and decodability (OpenCV).
2. Sample about 1 frame per second, capped at 45 frames.
3. Person detection: YOLOX-S ONNX (COCO person class only).
4. PPE detection: nd_ppe_yolo11s ONNX (helmet, no-helmet, vest, no-vest) when the model file is present.
5. Track people with IoU + centre-distance association.
6. Temporal findings: close proximity (image-space heuristic), possible fall/bending (aspect-ratio heuristic), PPE violation only after `ppe_persistence_seconds` of continuous observation.
7. Risk score: highest finding score + 10 per extra finding, capped at 100; LOW < 25, MEDIUM 25–49.9, HIGH 50–74.9, CRITICAL ≥ 75.
8. Save evidence frames, detection rows, reports and a summary with limitations.
9. Detections below the confidence threshold are marked `Uncertain`.

Restricted zones and machine clearance are **not** measured for uploaded video (no calibration or zone mapping).

### WebSocket

- `/ws/alerts` and `/ws` — JSON broadcasts: `{type: "event"|"incident"|"alert_ack"|"video_session"|"demo", ...}`.

## Error format

Errors use `{"detail": "<message>"}` with HTTP 400 (validation), 401 (auth), 404 (missing record), 409 (workflow conflict), 415 (unsupported media), 422 (schema validation) and 500 (server error).
