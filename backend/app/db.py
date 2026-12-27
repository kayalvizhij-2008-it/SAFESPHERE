"""Database access layer.

Uses SQLite for local development and PostgreSQL when DATABASE_URL is set
(for example on Render). Both backends share the same schema and query helpers:
q(), one(), exec_sql().
"""
import os
import sqlite3
import threading
from contextlib import contextmanager

DATABASE_URL = (os.environ.get("DATABASE_URL") or "").strip()
IS_POSTGRES = DATABASE_URL.startswith(("postgres://", "postgresql://"))
DB_PATH = os.environ.get("SAFESPHERE_DB_PATH") or os.path.join(
    os.path.dirname(os.path.dirname(__file__)), "data", "safesphere.db"
)

TABLES = [
    "CREATE TABLE IF NOT EXISTS facilities (id TEXT PRIMARY KEY, name TEXT, location TEXT)",
    "CREATE TABLE IF NOT EXISTS sites (id TEXT PRIMARY KEY, facility_id TEXT, name TEXT)",
    """CREATE TABLE IF NOT EXISTS cameras (
        id TEXT PRIMARY KEY, site_id TEXT, name TEXT, status TEXT, stream_url TEXT,
        source_kind TEXT DEFAULT 'unconfigured', state TEXT DEFAULT 'disconnected',
        is_demo INTEGER DEFAULT 0, last_error TEXT, retry_count INTEGER DEFAULT 0,
        last_checked_at TEXT
    )""",
    """CREATE TABLE IF NOT EXISTS zones (
        id TEXT PRIMARY KEY, site_id TEXT, name TEXT, kind TEXT, status TEXT,
        risk_score REAL, workers INTEGER, machines INTEGER, polygon TEXT
    )""",
    "CREATE TABLE IF NOT EXISTS machines (id TEXT PRIMARY KEY, site_id TEXT, zone_id TEXT, name TEXT, type TEXT, status TEXT)",
    "CREATE TABLE IF NOT EXISTS workers (id TEXT PRIMARY KEY, tracking_id TEXT, site_id TEXT, zone_id TEXT, helmet INTEGER, vest INTEGER)",
    "CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, kind TEXT, severity TEXT, camera_id TEXT, zone_id TEXT, tracking_id TEXT, timestamp TEXT, meta TEXT)",
    """CREATE TABLE IF NOT EXISTS incidents (
        id TEXT PRIMARY KEY, type TEXT, severity TEXT, camera_id TEXT, zone_id TEXT,
        tracking_id TEXT, timestamp TEXT, title TEXT, description TEXT, status TEXT,
        evidence TEXT, assigned_to TEXT, actions TEXT
    )""",
    "CREATE TABLE IF NOT EXISTS alerts (id TEXT PRIMARY KEY, severity TEXT, title TEXT, message TEXT, timestamp TEXT, acknowledged INTEGER)",
    "CREATE TABLE IF NOT EXISTS audit (id TEXT PRIMARY KEY, ts TEXT, actor TEXT, action TEXT, target TEXT, note TEXT)",
    "CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)",
    "CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT, role TEXT, email TEXT, password_hash TEXT)",
    """CREATE TABLE IF NOT EXISTS video_sessions (
        id TEXT PRIMARY KEY, title TEXT, filename TEXT, source TEXT, source_ref TEXT,
        mime TEXT, size_bytes INTEGER, sha256 TEXT, duration REAL, width INTEGER, height INTEGER, fps REAL,
        status TEXT, progress INTEGER DEFAULT 0, stage TEXT, stage_label TEXT, error TEXT,
        created_at TEXT, started_at TEXT, completed_at TEXT,
        meta TEXT, summary TEXT, risk TEXT
    )""",
    """CREATE TABLE IF NOT EXISTS video_events (
        id TEXT PRIMARY KEY, session_id TEXT, kind TEXT, title TEXT, severity TEXT,
        risk_score REAL, risk_category TEXT, confidence REAL, method TEXT,
        frame_index INTEGER, frame_time REAL, start_time REAL, end_time REAL,
        tracking_ids TEXT, evidence_frame TEXT, explanation TEXT, factors TEXT, recommendation TEXT,
        review_status TEXT DEFAULT 'unreviewed', review_note TEXT, reviewed_at TEXT, created_at TEXT,
        class_name TEXT, box TEXT, detection_status TEXT
    )""",
    """CREATE TABLE IF NOT EXISTS video_detections (
        id TEXT PRIMARY KEY, session_id TEXT, frame_index INTEGER, timestamp REAL,
        class_name TEXT, confidence REAL, box TEXT, track_id TEXT, status TEXT,
        evidence_frame TEXT, created_at TEXT
    )""",
]

