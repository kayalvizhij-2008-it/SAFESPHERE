"""Seed demonstration records.

All rows created here are demonstration data. The UI marks them as demo data
while the demo_mode setting is true. Rows are generated in memory and inserted
in bulk so startup stays fast on remote PostgreSQL.
"""
import random, json, datetime
from app.db import exec_sql, q, insert_rows
from app.auth import hash_password, DEMO_PASSWORD, DEFAULT_USERS

random.seed(42)

FAC = "FAC-01"
SITE = "SITE-01"


def now_iso(dt):
    return dt.isoformat(timespec="seconds")


def _actions_for(status, ts):
    """Build a traceable action history that matches the incident workflow."""
    t0 = datetime.datetime.fromisoformat(ts)
    steps = []
    if status in ("acknowledged", "investigating", "resolved", "closed"):
        steps.append({"ts": now_iso(t0 + datetime.timedelta(minutes=3)), "actor": "Ravi Kumar", "note": "Incident acknowledged"})
    if status in ("investigating", "resolved", "closed"):
        steps.append({"ts": now_iso(t0 + datetime.timedelta(minutes=12)), "actor": "Priya Sharma", "note": "Assigned for investigation"})
    if status in ("resolved", "closed"):
        steps.append({"ts": now_iso(t0 + datetime.timedelta(hours=2)), "actor": "Ravi Kumar", "note": "Corrective action completed and checked"})
    if status == "closed":
        steps.append({"ts": now_iso(t0 + datetime.timedelta(hours=3)), "actor": "Arjun Mehta", "note": "Closed after verification"})
    return steps


