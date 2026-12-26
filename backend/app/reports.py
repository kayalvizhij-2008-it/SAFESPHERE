import csv, io, json
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet
from app.db import q

def csv_report(kind):
    buf = io.StringIO()
    w = csv.writer(buf)
    if kind == "incidents":
        rows = q("SELECT * FROM incidents")
        w.writerow(["id","type","severity","camera_id","zone_id","tracking_id","timestamp","status","title"])
        for r in rows:
            w.writerow([r["id"],r["type"],r["severity"],r["camera_id"],r["zone_id"],r["tracking_id"],r["timestamp"],r["status"],r["title"]])
    elif kind == "events":
        rows = q("SELECT * FROM events")
        w.writerow(["id","kind","severity","camera_id","zone_id","tracking_id","timestamp","meta"])
        for r in rows:
            w.writerow([r["id"],r["kind"],r["severity"],r["camera_id"],r["zone_id"],r["tracking_id"],r["timestamp"],r["meta"]])
    elif kind == "ppe":
        rows = q("SELECT * FROM events WHERE kind='ppe'")
        w.writerow(["id","severity","camera_id","zone_id","tracking_id","timestamp","missing","confidence"])
        for r in rows:
            m = json.loads(r["meta"])
            w.writerow([r["id"],r["severity"],r["camera_id"],r["zone_id"],r["tracking_id"],r["timestamp"],m.get("missing"),m.get("confidence")])
    else:
        rows = q("SELECT * FROM zones")
        w.writerow(["id","name","kind","status","risk_score","workers","machines"])
        for r in rows:
            w.writerow([r["id"],r["name"],r["kind"],r["status"],r["risk_score"],r["workers"],r["machines"]])
    return buf.getvalue()

def pdf_report(kind):
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4)
    styles = getSampleStyleSheet()
    story = [Paragraph("SafeSphere AI — Safety Report", styles["Title"]), Spacer(1,12)]
    if kind == "incidents":
        rows = q("SELECT * FROM incidents")
        data = [["ID","Type","Severity","Zone","Status","Timestamp"]]
        for r in rows[:40]:
            data.append([r["id"],r["type"],r["severity"],r["zone_id"],r["status"],r["timestamp"][:16]])
    elif kind == "zones":
        rows = q("SELECT * FROM zones")
        data = [["Zone","Name","Status","Risk","Workers"]]
        for r in rows:
            data.append([r["id"],r["name"],r["status"],str(r["risk_score"]),str(r["workers"])])
    else:
        rows = q("SELECT * FROM events")
        data = [["ID","Kind","Severity","Zone","Timestamp"]]
        for r in rows[:50]:
            data.append([r["id"],r["kind"],r["severity"],r["zone_id"],r["timestamp"][:16]])
    t = Table(data, hAlign="LEFT")
    t.setStyle(TableStyle([("BACKGROUND",(0,0),(-1,0),colors.HexColor("#FFB547")),
                          ("TEXTCOLOR",(0,0),(-1,0),colors.black),
                          ("GRID",(0,0),(-1,-1),0.5,colors.grey),
                          ("FONTSIZE",(0,0),(-1,-1),8)]))
    story.append(t)
    doc.build(story)
    return buf.getvalue()