INDEXES = [
    "CREATE INDEX IF NOT EXISTS idx_video_events_session ON video_events(session_id)",
    "CREATE INDEX IF NOT EXISTS idx_video_detections_session ON video_detections(session_id)",
    "CREATE INDEX IF NOT EXISTS idx_events_timestamp ON events(timestamp)",
    "CREATE INDEX IF NOT EXISTS idx_incidents_timestamp ON incidents(timestamp)",
]

SCHEMA = ";\n".join(TABLES + INDEXES) + ";"

# Lightweight migrations that keep existing databases and data intact.
MIGRATIONS = [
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
    ("users", "password_hash", "TEXT"),
]

# Legacy incident status names used by earlier builds.
STATUS_MIGRATION = (
    "UPDATE incidents SET status = CASE status "
    "WHEN 'open' THEN 'detected' "
    "WHEN 'reviewed' THEN 'acknowledged' "
    "WHEN 'assigned' THEN 'investigating' "
    "ELSE status END "
    "WHERE status IN ('open', 'reviewed', 'assigned')"
)


_pg_pool = None
_pg_pool_lock = threading.Lock()


def _pg_connect():
    """Direct connection, used for schema setup."""
    import psycopg2
    import psycopg2.extras
    return psycopg2.connect(DATABASE_URL, cursor_factory=psycopg2.extras.RealDictCursor, connect_timeout=15)


def _get_pool():
    """Lazily create a small connection pool so remote Postgres stays fast."""
    global _pg_pool
    if _pg_pool is None:
        with _pg_pool_lock:
            if _pg_pool is None:
                import psycopg2.extras
                from psycopg2.pool import ThreadedConnectionPool

                _pg_pool = ThreadedConnectionPool(
                    1, 8, dsn=DATABASE_URL, cursor_factory=psycopg2.extras.RealDictCursor, connect_timeout=15
                )
    return _pg_pool


def _pg_run(sql, params, fetch):
    pool = _get_pool()
    c = pool.getconn()
    try:
        with c.cursor() as cur:
            cur.execute(_sql(sql), params)
            if fetch == "all":
                out = [dict(r) for r in cur.fetchall()]
            elif fetch == "one":
                r = cur.fetchone()
                out = dict(r) if r else None
            else:
                out = cur.rowcount
        c.commit()
        return out
    except Exception:
        try:
            c.rollback()
        except Exception:
            pass
        raise
    finally:
        pool.putconn(c)


def _sql(sql):
    """Convert qmark placeholders to psycopg format when needed."""
    return sql.replace("?", "%s") if IS_POSTGRES else sql


def init_db():
    if IS_POSTGRES:
        conn = _pg_connect()
        try:
            conn.autocommit = True
            with conn.cursor() as cur:
                # One round trip for the schema and one for all migrations.
                cur.execute(";\n".join(TABLES + INDEXES) + ";")
                alters = [f"ALTER TABLE {t} ADD COLUMN IF NOT EXISTS {c} {d}" for t, c, d in MIGRATIONS]
                alters.append(STATUS_MIGRATION)
                cur.execute(";\n".join(alters) + ";")
        finally:
            conn.close()
        return

    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    try:
        conn.executescript(SCHEMA)
        for table, column, ddl in MIGRATIONS:
            cols = {row[1] for row in conn.execute(f"PRAGMA table_info({table})").fetchall()}
            if column not in cols:
                conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}")
        conn.execute(STATUS_MIGRATION)
        conn.commit()
    finally:
        conn.close()


@contextmanager
def conn():
    """SQLite connection context manager (kept for backwards compatibility)."""
    c = sqlite3.connect(DB_PATH)
    c.row_factory = sqlite3.Row
    try:
        yield c
        c.commit()
    finally:
        c.close()


def q(sql, params=()):
    if IS_POSTGRES:
        return _pg_run(sql, params, "all")
    with conn() as c:
        return [dict(r) for r in c.execute(sql, params).fetchall()]


def exec_sql(sql, params=()):
    if IS_POSTGRES:
        return _pg_run(sql, params, "none")
    with conn() as c:
        c.execute(sql, params)
        return c.total_changes


def one(sql, params=()):
    if IS_POSTGRES:
        return _pg_run(sql, params, "one")
    with conn() as c:
        r = c.execute(sql, params).fetchone()
        return dict(r) if r else None


def insert_rows(table, columns, rows):
    """Bulk insert many rows with one round trip per page (fast on remote Postgres)."""
    if not rows:
        return 0
    sql = f"INSERT INTO {table} ({', '.join(columns)}) VALUES ({', '.join(['?'] * len(columns))})"
    if IS_POSTGRES:
        from psycopg2.extras import execute_batch

        pool = _get_pool()
        c = pool.getconn()
        try:
            with c.cursor() as cur:
                execute_batch(cur, _sql(sql), rows, page_size=250)
            c.commit()
            return len(rows)
        except Exception:
            try:
                c.rollback()
            except Exception:
                pass
            raise
        finally:
            pool.putconn(c)
    with conn() as c:
        c.executemany(sql, rows)
        return len(rows)
