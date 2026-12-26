import os, sqlite3, json
from contextlib import contextmanager

DB_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "safesphere.db")

def init_db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.executescript(SCHEMA)
    conn.commit()
    conn.close()

SCHEMA = """
CREATE TABLE IF NOT EXISTS facilities (id TEXT PRIMARY KEY, name TEXT, location TEXT);
CREATE TABLE IF NOT EXISTS sites (id TEXT PRIMARY KEY, facility_id TEXT, name TEXT);
CREATE TABLE IF NOT EXISTS cameras (id TEXT PRIMARY KEY, site_id TEXT, name TEXT, status TEXT);
CREATE TABLE IF NOT EXISTS zones (id TEXT PRIMARY KEY, site_id TEXT, name TEXT, kind TEXT, status TEXT, risk_score REAL, workers INTEGER, machines INTEGER, polygon TEXT);
CREATE TABLE IF NOT EXISTS machines (id TEXT PRIMARY KEY, site_id TEXT, zone_id TEXT, name TEXT, type TEXT, status TEXT);
CREATE TABLE IF NOT EXISTS workers (id TEXT PRIMARY KEY, tracking_id TEXT, site_id TEXT, zone_id TEXT, helmet INTEGER, vest INTEGER);
CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, kind TEXT, severity TEXT, camera_id TEXT, zone_id TEXT, tracking_id TEXT, timestamp TEXT, meta TEXT);
CREATE TABLE IF NOT EXISTS incidents (id TEXT PRIMARY KEY, type TEXT, severity TEXT, camera_id TEXT, zone_id TEXT, tracking_id TEXT, timestamp TEXT, title TEXT, description TEXT, status TEXT, evidence TEXT, assigned_to TEXT, actions TEXT);
CREATE TABLE IF NOT EXISTS alerts (id TEXT PRIMARY KEY, severity TEXT, title TEXT, message TEXT, timestamp TEXT, acknowledged INTEGER);
CREATE TABLE IF NOT EXISTS audit (id TEXT PRIMARY KEY, ts TEXT, actor TEXT, action TEXT, target TEXT, note TEXT);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT, role TEXT, email TEXT);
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
