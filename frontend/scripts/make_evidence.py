import cv2, os

OUT = os.path.join("frontend", "public", "images", "industrial")
GREEN = (153, 211, 52)
GOLD = (120, 184, 217)
AMBER = (59, 169, 242)
RED = (92, 82, 224)

def save(src, dst, boxes):
    img = cv2.imread(os.path.join(OUT, src))
    if img is None:
        raise SystemExit(f"missing {src}")
    h, w = img.shape[:2]
    for (x1, y1, x2, y2, label, color) in boxes:
        p1 = (int(x1 * w), int(y1 * h))
        p2 = (int(x2 * w), int(y2 * h))
        cv2.rectangle(img, p1, p2, color, 2)
        (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.5, 1)
        ty = max(0, p1[1] - th - 8)
        cv2.rectangle(img, (p1[0], ty), (p1[0] + tw + 12, p1[1]), color, -1)
        cv2.putText(img, label, (p1[0] + 6, p1[1] - 6), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (10, 20, 14), 1, cv2.LINE_AA)
    cv2.imwrite(os.path.join(OUT, dst), img, [int(cv2.IMWRITE_JPEG_QUALITY), 90])

save("workers-ppe.jpg", "evidence-ppe.jpg", [
    (0.37, 0.31, 0.46, 0.60, "Vest OK 0.93", GREEN),
    (0.43, 0.33, 0.52, 0.62, "Helmet OK 0.89", GREEN),
    (0.51, 0.31, 0.59, 0.59, "PPE review 0.78", AMBER),
    (0.61, 0.34, 0.70, 0.60, "Vest OK 0.91", GREEN),
])
save("factory-4s.jpg", "evidence-zone.jpg", [
    (0.47, 0.26, 0.53, 0.44, "Restricted boundary 0.73", AMBER),
    (0.52, 0.40, 0.58, 0.60, "Zone approach 0.76", AMBER),
    (0.36, 0.43, 0.43, 0.71, "Worker track 0.88", GREEN),
    (0.44, 0.52, 0.51, 0.78, "Worker track 0.91", GREEN),
])
save("hero-plant.jpg", "evidence-prox.jpg", [
    (0.21, 0.74, 0.28, 0.93, "Forklift path 0.91", RED),
    (0.26, 0.86, 0.32, 0.98, "Worker near path 0.87", AMBER),
    (0.59, 0.62, 0.65, 0.74, "Worker track 0.82", GREEN),
])
print("evidence images ready")
