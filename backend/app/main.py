import json, datetime, asyncio, uuid, io, os, re, urllib.request, urllib.error
from urllib.parse import urlparse
from fastapi import FastAPI, WebSocket, UploadFile, File, Query, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response, JSONResponse
from pydantic import BaseModel

from app.db import init_db, q, one, exec_sql, IS_POSTGRES
from app.seed import seed_all
from app.risk import compute_risk
from app.workflow import check_transition, CANONICAL_NEXT
from app.cv import capabilities, detect_persons_image
from app.copilot import answer as copilot_answer
from app.reports import csv_report, pdf_report
from app.ws import hub
from app.analytics import summary as analytics_summary
from app import auth, video_analysis

app = FastAPI(
    title="SafeSphere AI API",
    version="1.0.0",
    description=(
        "REST API for the SafeSphere AI industrial safety platform. "
        "Facility records are seeded demonstration data while demo_mode is true. "
        "Video analysis runs real person (YOLOX-S) and PPE (nd_ppe_yolo11s) ONNX models when the model files are installed."
    ),
)


@app.on_event("startup")
async def startup():
    init_db()
    seed_all()
    auth.ensure_user_credentials()
    if not one("SELECT 1 FROM settings WHERE key='ppe_persistence_seconds'"):
        exec_sql("INSERT INTO settings VALUES (?,?)", ("ppe_persistence_seconds", "15"))
    video_analysis.bind_loop(asyncio.get_running_loop())
    os.makedirs(video_analysis.UPLOAD_ROOT, exist_ok=True)


# --- authentication gate (all /api routes except health and login) ---
@app.middleware("http")
async def require_auth(request: Request, call_next):
    path = request.url.path
    if (
        request.method == "OPTIONS"
        or not auth.AUTH_REQUIRED
        or not path.startswith("/api")
        or path in auth.PUBLIC_PATHS
        or path.startswith("/api/video-analysis/library/")
    ):
        return await call_next(request)
    user = auth.user_from_request(request)
    if not user:
        return JSONResponse({"detail": "Authentication required. Sign in to continue."}, status_code=401)
    request.state.user = user
    return await call_next(request)


# CORS is added after the auth middleware so error responses also carry CORS headers.
_cors = os.environ.get("SAFESPHERE_CORS_ORIGINS", "*")
_cors_origins = [o.strip() for o in _cors.split(",") if o.strip()] or ["*"]
_allow_creds = "*" not in _cors_origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
    allow_credentials=_allow_creds,
)
app.include_router(video_analysis.router)

# --- basic entities ---
@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": "SafeSphere AI",
        "version": "1.0.0",
        "database": "postgres" if IS_POSTGRES else "sqlite",
        "authRequired": auth.AUTH_REQUIRED,
        "time": datetime.datetime.now().isoformat(timespec="seconds"),
    }


# --- authentication ---
class LoginBody(BaseModel):
    email: str
    password: str


@app.get("/api/auth/config")
def auth_config():
    return {
        "authRequired": auth.AUTH_REQUIRED,
        "demoAccounts": [
            {"email": email, "role": role, "name": name} for _uid, name, role, email in auth.DEFAULT_USERS
        ],
    }


@app.post("/api/auth/login")
def login(body: LoginBody):
    user = auth.authenticate(body.email, body.password)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    token, exp = auth.make_token(user)
    exec_sql(
        "INSERT INTO audit VALUES (?,?,?,?,?,?)",
        ("A-" + uuid.uuid4().hex[:8], datetime.datetime.now().isoformat(timespec="seconds"),
         user["name"], "login", user["email"], "Signed in"),
    )
    return {
        "token": token,
        "expiresAt": datetime.datetime.fromtimestamp(exp).isoformat(timespec="seconds"),
        "user": user,
    }


@app.get("/api/auth/me")
def auth_me(request: Request):
    user = getattr(request.state, "user", None) or auth.user_from_request(request)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required.")
    return user

@app.get("/api/facilities")
def facilities():
    return q("SELECT * FROM facilities")

@app.get("/api/sites")
def sites(facilityId: str = None):
    if facilityId:
        return q("SELECT * FROM sites WHERE facility_id=?", (facilityId,))
    return q("SELECT * FROM sites")

