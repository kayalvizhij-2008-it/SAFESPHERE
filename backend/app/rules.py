import json, math

def point_in_polygon(px, py, poly):
    # poly: list of [x,y]
    inside = False
    n = len(poly)
    j = n-1
    for i in range(n):
        xi, yi = poly[i]; xj, yj = poly[j]
        if ((yi>py)!=(yj>py)) and (px < (xj-xi)*(py-yi)/(yj-yi)+xi):
            inside = not inside
        j = i
    return inside

def evaluate_zone_entry(zone, x, y):
    poly = json.loads(zone["polygon"]) if isinstance(zone["polygon"],str) else zone["polygon"]
    return point_in_polygon(x,y,poly)

def proximity_risk(distance_m, threshold=1.5):
    # returns severity string; distance is estimate unless calibrated
    if distance_m <= threshold*0.5: return "critical"
    if distance_m <= threshold: return "high"
    if distance_m <= threshold*1.5: return "medium"
    return "low"

def ppe_violation(ppe_policy, detected):
    # detected: dict helmet, vest booleans
    missing = []
    if ppe_policy.get("helmet") and not detected.get("helmet", True):
        missing.append("helmet")
    if ppe_policy.get("vest") and not detected.get("vest", True):
        missing.append("vest")
    return missing
