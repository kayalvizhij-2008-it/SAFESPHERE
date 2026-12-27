"""End-to-end API smoke test.

Usage:
    python scripts/smoke_test.py --base http://127.0.0.1:8000
    python scripts/smoke_test.py --base https://safesphere-api.onrender.com

Checks health, login, protected routes, analytics, reports, copilot and runs a
real video analysis session on the first demo library clip.
"""
import argparse
import json
import sys
import time
import urllib.error
import urllib.request

DEFAULT_EMAIL = "ravi@safesphere.ai"
DEFAULT_PASSWORD = "SafeSphere@2026"


def request(base, path, method="GET", body=None, token=None, raw=False):
    url = base.rstrip("/") + path
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {"Accept": "application/json"}
    if data is not None:
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=60) as resp:
        payload = resp.read()
        if raw:
            return resp.status, payload, dict(resp.headers)
        return resp.status, json.loads(payload.decode("utf-8")) if payload else None


def check(label, condition, detail=""):
    print(("PASS " if condition else "FAIL ") + label + (f" - {detail}" if detail else ""))
    if not condition:
        raise SystemExit(1)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="http://127.0.0.1:8000")
    parser.add_argument("--email", default=DEFAULT_EMAIL)
    parser.add_argument("--password", default=DEFAULT_PASSWORD)
    parser.add_argument("--skip-video", action="store_true")
    args = parser.parse_args()
    base = args.base

    status, health = request(base, "/api/health")
    check("health", status == 200 and health.get("status") == "ok", f"database={health.get('database')}")

    try:
        request(base, "/api/kpis")
        check("unauthenticated request is rejected", False)
    except urllib.error.HTTPError as exc:
        check("unauthenticated request is rejected", exc.code == 401)

    status, login = request(base, "/api/auth/login", "POST", {"email": args.email, "password": args.password})
    token = login["token"]
    check("login", status == 200 and bool(token), login["user"]["role"])

    status, kpis = request(base, "/api/kpis", token=token)
    check("kpis", status == 200 and "dataOrigin" in kpis, f"origin={kpis['dataOrigin']} workers={kpis['workersMonitored']}")

    status, summary = request(base, "/api/analytics/summary?range=7d", token=token)
    check("analytics summary", status == 200 and len(summary["buckets"]) == 7, f"events={summary['totals']['events']}")

    status, copilot = request(base, "/api/copilot", "POST", {"question": "Which zone has the highest risk?"}, token=token)
    check("copilot", status == 200 and "Highest risk zone" in copilot["answer"])

    status, csv_body, headers = request(base, "/api/reports/csv?kind=incidents", token=token, raw=True)
    header_map = {k.lower(): v for k, v in headers.items()}
    check("csv report", status == 200 and "text/csv" in header_map.get("content-type", "") and csv_body.startswith(b"id,type,severity"))

    status, caps = request(base, "/api/video-analysis/capabilities", token=token)
    check("video capabilities", status == 200, f"person={caps['personDetection']['available']} ppe={caps['ppeDetection']['available']}")

    if args.skip_video:
        print("Smoke test passed (video analysis skipped).")
        return

    status, clips = request(base, "/api/video-analysis/library", token=token)
    check("demo library", status == 200 and len(clips) > 0, f"{len(clips)} clip(s)")

    status, session = request(base, f"/api/video-analysis/library/{clips[0]['id']}/import", "POST", token=token)
    sid = session["id"]
    check("import library clip", status == 200 and sid, sid)

    status, session = request(base, f"/api/video-analysis/sessions/{sid}/start", "POST", token=token)
    check("start analysis", status == 200, session.get("status", ""))

    deadline = time.time() + 420  # free-tier CPUs can take ~5 min for one clip
    session = {}
    while time.time() < deadline:
        status, session = request(base, f"/api/video-analysis/sessions/{sid}", token=token)
        if session.get("status") in ("completed", "failed"):
            break
        time.sleep(3)
    check("analysis completed", session.get("status") == "completed",
          f"status={session.get('status')} stage={session.get('stageLabel')} progress={session.get('progress')} error={session.get('error')}")
    summary_data = session.get("summary") or {}
    print(f"      frames={summary_data.get('framesSampled')} workers={summary_data.get('workersDetected')} "
          f"findings={len(session.get('events') or [])} risk={(session.get('risk') or {}).get('score')} ({(session.get('risk') or {}).get('category')})")

    status, media, headers = request(base, f"/api/video-analysis/sessions/{sid}/media?token={token}", raw=True)
    check("session media", status == 200 and len(media) > 1000, f"{len(media)} bytes")

    status, report, headers = request(base, f"/api/video-analysis/sessions/{sid}/report?format=pdf", token=token, raw=True)
    check("pdf report", status == 200 and report[:4] == b"%PDF", f"{len(report)} bytes")

    request(base, f"/api/video-analysis/sessions/{sid}", "DELETE", token=token)
    print("Smoke test passed.")


if __name__ == "__main__":
    try:
        main()
    except urllib.error.HTTPError as exc:
        print(f"HTTP {exc.code}: {exc.read().decode('utf-8', 'replace')[:400]}")
        sys.exit(1)