@app.get("/api/cameras")
def cameras(siteId: str = None):
    if siteId:
        return q("SELECT * FROM cameras WHERE site_id=?", (siteId,))
    return q("SELECT * FROM cameras")

@app.get("/api/cameras/capabilities")
def camera_capabilities():
    return {
        "browserPlayback": {
            "available": True,
            "formats": ["MP4 (H.264/AAC)", "WebM", "HLS (.m3u8) where the browser supports it"],
            "note": "A camera can play in the browser only when it exposes an HTTP(S) stream that the browser can decode.",
        },
        "rtsp": {
            "available": False,
            "reason": "Browsers cannot play RTSP directly. An RTSP camera needs a gateway such as MediaMTX to republish it as HLS or WebRTC. No gateway is configured in this project.",
            "setup": [
                "Run a stream gateway (for example MediaMTX) next to the backend.",
                "Point the gateway at the camera RTSP URL.",
                "Paste the gateway HLS or WebRTC URL into the camera source field on Live Monitoring.",
            ],
        },
        "onvifDiscovery": {"available": False, "reason": "Camera discovery is not implemented."},
        "recordedClips": {
            "available": True,
            "note": "Use the demo library on Video Intelligence to analyse recorded footage.",
        },
        "streamSource": {"kinds": ["unconfigured", "browser_url"], "note": "Only direct browser-playable URLs are accepted."},
    }

class CameraSource(BaseModel):
    streamUrl: str | None = None

CAMERA_STATES = ("connecting", "connected", "disconnected", "error", "demo")

def _camera_row(cid):
    cam = one("SELECT * FROM cameras WHERE id=?", (cid,))
    if not cam:
        raise HTTPException(status_code=404, detail="Camera was not found.")
    if not cam.get("state"):
        cam["state"] = "disconnected"
    return cam

def _set_camera_state(cid, state, error=None, retry=False):
    if state not in CAMERA_STATES:
        raise ValueError(f"Unknown camera state: {state}")
    ts = datetime.datetime.now().isoformat(timespec="seconds")
    online = 1 if state in ("connected", "demo") else 0
    if retry:
        exec_sql(
            "UPDATE cameras SET state=?, last_error=?, last_checked_at=?, retry_count=COALESCE(retry_count,0)+1, status=? WHERE id=?",
            (state, error, ts, "online" if online else "offline", cid),
        )
    else:
        exec_sql(
            "UPDATE cameras SET state=?, last_error=?, last_checked_at=?, status=? WHERE id=?",
            (state, error, ts, "online" if online else "offline", cid),
        )

def _probe_stream_url(url):
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "SafeSphereCameraProbe/1.0", "Accept": "*/*", "Range": "bytes=0-1023"},
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=6) as resp:
            code = getattr(resp, "status", 200)
            ctype = (resp.headers.get("Content-Type") or "").split(";")[0].strip().lower()
            try:
                resp.read(1024)
            except Exception:
                pass
            if 200 <= code < 400:
                if ctype.startswith("text/html"):
                    return False, "The URL returned an HTML page, not a video stream."
                return True, None
            return False, f"Stream responded with HTTP {code}."
    except urllib.error.HTTPError as exc:
        if exc.code in (401, 403):
            return False, f"Stream denied access (HTTP {exc.code})."
        return False, f"Stream responded with HTTP {exc.code}."
    except Exception as exc:
        return False, f"Could not reach the stream URL: {exc}"

def _connect_camera(cid, retry=False):
    cam = _camera_row(cid)
    if cam.get("is_demo") and cam.get("state") == "demo":
        return cam
    url = (cam.get("stream_url") or "").strip()
    _set_camera_state(cid, "connecting", None, retry=retry)
    if not url:
        _set_camera_state(cid, "error", "No stream URL is configured. Add a browser-playable HTTP(S) URL and retry.")
        return _camera_row(cid)
    ok, err = _probe_stream_url(url)
    _set_camera_state(cid, "connected" if ok else "error", err)
    exec_sql(
        "INSERT INTO audit VALUES (?,?,?,?,?,?)",
        ("A-" + uuid.uuid4().hex[:8], datetime.datetime.now().isoformat(timespec="seconds"),
         "system", "camera_connect", cid, ("Connected" if ok else f"Error: {err}")),
    )
    return _camera_row(cid)