def seed_all(reset=False):
    if reset:
        for t in ["facilities", "sites", "cameras", "zones", "machines", "workers", "events", "incidents", "alerts", "audit", "settings", "users"]:
            exec_sql(f"DELETE FROM {t}")
    if q("SELECT 1 FROM facilities"):
        return "already seeded"

    insert_rows("facilities", ["id", "name", "location"], [(FAC, "Aurora Manufacturing Plant", "Chennai, India")])
    insert_rows("sites", ["id", "facility_id", "name"], [(SITE, FAC, "Main Production Floor")])

    cams = [("CAM-01", "Assembly Camera"), ("CAM-02", "Welding Bay Camera"), ("CAM-03", "Restricted Zone Camera"), ("CAM-04", "Loading Dock Camera")]
    insert_rows("cameras", ["id", "site_id", "name", "status"], [(cid, SITE, name, "online") for cid, name in cams])

    zones = [
        ("Z-01", "Assembly Line A", "production", "normal", 12, 3, [[5, 5], [45, 5], [45, 45], [5, 45]]),
        ("Z-02", "Welding Bay", "production", "warning", 8, 2, [[50, 5], [95, 5], [95, 45], [50, 45]]),
        ("Z-03", "Restricted Storage", "restricted", "critical", 2, 1, [[5, 50], [45, 50], [45, 95], [5, 95]]),
        ("Z-04", "Machine Operating Zone", "machine", "warning", 6, 4, [[50, 50], [95, 50], [95, 95], [50, 95]]),
        ("Z-05", "Loading Dock", "logistics", "normal", 10, 1, [[20, 20], [80, 20], [80, 80], [20, 80]]),
        ("Z-06", "Packaging Area", "production", "normal", 7, 2, [[10, 10], [90, 10], [90, 90], [10, 90]]),
    ]
    insert_rows(
        "zones", ["id", "site_id", "name", "kind", "status", "risk_score", "workers", "machines", "polygon"],
        [(zid, SITE, name, kind, status, round(random.uniform(10, 75), 1), w, m, json.dumps(poly)) for zid, name, kind, status, w, m, poly in zones],
    )

    machines = [
        ("M-01", "CNC Mill Alpha", "cnc", "running", "Z-02"),
        ("M-02", "Robotic Arm R-7", "robot", "running", "Z-04"),
        ("M-03", "Conveyor Belt C-3", "conveyor", "running", "Z-01"),
        ("M-04", "Press Machine P-2", "press", "idle", "Z-04"),
        ("M-05", "Forklift F-1", "vehicle", "maintenance", "Z-05"),
    ]
    insert_rows("machines", ["id", "site_id", "zone_id", "name", "type", "status"], [(mid, SITE, zid, name, typ, status) for mid, name, typ, status, zid in machines])

    worker_rows = []
    for i in range(1, 13):
        z = random.choice(["Z-01", "Z-02", "Z-04", "Z-05", "Z-06"])
        worker_rows.append((f"W-{i:03d}", f"T{i:03d}", SITE, z, 1 if random.random() > 0.15 else 0, 1 if random.random() > 0.1 else 0))
    insert_rows("workers", ["id", "tracking_id", "site_id", "zone_id", "helmet", "vest"], worker_rows)

    insert_rows(
        "users", ["id", "name", "role", "email", "password_hash"],
        [(uid, name, role, email, hash_password(DEMO_PASSWORD)) for uid, name, role, email in DEFAULT_USERS],
    )

    base = datetime.datetime.now() - datetime.timedelta(days=14)
    event_rows = []
    ev_count = 0
    for d in range(14):
        for _ in range(random.randint(8, 16)):
            dt = base + datetime.timedelta(days=d, hours=random.randint(6, 22), minutes=random.randint(0, 59), seconds=random.randint(0, 59))
            kind = random.choices(["ppe", "zone", "proximity"], weights=[0.5, 0.3, 0.2])[0]
            sev = random.choices(["low", "medium", "high", "critical"], weights=[0.4, 0.35, 0.2, 0.05])[0]
            cam = random.choice(cams)[0]
            zone = random.choice(["Z-01", "Z-02", "Z-03", "Z-04", "Z-05", "Z-06"])
            tid = f"T{random.randint(1, 12):03d}"
            if kind == "ppe":
                meta = {"missing": random.choice(["helmet", "vest", "both"]), "confidence": round(random.uniform(0.72, 0.97), 2)}
            elif kind == "zone":
                meta = {"zoneName": zone, "durationSec": random.randint(5, 120)}
            else:
                meta = {"machine": random.choice(["M-01", "M-02", "M-03", "M-04"]), "distance": round(random.uniform(0.4, 2.5), 2), "unit": "m (est)"}
            eid = f"E-{ev_count:05d}"
            ev_count += 1
            event_rows.append((eid, kind, sev, cam, zone, tid, now_iso(dt), json.dumps(meta)))
    insert_rows("events", ["id", "kind", "severity", "camera_id", "zone_id", "tracking_id", "timestamp", "meta"], event_rows)

    recent_events = sorted(event_rows, key=lambda r: r[6], reverse=True)[:60]
    incident_rows = []
    alert_rows = []
    cycle = ["detected", "acknowledged", "investigating", "detected", "resolved", "investigating", "acknowledged", "closed"]
    for idx, e in enumerate(recent_events[:25]):
        _eid, kind, sev, cam, zone, tid, ts, _meta = e
        title = {"ppe": "PPE Violation Detected", "zone": "Restricted Zone Entry", "proximity": "Machine Proximity Warning"}[kind]
        status = random.choice(cycle)
        actions = _actions_for(status, ts)
        description = f"{title} at {zone} via {cam}"
        iid = f"INC-{idx:04d}"
        incident_rows.append((
            iid, kind, sev, cam, zone, tid, ts, title, description, status, None,
            None if status == "detected" else "U-01", json.dumps(actions),
        ))
        if sev in ("high", "critical") and len(alert_rows) < 15:
            alert_rows.append((f"ALT-{len(alert_rows):04d}", sev, title, description, ts, 0 if status == "detected" else 1))
    insert_rows(
        "incidents",
        ["id", "type", "severity", "camera_id", "zone_id", "tracking_id", "timestamp", "title", "description", "status", "evidence", "assigned_to", "actions"],
        incident_rows,
    )
    insert_rows("alerts", ["id", "severity", "title", "message", "timestamp", "acknowledged"], alert_rows)

    defaults = {
        "ppe_policy": json.dumps({"helmet": True, "vest": True}),
        "proximity_threshold_m": "1.5",
        "risk_weights": json.dumps({"severity": 0.35, "likelihood": 0.25, "exposure": 0.2, "persistence": 0.2}),
        "demo_mode": "true",
        "ppe_persistence_seconds": "15",
    }
    insert_rows("settings", ["key", "value"], list(defaults.items()))
    insert_rows(
        "audit", ["id", "ts", "actor", "action", "target", "note"],
        [("A-0001", now_iso(datetime.datetime.now()), "system", "seed", "database", "Demo data seeded")],
    )

    return "seeded"
