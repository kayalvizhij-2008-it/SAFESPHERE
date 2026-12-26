"""Rule-based SafeSphere assistant.

Answers come from stored records only. When a video analysis session is active
(Video Analysis Mode), questions are answered from that session's results.
No language model is called and no values are invented.
"""
import json
from collections import Counter

from app.db import q, one


def _fmt_time(seconds):
    try:
        s = float(seconds or 0)
    except Exception:
        s = 0.0
    return f"{int(s // 60)}:{s % 60:04.1f}"


def _video_answer(question, sid):
    row = one("SELECT * FROM video_sessions WHERE id=?", (sid,))
    if not row:
        return {
            "answer": f"Analysis session {sid} was not found. It may have been deleted.",
            "evidence": [],
            "source": "video_analysis",
            "sessionId": sid,
        }
    base = {"source": "video_analysis", "sessionId": sid}
    if row["status"] != "completed":
        label = row["stage_label"] or row["status"]
        return {
            **base,
            "answer": (
                f"Analysis session {row['title']} is not complete yet. Status: {label} "
                f"({row['progress'] or 0}%). Ask again when it finishes."
            ),
            "evidence": [],
        }
    try:
        from app import video_analysis

        session = video_analysis._session_results(sid)
    except Exception:
        session = {**row, "events": []}
    summary = session.get("summary") or {}
    risk = session.get("risk") or {}
    events = session.get("events") or []
    ql = (question or "").lower()

    def ev_ref(ev):
        return {
            "type": "video_event",
            "id": ev["id"],
            "time": ev["startTime"],
            "label": ev["title"],
            "severity": ev["severity"],
            "evidenceUrl": ev.get("evidenceUrl"),
        }

    if any(k in ql for k in ("ppe", "helmet", "vest", "glove", "goggle", "protective")):
        return {
            **base,
            "answer": (
                "PPE compliance is not measured in this analysis. No trained PPE model is installed, so the engine cannot tell "
                f"whether workers wore helmets, vests or gloves. The person detector counted {summary.get('workersDetected', 0)} worker(s) "
                f"across {summary.get('framesSampled', 0)} sampled frames. To check PPE, review the clip yourself or install a licensed PPE model."
            ),
            "evidence": [ev_ref(e) for e in events[:3]],
        }
    if any(k in ql for k in ("fall", "fell", "bending", "collapse", "slip", "trip")):
        found = [e for e in events if e["kind"] == "hazard"]
        if not found:
            return {
                **base,
                "answer": (
                    "No possible fall or bending was flagged. The engine looks for a tracked worker who was upright in at least two samples "
                    "and then has a wide body box. A clear result does not prove no fall happened."
                ),
                "evidence": [],
            }
        parts = [f"{e['title']} at {_fmt_time(e['startTime'])} (confidence {e['confidence']:.2f}, {e['severity']} risk)" for e in found]
        return {
            **base,
            "answer": "Possible fall/bending findings (heuristic, low certainty): " + "; ".join(parts) + ". Watch the linked timestamps before you confirm anything.",
            "evidence": [ev_ref(e) for e in found],
        }
    if any(k in ql for k in ("proximity", "close", "distance", "crowd", "together")):
        found = [e for e in events if e["kind"] == "proximity"]
        if not found:
            return {
                **base,
                "answer": "No close-proximity findings were generated. The check flags tracked workers whose centre distance is under 1.2× their average body height in two or more samples.",
                "evidence": [],
            }
        parts = [
            f"{e['startTime']:.1f}s–{e['endTime']:.1f}s, workers {', '.join(e['trackingIds'])}, {e['severity']} risk (score {e['riskScore']})"
            for e in found
        ]
        return {
            **base,
            "answer": "Close-proximity findings (image-space heuristic, not metres): " + "; ".join(parts) + ".",
            "evidence": [ev_ref(e) for e in found],
        }
    if any(k in ql for k in ("risk", "severity", "danger", "priorit", "prevent", "recommend", "next step", "action")):
        recs = " ".join(
            f"[{e['id']} at {_fmt_time(e['startTime'])}] {e['recommendation']}" for e in events[:3]
        )
        answer = (
            f"{session.get('title')}: {risk.get('summary', '')} "
            "PPE, restricted zones and machine clearance are not assessed for uploaded video. "
            + (f"Review steps: {recs}" if recs else "No finding-specific action is needed from this clip, but keep normal site controls.")
        )
        return {**base, "answer": answer, "evidence": [ev_ref(e) for e in events[:3]]}
    if any(k in ql for k in ("how many", "worker", "person", "people", "count", "detected")):
        tracks = summary.get("tracks", [])
        longest = max(tracks, key=lambda t: t["samples"], default=None)
        extra = (
            f" The longest track ({longest['id']}) appeared in {longest['samples']} sampled frames from {longest['firstSeen']}s to {longest['lastSeen']}s."
            if longest else ""
        )
        return {
            **base,
            "answer": (
                f"{summary.get('workersDetected', 0)} worker track(s) were counted in {session.get('title')} "
                f"({summary.get('framesSampled', 0)} frames sampled, {summary.get('framesWithPersons', 0)} with people, "
                f"peak {summary.get('peakWorkersInFrame', 0)} in one frame). A worker track is a person seen in at least two sampled frames; tracks can split, so this is not a headcount. "
                f"Mean detector confidence: {summary.get('meanDetectionConfidence') if summary.get('meanDetectionConfidence') is not None else 'n/a'}." + extra
            ),
            "evidence": [],
        }
    if events or any(k in ql for k in ("event", "finding", "incident", "hazard", "summary", "video", "clip", "analyse", "analyze", "overview", "what happened")):
        if not events:
            answer = (
                f"Analysis of {session.get('title')} is complete. {summary.get('framesSampled', 0)} frames were sampled and "
                f"{summary.get('workersDetected', 0)} worker(s) were counted. No findings were generated. "
                "PPE, zones and machine clearance were not assessed. A clear clip does not prove the area was safe."
            )
        else:
            by_kind = Counter(e["kind"] for e in events)
            parts = [
                f"{e['title']} at {_fmt_time(e['startTime'])} (severity {e['severity']}, risk {e['riskScore']}, confidence {e['confidence']:.2f})"
                for e in events[:5]
            ]
            answer = (
                f"Analysis of {session.get('title')} found {len(events)} finding(s): "
                + "; ".join(parts)
                + (f" ... and {len(events) - 5} more." if len(events) > 5 else ".")
                + f" Observed risk: {risk.get('score', 0)}/100 ({risk.get('category', 'LOW')}). "
                f"Workers counted: {summary.get('workersDetected', 0)}. PPE compliance is not measured."
            )
        return {**base, "answer": answer, "evidence": [ev_ref(e) for e in events[:5]]}
    return {
        **base,
        "answer": (
            f"You are in Video Analysis Mode for {session.get('title')} ({sid}). Ask about the summary, workers counted, "
            "risk, close proximity, possible falls or PPE. Note: PPE, zones and machine clearance are not measured for uploaded video."
        ),
        "evidence": [],
    }