@app.get("/api/cameras/{cid}")
def get_camera(cid: str):
    return _camera_row(cid)

@app.put("/api/cameras/{cid}/source")
def set_camera_source(cid: str, body: CameraSource):
    cam = _camera_row(cid)
    url = (body.streamUrl or "").strip()
    if not url:
        exec_sql("UPDATE cameras SET stream_url=NULL, source_kind='unconfigured', is_demo=0 WHERE id=?", (cid,))
        _set_camera_state(cid, "disconnected")
        return _camera_row(cid)
    if len(url) > 1000:
        raise HTTPException(status_code=400, detail="Stream URL is too long.")
    parsed = urlparse(url)
    if parsed.scheme.lower() == "rtsp":
        raise HTTPException(
            status_code=400,
            detail="Browsers cannot play RTSP. Republish the camera as HLS or WebRTC with a gateway (for example MediaMTX) and paste that HTTP(S) URL instead.",
        )
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise HTTPException(status_code=400, detail="Enter a full http:// or https:// stream URL.")
    exec_sql("UPDATE cameras SET stream_url=?, source_kind='browser_url', is_demo=0 WHERE id=?", (url, cid))
    exec_sql("INSERT INTO audit VALUES (?,?,?,?,?,?)", ("A-" + uuid.uuid4().hex[:8], datetime.datetime.now().isoformat(timespec="seconds"), "operator", "camera_source", cid, "Camera stream URL updated"))
    return _connect_camera(cid, retry=False)

@app.post("/api/cameras/{cid}/connect")
def connect_camera(cid: str):
    return _connect_camera(cid, retry=False)

@app.post("/api/cameras/{cid}/retry")
def retry_camera(cid: str):
    return _connect_camera(cid, retry=True)

@app.post("/api/cameras/{cid}/disconnect")
def disconnect_camera(cid: str):
    _camera_row(cid)
    _set_camera_state(cid, "disconnected")
    return _camera_row(cid)

@app.post("/api/cameras/{cid}/demo")
def demo_camera(cid: str):
    _camera_row(cid)
    exec_sql("UPDATE cameras SET is_demo=1 WHERE id=?", (cid,))
    _set_camera_state(cid, "demo")
    return _camera_row(cid)

@app.get("/api/zones")
def zones(siteId: str = None):
    rows = q("SELECT * FROM zones" + (" WHERE site_id=?" if siteId else ""), (siteId,) if siteId else ())
    for r in rows:
        r["polygon"] = json.loads(r["polygon"])
    return rows

@app.get("/api/zones/compliance")
def zone_compliance():
    zones = q("SELECT * FROM zones")
    workers = q("SELECT * FROM workers")
    out = []
    for z in zones:
        ws = [w for w in workers if w["zone_id"] == z["id"]]
        present = sum(1 for w in ws if w.get("helmet") and w.get("vest"))
        missing = sum(1 for w in ws if not (w.get("helmet") and w.get("vest")))
        denom = present + missing
        score = round(100.0 * present / denom, 1) if denom else None
        out.append({
            "zoneId": z["id"],
            "zoneName": z["name"],
            "workers": len(ws),
            "present": present,
            "missing": missing,
            "uncertain": 0,
            "score": score,
            "note": "PPE compliance from facility worker records. Uncertain is not tracked for stored workers.",
        })
    return out

@app.put("/api/zones/{zid}")
def update_zone(zid: str, body: dict):
    if "status" in body: exec_sql("UPDATE zones SET status=? WHERE id=?", (body["status"], zid))
    if "polygon" in body: exec_sql("UPDATE zones SET polygon=? WHERE id=?", (json.dumps(body["polygon"]), zid))
    if "name" in body: exec_sql("UPDATE zones SET name=? WHERE id=?", (body["name"], zid))
    return one("SELECT * FROM zones WHERE id=?", (zid,))

@app.get("/api/machines")
def machines(siteId: str = None):
    if siteId:
        return q("SELECT * FROM machines WHERE site_id=?", (siteId,))
    return q("SELECT * FROM machines")

@app.get("/api/workers")
def workers(siteId: str = None):
    if siteId:
        return q("SELECT * FROM workers WHERE site_id=?", (siteId,))
    return q("SELECT * FROM workers")

