import json, datetime
from app.db import q

def answer(question):
    ql = question.lower()
    evidence = []
    # highest risk zone
    if "highest risk" in ql or "risk zone" in ql or "riskiest" in ql:
        zones = sorted(q("SELECT * FROM zones"), key=lambda z: z["risk_score"], reverse=True)
        z = zones[0]
        evidence.append({"type":"zone","id":z["id"],"ts":None})
        return {"answer": f"Highest risk zone: {z['name']} ({z['id']}) with risk score {z['risk_score']} and status {z['status']}.", "evidence": evidence}
    if "ppe" in ql and ("common" in ql or "violation" in ql):
        from collections import Counter
        ev = q("SELECT * FROM events WHERE kind='ppe'")
        c = Counter(json.loads(e["meta"]).get("missing","?") for e in ev)
        top = c.most_common(3)
        evidence.append({"type":"events","count":len(ev)})
        return {"answer": f"Total PPE events: {len(ev)}. Most common missing items: " + ", ".join(f"{k} ({v})" for k,v in top) + ".", "evidence": evidence}
    if "unresolved" in ql or "open incident" in ql:
        incs = q("SELECT * FROM incidents WHERE status IN ('detected','reviewed','acknowledged','assigned')")
        evidence = [{"type":"incident","id":i["id"],"ts":i["timestamp"]} for i in incs[:5]]
        return {"answer": f"{len(incs)} incidents are not yet resolved/closed.", "evidence": evidence}
    if "previous shift" in ql or "last shift" in ql:
        ev = q("SELECT * FROM events ORDER BY timestamp DESC LIMIT 20")
        evidence = [{"type":"event","id":e["id"],"ts":e["timestamp"]} for e in ev[:5]]
        return {"answer": f"Last 24h activity: {len(ev)} events recorded, latest at {ev[0]['timestamp'] if ev else 'n/a'}.", "evidence": evidence}
    if "proximity" in ql or "machine" in ql:
        ev = q("SELECT * FROM events WHERE kind='proximity'")
        evidence = [{"type":"event","id":e["id"],"ts":e["timestamp"]} for e in ev[:5]]
        return {"answer": f"{len(ev)} machine proximity events recorded. Recurring machines need review.", "evidence": evidence}
    if "prevent" in ql or "priorit" in ql:
        return {"answer": "Prioritise zones with highest risk scores, repeat PPE violations, and unresolved critical incidents. Review machine proximity hotspots and retrain workers in top violating zones.", "evidence": []}
    # default: summary
    kpi = {
        "incidents": len(q("SELECT * FROM incidents")),
        "events": len(q("SELECT * FROM events")),
        "workers": len(q("SELECT * FROM workers")),
    }
    return {"answer": f"SafeSphere summary: {kpi['workers']} workers monitored, {kpi['events']} safety events, {kpi['incidents']} incidents. Ask about risk zones, PPE violations, unresolved incidents, or machine proximity.", "evidence": []}