def answer(question, session_id=None):
    if session_id:
        return _video_answer(question, session_id)
    ql = (question or "").lower()
    evidence = []
    zones = q("SELECT * FROM zones")
    if ("highest risk" in ql or "risk zone" in ql or "riskiest" in ql) and zones:
        z = sorted(zones, key=lambda z: z["risk_score"], reverse=True)[0]
        evidence.append({"type": "zone", "id": z["id"], "ts": None})
        return {"answer": f"Highest risk zone: {z['name']} ({z['id']}) with risk score {z['risk_score']} and status {z['status']}.", "evidence": evidence}
    if "ppe" in ql and ("common" in ql or "violation" in ql):
        ev = q("SELECT * FROM events WHERE kind='ppe'")
        c = Counter(json.loads(e["meta"]).get("missing", "?") for e in ev)
        top = c.most_common(3)
        evidence.append({"type": "events", "count": len(ev)})
        return {"answer": f"Total PPE events: {len(ev)}. Most common missing items: " + ", ".join(f"{k} ({v})" for k, v in top) + ".", "evidence": evidence}
    if "unresolved" in ql or "open incident" in ql:
        incs = q("SELECT * FROM incidents WHERE status IN ('detected','reviewed','acknowledged','assigned')")
        evidence = [{"type": "incident", "id": i["id"], "ts": i["timestamp"]} for i in incs[:5]]
        return {"answer": f"{len(incs)} incidents are not yet resolved/closed.", "evidence": evidence}
    if "previous shift" in ql or "last shift" in ql:
        ev = q("SELECT * FROM events ORDER BY timestamp DESC LIMIT 20")
        evidence = [{"type": "event", "id": e["id"], "ts": e["timestamp"]} for e in ev[:5]]
        return {"answer": f"Last 24h activity: {len(ev)} events recorded, latest at {ev[0]['timestamp'] if ev else 'n/a'}.", "evidence": evidence}
    if "proximity" in ql or "machine" in ql:
        ev = q("SELECT * FROM events WHERE kind='proximity'")
        evidence = [{"type": "event", "id": e["id"], "ts": e["timestamp"]} for e in ev[:5]]
        return {"answer": f"{len(ev)} machine proximity events recorded. Recurring machines need review.", "evidence": evidence}
    if "prevent" in ql or "priorit" in ql:
        return {"answer": "Prioritise zones with highest risk scores, repeat PPE violations, and unresolved critical incidents. Review machine proximity hotspots and retrain workers in top violating zones.", "evidence": []}
    if "video" in ql or "clip" in ql or "upload" in ql:
        return {
            "answer": (
                "Video analysis lives on the Video Intelligence page. Open a demo clip or upload a recording, then start the analysis. "
                "When a session is complete, questions you ask here are answered from that session's results. "
                "PPE compliance is not measured because no PPE model is installed."
            ),
            "evidence": [],
        }
    kpi = {
        "incidents": len(q("SELECT * FROM incidents")),
        "events": len(q("SELECT * FROM events")),
        "workers": len(q("SELECT * FROM workers")),
    }
    return {"answer": f"SafeSphere summary: {kpi['workers']} workers monitored, {kpi['events']} safety events, {kpi['incidents']} incidents. Ask about risk zones, PPE violations, unresolved incidents, or machine proximity.", "evidence": []}