@app.get("/api/users")
def users():
    return auth.list_users()

# --- events ---
@app.get("/api/events")
def events(kind: str = None, zoneId: str = None, cameraId: str = None, limit: int = 200):
    sql = "SELECT * FROM events WHERE 1=1"
    params = []
    if kind: sql += " AND kind=?"; params.append(kind)
    if zoneId: sql += " AND zone_id=?"; params.append(zoneId)
    if cameraId: sql += " AND camera_id=?"; params.append(cameraId)
    sql += " ORDER BY timestamp DESC LIMIT ?"
    params.append(limit)
    rows = q(sql, tuple(params))
    for r in rows:
        r["meta"] = json.loads(r["meta"])
    return rows

@app.post("/api/events")
async def create_event(body: dict):
    eid = "E-" + uuid.uuid4().hex[:8]
    ts = body.get("timestamp") or datetime.datetime.now().isoformat(timespec="seconds")
    exec_sql("INSERT INTO events VALUES (?,?,?,?,?,?,?,?)",
             (eid, body.get("kind","incident"), body.get("severity","medium"), body.get("cameraId","CAM-01"),
              body.get("zoneId","Z-01"), body.get("trackingId"), ts, json.dumps(body.get("meta",{}))))
    ev = one("SELECT * FROM events WHERE id=?", (eid,))
    ev["meta"] = json.loads(ev["meta"])
    await hub.broadcast({"type":"event","data":ev})
    return ev

# --- incidents ---
def _incident_public(r):
    if not r:
        return r
    r["actions"] = json.loads(r["actions"]) if r.get("actions") else []
    r["allowedNext"] = CANONICAL_NEXT.get(r.get("status") or "", [])
    return r


@app.get("/api/incidents")
def incidents(status: str = None, severity: str = None, limit: int = Query(None, ge=1, le=500)):
    sql = "SELECT * FROM incidents WHERE 1=1"
    params = []
    if status: sql += " AND status=?"; params.append(status)
    if severity: sql += " AND severity=?"; params.append(severity)
    sql += " ORDER BY timestamp DESC"
    if limit: sql += " LIMIT ?"; params.append(limit)
    return [_incident_public(r) for r in q(sql, tuple(params))]


@app.get("/api/incidents/{iid}")
def incident(iid: str):
    r = one("SELECT * FROM incidents WHERE id=?", (iid,))
    if not r:
        raise HTTPException(status_code=404, detail="Incident was not found.")
    return _incident_public(r)

class IncidentUpdate(BaseModel):
    status: str = None
    assignedTo: str = None
    note: str = None
    actor: str = "Supervisor"

@app.put("/api/incidents/{iid}")
async def update_incident(iid: str, body: IncidentUpdate):
    inc = one("SELECT * FROM incidents WHERE id=?", (iid,))
    if not inc:
        raise HTTPException(status_code=404, detail="Incident was not found.")
    actions = json.loads(inc["actions"]) if inc["actions"] else []
    now = lambda: datetime.datetime.now().isoformat(timespec="seconds")
    if body.status and body.status != inc["status"]:
        try:
            check_transition(inc["status"], body.status, body.note or "")
        except ValueError as exc:
            raise HTTPException(status_code=409, detail=str(exc))
        exec_sql("UPDATE incidents SET status=? WHERE id=?", (body.status, iid))
        actions.append({"ts": now(), "actor": body.actor, "note": f"Status changed to {body.status}"})
        exec_sql("INSERT INTO audit VALUES (?,?,?,?,?,?)", ("A-" + uuid.uuid4().hex[:8], now(), body.actor, "incident_status", iid, f"{inc['status']} -> {body.status}"))
    if body.assignedTo:
        exec_sql("UPDATE incidents SET assigned_to=? WHERE id=?", (body.assignedTo, iid))
        actions.append({"ts": now(), "actor": body.actor, "note": f"Assigned to {body.assignedTo}"})
    if body.note:
        actions.append({"ts": now(), "actor": body.actor, "note": body.note})
    exec_sql("UPDATE incidents SET actions=? WHERE id=?", (json.dumps(actions), iid))
    updated = _incident_public(one("SELECT * FROM incidents WHERE id=?", (iid,)))
    await hub.broadcast({"type": "incident", "data": updated})
    return updated

