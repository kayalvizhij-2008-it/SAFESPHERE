import json, sqlite3, datetime
from app.db import q, one

SEV_MAP = {"low":1,"medium":2,"high":4,"critical":5}

def compute_risk(site_id="SITE-01"):
    events = q("SELECT * FROM events")
    incidents = q("SELECT * FROM incidents")
    # dimensions
    sev_vals = [SEV_MAP.get(e["severity"],"low") for e in events] or [1]
    severity = min(5, round(sum(sev_vals)/len(sev_vals)))
    # likelihood: events per day normalized
    days = 14.0
    per_day = len(events)/days
    likelihood = min(5, max(1, round(per_day/4)))
    # exposure: workers in risky zones
    risky_zones = [z["id"] for z in q("SELECT id FROM zones WHERE status IN ('warning','critical')")]
    workers = q("SELECT * FROM workers")
    exposed = sum(1 for w in workers if w["zone_id"] in risky_zones)
    exposure = min(5, max(1, round((exposed/max(1,len(workers)))*5)))
    # persistence: repeated violations by same tracking id
    from collections import Counter
    c = Counter(e["tracking_id"] for e in events if e["tracking_id"])
    repeat = sum(1 for v in c.values() if v>2)
    persistence = min(5, max(1, round(repeat/2)+1))

    weights = {"severity":0.35,"likelihood":0.25,"exposure":0.20,"persistence":0.20}
    s = one("SELECT value FROM settings WHERE key='risk_weights'")
    if s:
        try: weights = json.loads(s["value"])
        except: pass
    score = (severity*weights["severity"] + likelihood*weights["likelihood"] +
             exposure*weights["exposure"] + persistence*weights["persistence"]) * 20
    score = round(min(100, max(0, score)), 1)

    if score >= 75: category = "Critical"
    elif score >= 50: category = "High"
    elif score >= 25: category = "Medium"
    else: category = "Low"

    factors = [
      {"label":"PPE violations","value": sum(1 for e in events if e["kind"]=="ppe"), "note":"Missing helmet/vest detections"},
      {"label":"Zone entries","value": sum(1 for e in events if e["kind"]=="zone"), "note":"Restricted zone entries"},
      {"label":"Proximity warnings","value": sum(1 for e in events if e["kind"]=="proximity"), "note":"Machine proximity events"},
      {"label":"Open incidents","value": sum(1 for i in incidents if i["status"] in ("detected","reviewed","acknowledged","assigned")), "note":"Unresolved incidents"},
      {"label":"Repeat offenders","value": repeat, "note":"Tracking IDs with >2 violations"},
    ]

    # Trend: derived only from recorded events. No random component.
    # Each event adds severity points (low 1, medium 2, high 4, critical 6); the daily sum is scaled by 4 and capped at 100.
    trend_weights = {"low": 1, "medium": 2, "high": 4, "critical": 6}
    trend = []
    base = datetime.datetime.now() - datetime.timedelta(days=13)
    for i in range(14):
        d = base + datetime.timedelta(days=i)
        day_events = [e for e in events if (e["timestamp"] or "").startswith(d.strftime("%Y-%m-%d"))]
        ds = min(100, round(sum(trend_weights.get(e["severity"], 1) for e in day_events) * 4, 1))
        trend.append({"ts": d.strftime("%Y-%m-%d"), "score": ds, "events": len(day_events)})
    breakdown = [
        {"factor": k, "value": {"severity":severity,"likelihood":likelihood,"exposure":exposure,"persistence":persistence}[k], "weight": weights[k], "contribution": round({"severity":severity,"likelihood":likelihood,"exposure":exposure,"persistence":persistence}[k] * weights[k] * 20, 1)}
        for k in ("severity","likelihood","exposure","persistence")
    ]
    return {
        "overall": score, "category": category,
        "dimensions": {"severity":severity,"likelihood":likelihood,"exposure":exposure,"persistence":persistence},
        "breakdown": breakdown,
        "factors": factors, "trend": trend,
        "weights": weights,
        "method": "Weighted sum of severity, likelihood, exposure, persistence (each 1-5), scaled to 0-100. Documented and configurable.",
        "trendMethod": "Daily score = sum of event severity points (low 1, medium 2, high 4, critical 6) x 4, capped at 100. Days without recorded events score 0.",
        "trendNote": "Trend uses recorded events only. It is not a prediction.",
    }
