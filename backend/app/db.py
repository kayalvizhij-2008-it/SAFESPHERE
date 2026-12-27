import os, sqlite3, json
from contextlib import contextmanager

DB_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "safesphere.db")

def init_db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.executescript(SCHEMA)
    # Lightweight migrations that keep existing databases and data intact.
    for table, column, ddl in [
        ("cameras", "stream_url", "TEXT"),
        ("cameras", "source_kind", "TEXT DEFAULT 'unconfigured'"),
        ("cameras", "state", "TEXT DEFAULT 'disconnected'"),
        ("cameras", "is_demo", "INTEGER DEFAULT 0"),
        ("cameras", "last_error", "TEXT"),
        ("cameras", "retry_count", "INTEGER DEFAULT 0"),
        ("cameras", "last_checked_at", "TEXT"),
        ("video_events", "class_name", "TEXT"),
        ("video_events", "box", "TEXT"),
        ("video_events", "detection_status", "TEXT"),
    ]:
        cols = {row[1] for row in conn.execute(f"PRAGMA table_info({table})").fetchall()}
        if column not in cols:
            conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}")
    conn.commit()
    conn.close()

SCHEMA = """
CREATE TABLE IF NOT EXISTS facilities (id TEXT PRIMARY KEY, name TEXT, location TEXT);
CREATE TABLE IF NOT EXISTS sites (id TEXT PRIMARY KEY, facility_id TEXT, name TEXT);
CREATE TABLE IF NOT EXISTS cameras (id TEXT PRIMARY KEY, site_id TEXT, name TEXT, status TEXT, stream_url TEXT, source_kind TEXT DEFAULT 'unconfigured', state TEXT DEFAULT 'disconnected', is_demo INTEGER DEFAULT 0, last_error TEXT, retry_count INTEGER DEFAULT 0, last_checked_at TEXT);
CREATE TABLE IF NOT EXISTS zones (id TEXT PRIMARY KEY, site_id TEXT, name TEXT, kind TEXT, status TEXT, risk_score REAL, workers INTEGER, machines INTEGER, polygon TEXT);
CREATE TABLE IF NOT EXISTS machines (id TEXT PRIMARY KEY, site_id TEXT, zone_id TEXT, name TEXT, type TEXT, status TEXT);
CREATE TABLE IF NOT EXISTS workers (id TEXT PRIMARY KEY, tracking_id TEXT, site_id TEXT, zone_id TEXT, helmet INTEGER, vest INTEGER);
CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, kind TEXT, severity TEXT, camera_id TEXT, zone_id TEXT, tracking_id TEXT, timestamp TEXT, meta TEXT);
CREATE TABLE IF NOT EXISTS incidents (id TEXT PRIMARY KEY, type TEXT, severity TEXT, camera_id TEXT, zone_id TEXT, tracking_id TEXT, timestamp TEXT, title TEXT, description TEXT, status TEXT, evidence TEXT, assigned_to TEXT, actions TEXT);
CREATE TABLE IF NOT EXISTS alerts (id TEXT PRIMARY KEY, severity TEXT, title TEXT, message TEXT, timestamp TEXT, acknowledged INTEGER);
CREATE TABLE IF NOT EXISTS audit (id TEXT PRIMARY KEY, ts TEXT, actor TEXT, action TEXT, target TEXT, note TEXT);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT, role TEXT, email TEXT);
CREATE TABLE IF NOT EXISTS video_sessions (
  id TEXT PRIMARY KEY, title TEXT, filename TEXT, source TEXT, source_ref TEXT,
  mime TEXT, size_bytes INTEGER, sha256 TEXT, duration REAL, width INTEGER, height INTEGER, fps REAL,
  status TEXT, progress INTEGER DEFAULT 0, stage TEXT, stage_label TEXT, error TEXT,
  created_at TEXT, started_at TEXT, completed_at TEXT,
  meta TEXT, summary TEXT, risk TEXT
);
CREATE TABLE IF NOT EXISTS video_events (
  id TEXT PRIMARY KEY, session_id TEXT, kind TEXT, title TEXT, severity TEXT,
  risk_score REAL, risk_category TEXT, confidence REAL, method TEXT,
  frame_index INTEGER, frame_time REAL, start_time REAL, end_time REAL,
  tracking_ids TEXT, evidence_frame TEXT, explanation TEXT, factors TEXT, recommendation TEXT,
  review_status TEXT DEFAULT 'unreviewed', review_note TEXT, reviewed_at TEXT, created_at TEXT,
  class_name TEXT, box TEXT, detection_status TEXT
);
CREATE INDEX IF NOT EXISTS idx_video_events_session ON video_events(session_id);
CREATE TABLE IF NOT EXISTS video_detections (
  id TEXT PRIMARY KEY, session_id TEXT, frame_index INTEGER, timestamp REAL,
  class_name TEXT, confidence REAL, box TEXT, track_id TEXT, status TEXT,
  evidence_frame TEXT, created_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_video_detections_session ON video_detections(session_id);
"""

@contextmanager
def conn():
    c = sqlite3.connect(DB_PATH)
    c.row_factory = sqlite3.Row
    try:
        yield c
        c.commit()
    finally:
        c.close()

def q(sql, params=()):
    with conn() as c:
        return [dict(r) for r in c.execute(sql, params).fetchall()]

def exec_sql(sql, params=()):
    with conn() as c:
        c.execute(sql, params)
        return c.total_changes

def one(sql, params=()):
    with conn() as c:
        r = c.execute(sql, params).fetchone()
        return dict(r) if r else None