# --- alerts ---
@app.get("/api/alerts")
def alerts(acknowledged: int = None):
    if acknowledged is None:
        return q("SELECT * FROM alerts ORDER BY timestamp DESC")
    return q("SELECT * FROM alerts WHERE acknowledged=? ORDER BY timestamp DESC", (acknowledged,))

@app.put("/api/alerts/{aid}/ack")
async def ack_alert(aid: str):
    exec_sql("UPDATE alerts SET acknowledged=1 WHERE id=?", (aid,))
    await hub.broadcast({"type":"alert_ack","id":aid})
    return {"ok": True}

# --- kpis ---
@app.get("/api/kpis")
def kpis():
    incidents = q("SELECT * FROM incidents")
    events = q("SELECT * FROM events")
    workers = q("SELECT * FROM workers")
    zones = q("SELECT * FROM zones")
    open_inc = sum(1 for i in incidents if i["status"] not in ("resolved","closed"))
    crit = sum(1 for i in incidents if i["severity"]=="critical" and i["status"] not in ("resolved","closed"))
    ppe_ev = [e for e in events if e["kind"]=="ppe"]
    # compliance: workers with both ppe / total
    comp = 0
    if workers:
        comp = round(100 * sum(1 for w in workers if w["helmet"] and w["vest"]) / len(workers), 1)
    zone_viol = sum(1 for e in events if e["kind"]=="zone")
    prox = sum(1 for e in events if e["kind"]=="proximity")
    resolved = sum(1 for i in incidents if i["status"] in ("resolved","closed"))
    resolved_rate = round(100*resolved/max(1,len(incidents)),1)
    status = "critical" if crit>0 else ("attention" if open_inc>3 else "safe")
    try:
        demo_mode = json.loads((one("SELECT value FROM settings WHERE key='demo_mode'") or {}).get("value") or "true")
    except Exception:
        demo_mode = True
    return {
        "overallStatus": status,
        "activeIncidents": open_inc,
        "criticalHazards": crit,
        "workersMonitored": len(workers),
        "ppeCompliance": comp,
        "zoneViolations": zone_viol,
        "proximityWarnings": prox,
        # No acknowledgement timestamps are stored, so this value is not measured.
        "avgAckMinutes": None,
        "avgAckNote": "Not measured. Alerts store no acknowledgement timestamp.",
        "resolvedRate": resolved_rate,
        "dataOrigin": "demo_seed" if demo_mode else "live",
    }

# --- analytics ---
@app.get("/api/analytics/summary")
def analytics(rangeKey: str = Query("7d", alias="range", pattern="^(24h|7d|30d)$")):
    return analytics_summary(rangeKey)


# --- risk ---
@app.get("/api/risk")
def risk():
    return compute_risk()

@app.post("/api/risk/simulate")
def simulate(body: dict):
    base = compute_risk()
    # apply deltas
    delta = 0.0
    if body.get("ppeComplianceDelta",0) < 0:
        delta += abs(body["ppeComplianceDelta"]) * 0.6
    if body.get("machineActivityDelta",0) > 0:
        delta += body["machineActivityDelta"] * 0.4
    if body.get("repeatViolation",False):
        delta += 8
    if body.get("zoneViolationDelta",0) > 0:
        delta += body["zoneViolationDelta"] * 0.5
    new_score = min(100, round(base["overall"] + delta, 1))
    return {"base": base["overall"], "simulated": new_score, "delta": round(delta,1),
            "note": "Simulation result based on configured assumptions. Not a validated prediction."}

# --- copilot ---
@app.post("/api/copilot")
def copilot(body: dict):
    return copilot_answer(body.get("question", ""), session_id=body.get("sessionId"))

# --- cv ---
@app.get("/api/cv/capabilities")
def cv_caps():
    return capabilities()

@app.post("/api/cv/detect")
async def cv_detect(file: UploadFile = File(...)):
    data = await file.read()
    return detect_persons_image(data)

# --- settings ---
@app.get("/api/settings")
def get_settings():
    rows = q("SELECT * FROM settings")
    out = {}
    for r in rows:
        try: out[r["key"]] = json.loads(r["value"])
        except: out[r["key"]] = r["value"]
    return out

