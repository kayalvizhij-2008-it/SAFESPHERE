"""Analytics aggregation computed from stored records.

Every number is derived from database rows. When the facility records come
from the seed set (demo_mode=true), the response is flagged as demo_seed.
Response-time metrics are not measured because the database stores no
acknowledgement timestamps.
"""
import datetime
import json
from collections import Counter

from app.db import q, one
from app.risk import compute_risk

KIND_LABEL = {"ppe": "PPE", "zone": "Restricted zone", "proximity": "Proximity", "hazard": "Fall / bending"}
SEV_POINTS = {"low": 1, "medium": 2, "high": 4, "critical": 6}
SEV_KEYS = ["low", "medium", "high", "critical"]


def _parse(ts):
    if not ts:
        return None
    try:
        return datetime.datetime.fromisoformat(str(ts).replace("Z", ""))
    except Exception:
        return None


def _demo_mode():
    row = one("SELECT value FROM settings WHERE key='demo_mode'")
    if not row:
        return True
    try:
        return bool(json.loads(row["value"]))
    except Exception:
        return str(row["value"]).lower() == "true"


def _buckets(range_key, events, incidents, now):
    if range_key == "24h":
        size = datetime.timedelta(hours=3)
        count = 8
        end = now
        starts = [end - size * (count - i) for i in range(count)]
        fmt = "%H:%M"
        start = starts[0]
    elif range_key == "30d":
        size = datetime.timedelta(days=1)
        count = 30
        end = now
        starts = [end - size * (count - i) for i in range(count)]
        fmt = "%d %b"
        start = starts[0]
    else:
        size = datetime.timedelta(days=1)
        count = 7
        end = now
        starts = [(end - size * (count - i)).replace(hour=0, minute=0, second=0, microsecond=0) for i in range(count)]
        fmt = "%a %d"
        start = starts[0]

    out = []
    for i, b in enumerate(starts):
        b_end = b + size
        b_events = [e for e in events if (t := _parse(e.get("timestamp"))) and b <= t < b_end]
        b_inc = [x for x in incidents if (t := _parse(x.get("timestamp"))) and b <= t < b_end]
        sev_counts = Counter(x.get("severity") for x in b_events)
        sev_inc = Counter(x.get("severity") for x in b_inc)
        points = sum(SEV_POINTS.get(e.get("severity"), 1) for e in b_events)
        # Higher activity = lower safety score. Documented formula, not a prediction.
        score = max(0, round(100 - min(100, points * 4), 1))
        out.append({
            "label": b.strftime(fmt),
            "start": b.isoformat(timespec="seconds"),
            "events": len(b_events),
            "incidents": len(b_inc),
            "score": score,
            "low": sev_counts.get("low", 0),
            "medium": sev_counts.get("medium", 0),
            "high": sev_counts.get("high", 0),
            "critical": sev_counts.get("critical", 0),
            "openIncidents": sum(1 for x in b_inc if x.get("status") not in ("resolved", "closed")),
            "incidentHigh": sev_inc.get("high", 0) + sev_inc.get("critical", 0),
        })
    return start, out


def summary(range_key="7d"):
    if range_key not in ("24h", "7d", "30d"):
        range_key = "7d"
    now = datetime.datetime.now()
    events = q("SELECT * FROM events ORDER BY timestamp ASC")
    incidents = q("SELECT * FROM incidents ORDER BY timestamp ASC")
    zones = q("SELECT * FROM zones ORDER BY id")
    workers = q("SELECT * FROM workers")

    start, buckets = _buckets(range_key, events, incidents, now)
    range_events = [e for e in events if (t := _parse(e.get("timestamp"))) and t >= start]
    range_incidents = [i for i in incidents if (t := _parse(i.get("timestamp"))) and t >= start]

    # PPE compliance per zone from stored worker records.
    zone_names = {z["id"]: z["name"] for z in zones}
    ppe_by_zone = []
    for z in zones:
        ws = [w for w in workers if w.get("zone_id") == z["id"]]
        if not ws:
            continue
        helmets = sum(1 for w in ws if w.get("helmet"))
        vests = sum(1 for w in ws if w.get("vest"))
        both = sum(1 for w in ws if w.get("helmet") and w.get("vest"))
        ppe_by_zone.append({
            "id": z["id"],
            "name": z["name"],
            "workers": len(ws),
            "helmet": round(100 * helmets / len(ws), 1),
            "vest": round(100 * vests / len(ws), 1),
            "compliance": round(100 * both / len(ws), 1),
        })

    kinds_counter = Counter(e.get("kind") for e in range_events)
    kinds = [{"name": KIND_LABEL.get(k, k), "value": v} for k, v in kinds_counter.items()]
    kinds.sort(key=lambda x: -x["value"])

    # Hourly distribution: 12 buckets of 2 hours.
    hourly = [{"hour": f"{h:02d}:00", "events": 0, "incidents": 0} for h in range(0, 24, 2)]
    for e in range_events:
        t = _parse(e.get("timestamp"))
        if t:
            hourly[t.hour // 2]["events"] += 1
    for i in range_incidents:
        t = _parse(i.get("timestamp"))
        if t:
            hourly[t.hour // 2]["incidents"] += 1

    risk = compute_risk()
    radar = [
        {"subject": "Severity", "value": round(risk["dimensions"]["severity"] * 20)},
        {"subject": "Likelihood", "value": round(risk["dimensions"]["likelihood"] * 20)},
        {"subject": "Exposure", "value": round(risk["dimensions"]["exposure"] * 20)},
        {"subject": "Persistence", "value": round(risk["dimensions"]["persistence"] * 20)},
    ]

    status_counts = Counter(i.get("status") for i in range_incidents)
    open_incidents = sum(1 for i in range_incidents if i.get("status") not in ("resolved", "closed"))
    all_workers = len(workers)
    ppe_compliance = None
    if all_workers:
        ppe_compliance = round(100 * sum(1 for w in workers if w.get("helmet") and w.get("vest")) / all_workers, 1)

    top_zone = max(zones, key=lambda z: z.get("risk_score") or 0, default=None)

    return {
        "range": range_key,
        "generatedAt": now.isoformat(timespec="seconds"),
        "dataOrigin": "demo_seed" if _demo_mode() else "live",
        "buckets": buckets,
        "ppeByZone": ppe_by_zone,
        "zoneRisk": [
            {"id": z["id"], "name": z["name"], "risk": z.get("risk_score"), "status": z.get("status"), "kind": z.get("kind")}
            for z in zones
        ],
        "kinds": kinds,
        "hourly": hourly,
        "radar": radar,
        "incidentStatus": [{"name": k, "value": v} for k, v in status_counts.items()],
        "totals": {
            "events": len(range_events),
            "incidents": len(range_incidents),
            "openIncidents": open_incidents,
            "workers": all_workers,
            "zones": len(zones),
            "ppeCompliance": ppe_compliance,
            "riskScore": risk["overall"],
            "riskCategory": risk["category"],
            "topZone": {"name": top_zone["name"], "risk": top_zone["risk_score"]} if top_zone else None,
        },
        "response": None,
        "responseNote": "Not measured. The system stores no alert acknowledgement timestamps.",
        "methods": {
            "safetyScore": "Safety index = 100 - (sum of event severity points x 4), floored at 0. Low=1, medium=2, high=4, critical=6.",
            "ppeCompliance": "Share of stored workers in the zone with helmet and vest recorded as present.",
            "riskScore": risk["method"],
            "zoneNames": zone_names,
        },
    }
