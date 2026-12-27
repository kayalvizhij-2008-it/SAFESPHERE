"""API and persistence tests against an isolated temporary SQLite database."""
import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

pytest.importorskip("httpx")
from fastapi.testclient import TestClient  # noqa: E402

from app import auth  # noqa: E402
from app.workflow import check_transition  # noqa: E402


@pytest.fixture()
def client(tmp_path, monkeypatch):
    import app.db as dbmod

    monkeypatch.setattr(dbmod, "DB_PATH", str(tmp_path / "safesphere-test.db"))
    monkeypatch.setattr(dbmod, "DATABASE_URL", "")
    monkeypatch.setattr(dbmod, "IS_POSTGRES", False)
    from app.main import app

    with TestClient(app) as c:
        yield c


def login(client, email="ravi@safesphere.ai", password=None):
    res = client.post("/api/auth/login", json={"email": email, "password": password or auth.DEMO_PASSWORD})
    assert res.status_code == 200, res.text
    return {"Authorization": "Bearer " + res.json()["token"]}


def test_password_hash_and_token_roundtrip():
    stored = auth.hash_password("secret-123")
    assert stored.startswith("pbkdf2_sha256$")
    assert auth.verify_password("secret-123", stored)
    assert not auth.verify_password("wrong", stored)
    token, exp = auth.make_token({"id": "U-01", "email": "a@b.c", "role": "safety_officer", "name": "A"})
    payload = auth.decode_token(token)
    assert payload["id"] == "U-01" and exp > 0
    assert auth.decode_token(token + "x") is None


def test_health_is_public(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["authRequired"] is True


def test_protected_routes_require_token(client):
    assert client.get("/api/kpis").status_code == 401
    assert client.post("/api/copilot", json={"question": "hi"}).status_code == 401
    assert client.get("/api/video-analysis/sessions").status_code == 401


def test_login_rejects_bad_password_and_returns_safe_user(client):
    bad = client.post("/api/auth/login", json={"email": "ravi@safesphere.ai", "password": "nope"})
    assert bad.status_code == 401
    headers = login(client)
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["email"] == "ravi@safesphere.ai"
    users = client.get("/api/users", headers=headers).json()
    assert users and all("password_hash" not in u for u in users)


def test_seeded_dashboard_data_is_available(client):
    headers = login(client)
    kpis = client.get("/api/kpis", headers=headers)
    assert kpis.status_code == 200
    body = kpis.json()
    assert body["dataOrigin"] == "demo_seed"
    assert body["workersMonitored"] > 0
    assert len(client.get("/api/zones", headers=headers).json()) == 6
    assert len(client.get("/api/incidents", headers=headers).json()) > 0


def test_analytics_summary_is_computed_per_range(client):
    headers = login(client)
    for rng, expected in (("24h", 8), ("7d", 7), ("30d", 30)):
        res = client.get(f"/api/analytics/summary?range={rng}", headers=headers)
        assert res.status_code == 200
        data = res.json()
        assert data["range"] == rng
        assert len(data["buckets"]) == expected
        assert data["dataOrigin"] == "demo_seed"
        assert data["response"] is None
        assert "Not measured" in data["responseNote"]
    bad = client.get("/api/analytics/summary?range=99y", headers=headers)
    assert bad.status_code == 422


def test_incident_workflow_enforced(client):
    headers = login(client)
    rows = client.get("/api/incidents?limit=500", headers=headers).json()
    by_status = {r["status"]: r for r in rows}
    assert "closed" in by_status
    closed = by_status["closed"]
    assert closed["allowedNext"] == []
    res = client.put(f"/api/incidents/{closed['id']}", json={"status": "acknowledged", "note": "x"}, headers=headers)
    assert res.status_code == 409

    detected = by_status.get("detected")
    if detected:
        # Cannot jump straight to resolved.
        res = client.put(f"/api/incidents/{detected['id']}", json={"status": "resolved", "note": "fixed"}, headers=headers)
        assert res.status_code == 409
        res = client.put(f"/api/incidents/{detected['id']}", json={"status": "acknowledged", "actor": "Test"}, headers=headers)
        assert res.status_code == 200
        assert res.json()["status"] == "acknowledged"
        assert res.json()["allowedNext"] == ["investigating"]
        # Note is appended and persisted.
        res = client.put(f"/api/incidents/{detected['id']}", json={"note": "Checked camera record", "actor": "Test"}, headers=headers)
        assert res.status_code == 200
        assert any(a["note"] == "Checked camera record" for a in res.json()["actions"])
        again = client.get(f"/api/incidents/{detected['id']}", headers=headers).json()
        assert again["status"] == "acknowledged"

    assert client.get("/api/incidents/DOES-NOT-EXIST", headers=headers).status_code == 404


def test_canonical_workflow_transitions():
    check_transition("detected", "acknowledged", "")
    check_transition("acknowledged", "investigating", "")
    check_transition("investigating", "resolved", "fixed")
    check_transition("resolved", "closed", "")
    with pytest.raises(ValueError):
        check_transition("investigating", "resolved", "  ")


def test_settings_validation_and_persistence(client):
    headers = login(client)
    bad = client.put("/api/settings/Bad Key!", json={"value": "x"}, headers=headers)
    assert bad.status_code == 400
    res = client.put("/api/settings/ppe_persistence_seconds", json={"value": 20}, headers=headers)
    assert res.status_code == 200
    settings = client.get("/api/settings", headers=headers).json()
    assert settings["ppe_persistence_seconds"] == 20
    audit = client.get("/api/audit", headers=headers).json()
    assert any(a["action"] == "setting_update" and a["target"] == "ppe_persistence_seconds" for a in audit)


def test_reports_and_capabilities(client):
    headers = login(client)
    csv_res = client.get("/api/reports/csv?kind=incidents", headers=headers)
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res.headers["content-type"]
    assert csv_res.text.splitlines()[0].startswith("id,type,severity")
    pdf_res = client.get("/api/reports/pdf?kind=zones", headers=headers)
    assert pdf_res.status_code == 200 and pdf_res.content[:4] == b"%PDF"
    caps = client.get("/api/cv/capabilities", headers=headers).json()
    assert "person_detection" in caps and "ppe_detection" in caps
    vcaps = client.get("/api/video-analysis/capabilities", headers=headers).json()
    assert "personDetection" in vcaps


def test_copilot_uses_stored_records(client):
    headers = login(client)
    res = client.post("/api/copilot", json={"question": "Which zone has the highest risk?"}, headers=headers)
    assert res.status_code == 200
    body = res.json()
    assert "Highest risk zone" in body["answer"]
    assert body["evidence"]