class SettingValue(BaseModel):
    value: object


@app.put("/api/settings/{key}")
def put_setting(key: str, body: SettingValue):
    if not re.match(r"^[a-z0-9_]{1,50}$", key):
        raise HTTPException(status_code=400, detail="Setting key must use lowercase letters, digits and underscores.")
    val = body.value
    v = json.dumps(val) if not isinstance(val, str) else val
    if len(v) > 4000:
        raise HTTPException(status_code=400, detail="Setting value is too large.")
    if one("SELECT 1 FROM settings WHERE key=?", (key,)):
        exec_sql("UPDATE settings SET value=? WHERE key=?", (v, key))
    else:
        exec_sql("INSERT INTO settings VALUES (?,?)", (key, v))
    exec_sql(
        "INSERT INTO audit VALUES (?,?,?,?,?,?)",
        ("A-" + uuid.uuid4().hex[:8], datetime.datetime.now().isoformat(timespec="seconds"),
         "operator", "setting_update", key, str(v)[:200]),
    )
    return {"ok": True, "key": key, "value": val}

# --- demo replay ---
@app.post("/api/demo/replay")
async def demo_replay():
    # deterministic scenario: emit a sequence of events with delays via broadcast
    async def run():
        import asyncio
        steps = [
            ("worker_detected", {"msg":"Worker T003 detected in Z-02"}),
            ("ppe_violation", {"trackingId":"T003","zone":"Z-02","camera":"CAM-02","missing":"helmet"}),
            ("zone_highlight", {"zone":"Z-02","status":"warning"}),
            ("incident_created", {"title":"PPE Violation Detected","zone":"Z-02"}),
            ("alert", {"severity":"high","title":"PPE Violation","message":"Worker without helmet in Z-02"}),
        ]
        for name, payload in steps:
            await hub.broadcast({"type":"demo", "step": name, "data": payload})
            await asyncio.sleep(1.2)
        # create real incident + event
        eid = "E-DEMO01"
        ts = datetime.datetime.now().isoformat(timespec="seconds")
        try:
            exec_sql("DELETE FROM events WHERE id=?", (eid,))
            exec_sql("INSERT INTO events VALUES (?,?,?,?,?,?,?,?)",
                     (eid,"ppe","high","CAM-02","Z-02","T003",ts,json.dumps({"missing":"helmet","confidence":0.94,"demo":True})))
        except Exception:
            pass
        iid = "INC-DEMO01"
        actions = [{"ts":ts,"actor":"system","note":"Demo event generated"}]
        try:
            exec_sql("DELETE FROM incidents WHERE id=?", (iid,))
            exec_sql("INSERT INTO incidents VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                     (iid,"ppe","high","CAM-02","Z-02","T003",ts,"PPE Violation Detected (Demo)","Worker T003 without helmet in Z-02 (demo scenario)","detected",None,None,json.dumps(actions)))
        except Exception:
            pass
        await hub.broadcast({"type":"incident","data":{"id":iid,"status":"detected","demo":True}})
    asyncio.create_task(run())
    return {"ok": True, "message": "Demo replay started"}

# --- reports ---
@app.get("/api/reports/csv")
def report_csv(kind: str = "incidents"):
    data = csv_report(kind)
    return Response(content=data, media_type="text/csv", headers={"Content-Disposition": f"attachment; filename=safesphere_{kind}.csv"})

@app.get("/api/reports/pdf")
def report_pdf(kind: str = "incidents"):
    data = pdf_report(kind)
    return Response(content=data, media_type="application/pdf", headers={"Content-Disposition": f"attachment; filename=safesphere_{kind}.pdf"})

# --- audit ---
@app.get("/api/audit")
def audit():
    return q("SELECT * FROM audit ORDER BY ts DESC LIMIT 100")

# --- websocket ---
@app.websocket("/ws/alerts")
async def ws_alerts(ws: WebSocket):
    await hub.connect(ws)
    try:
        while True:
            await ws.receive_text()
    except Exception:
        hub.disconnect(ws)

@app.websocket("/ws")
async def ws_root(ws: WebSocket):
    await hub.connect(ws)
    try:
        while True:
            await ws.receive_text()
    except Exception:
        hub.disconnect(ws)