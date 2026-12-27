import random, json, datetime, uuid
from app.db import exec_sql, q, one

random.seed(42)

FAC = "FAC-01"
SITE = "SITE-01"

def now_iso(dt): return dt.isoformat(timespec="seconds")

def seed_all(reset=False):
    if reset:
        for t in ["facilities","sites","cameras","zones","machines","workers","events","incidents","alerts","audit","settings","users"]:
            exec_sql(f"DELETE FROM {t}")
    if q("SELECT 1 FROM facilities"):
        return "already seeded"

    exec_sql("INSERT INTO facilities VALUES (?,?,?)", (FAC, "Aurora Manufacturing Plant", "Chennai, India"))
    exec_sql("INSERT INTO sites VALUES (?,?,?)", (SITE, FAC, "Main Production Floor"))

    cams = [("CAM-01","Assembly Camera"),("CAM-02","Welding Bay Camera"),("CAM-03","Restricted Zone Camera"),("CAM-04","Loading Dock Camera")]
    for cid,name in cams:
        exec_sql("INSERT INTO cameras (id, site_id, name, status) VALUES (?,?,?,?)", (cid, SITE, name, "online"))

    zones = [
      ("Z-01","Assembly Line A","production","normal",12,3,[[5,5],[45,5],[45,45],[5,45]]),
      ("Z-02","Welding Bay","production","warning",8,2,[[50,5],[95,5],[95,45],[50,45]]),
      ("Z-03","Restricted Storage","restricted","critical",2,1,[[5,50],[45,50],[45,95],[5,95]]),
      ("Z-04","Machine Operating Zone","machine","warning",6,4,[[50,50],[95,50],[95,95],[50,95]]),
      ("Z-05","Loading Dock","logistics","normal",10,1,[[20,20],[80,20],[80,80],[20,80]]),
      ("Z-06","Packaging Area","production","normal",7,2,[[10,10],[90,10],[90,90],[10,90]]),
    ]
    for zid,name,kind,status,w,m,poly in zones:
        exec_sql("INSERT INTO zones VALUES (?,?,?,?,?,?,?,?,?)",
                 (zid, SITE, name, kind, status, round(random.uniform(10,75),1), w, m, json.dumps(poly)))

    machines = [
      ("M-01","CNC Mill Alpha","cnc","running","Z-02"),
      ("M-02","Robotic Arm R-7","robot","running","Z-04"),
      ("M-03","Conveyor Belt C-3","conveyor","running","Z-01"),
      ("M-04","Press Machine P-2","press","idle","Z-04"),
      ("M-05","Forklift F-1","vehicle","maintenance","Z-05"),
    ]
    for mid,name,typ,status,zid in machines:
        exec_sql("INSERT INTO machines VALUES (?,?,?,?,?,?)", (mid, SITE, zid, name, typ, status))

    for i in range(1,13):
        z = random.choice(["Z-01","Z-02","Z-04","Z-05","Z-06"])
        exec_sql("INSERT INTO workers VALUES (?,?,?,?,?,?)",
                 (f"W-{i:03d}", f"T{i:03d}", SITE, z, 1 if random.random()>0.15 else 0, 1 if random.random()>0.1 else 0))

    exec_sql("INSERT INTO users VALUES (?,?,?,?)", ("U-01","Ravi Kumar","safety_officer","ravi@safesphere.ai"))
    exec_sql("INSERT INTO users VALUES (?,?,?,?)", ("U-02","Priya Sharma","ehs_manager","priya@safesphere.ai"))
    exec_sql("INSERT INTO users VALUES (?,?,?,?)", ("U-03","Arjun Mehta","plant_manager","arjun@safesphere.ai"))

    base = datetime.datetime.now() - datetime.timedelta(days=14)
    ev_count = 0
    for d in range(14):
        for _ in range(random.randint(8,16)):
            dt = base + datetime.timedelta(days=d, hours=random.randint(6,22), minutes=random.randint(0,59), seconds=random.randint(0,59))
            kind = random.choices(["ppe","zone","proximity"], weights=[0.5,0.3,0.2])[0]
            sev = random.choices(["low","medium","high","critical"], weights=[0.4,0.35,0.2,0.05])[0]
            cam = random.choice(cams)[0]
            zone = random.choice(["Z-01","Z-02","Z-03","Z-04","Z-05","Z-06"])
            tid = f"T{random.randint(1,12):03d}"
            meta = {}
            if kind == "ppe":
                meta = {"missing": random.choice(["helmet","vest","both"]), "confidence": round(random.uniform(0.72,0.97),2)}
            elif kind == "zone":
                meta = {"zoneName": zone, "durationSec": random.randint(5,120)}
            else:
                meta = {"machine": random.choice(["M-01","M-02","M-03","M-04"]),"distance": round(random.uniform(0.4,2.5),2),"unit":"m (est)"}
            eid = f"E-{ev_count:05d}"
            ev_count += 1
            exec_sql("INSERT INTO events VALUES (?,?,?,?,?,?,?,?)",
                     (eid, kind, sev, cam, zone, tid, now_iso(dt), json.dumps(meta)))

    inc_count = 0
    events = q("SELECT * FROM events ORDER BY timestamp DESC LIMIT 60")
    for e in events[:25]:
        meta = json.loads(e["meta"])
        sev = e["severity"]
        title = {"ppe":"PPE Violation Detected","zone":"Restricted Zone Entry","proximity":"Machine Proximity Warning"}[e["kind"]]
        status = random.choice(["detected","acknowledged","assigned","resolved","closed"])
        actions = []
        if status in ("acknowledged","assigned","resolved","closed"):
            actions.append({"ts": e["timestamp"], "actor":"Ravi Kumar", "note":"Incident acknowledged"})
        if status in ("assigned","resolved","closed"):
            actions.append({"ts": e["timestamp"], "actor":"Priya Sharma", "note":"Assigned for investigation"})
        if status in ("resolved","closed"):
            actions.append({"ts": e["timestamp"], "actor":"Ravi Kumar", "note":"Corrective action completed"})
        iid = f"INC-{inc_count:04d}"
        inc_count += 1
        exec_sql("INSERT INTO incidents VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                 (iid, e["kind"], sev, e["camera_id"], e["zone_id"], e["tracking_id"], e["timestamp"], title,
                  f"{title} at {e['zone_id']} via {e['camera_id']}", status, None, None if status=="detected" else "U-01", json.dumps(actions)))

    ac = 0
    for inc in q("SELECT * FROM incidents WHERE severity IN ('high','critical') LIMIT 15"):
        aid = f"ALT-{ac:04d}"; ac+=1
        exec_sql("INSERT INTO alerts VALUES (?,?,?,?,?,?)",
                 (aid, inc["severity"], inc["title"], inc["description"], inc["timestamp"], 0 if inc["status"]=="detected" else 1))

    defaults = {
      "ppe_policy": json.dumps({"helmet": True, "vest": True}),
      "proximity_threshold_m": "1.5",
      "risk_weights": json.dumps({"severity":0.35,"likelihood":0.25,"exposure":0.2,"persistence":0.2}),
      "demo_mode": "true",
      "ppe_persistence_seconds": "15",
    }
    for k,v in defaults.items():
        exec_sql("INSERT INTO settings VALUES (?,?)", (k,v))

    exec_sql("INSERT INTO audit VALUES (?,?,?,?,?,?)", ("A-0001", now_iso(datetime.datetime.now()), "system", "seed", "database", "Demo data seeded"))

    return "seeded"
