import cv2, numpy as np, base64

def capabilities():
    return {
        "opencv": True,
        "opencv_version": cv2.__version__,
        "person_detection": "Not available in this environment (no HOG/cascade model). Integration point ready.",
        "ppe_detection": "Not bundled — requires trained YOLO weights (planned integration).",
        "tracking": "Basic centroid tracking (planned).",
        "calibration": "Not configured — distances are estimates only.",
        "models_available": [],
        "notes": "This proof-of-concept reports capabilities honestly. Real deployment requires trained weights and camera calibration."
    }

def detect_persons_image(image_bytes):
    arr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        return {"error": "invalid image"}
    # No person detector available in this environment; return metadata + echo.
    ok, buf = cv2.imencode(".jpg", img)
    b64 = base64.b64encode(buf.tobytes()).decode() if ok else None
    return {
        "count": 0,
        "boxes": [],
        "annotated_b64": b64,
        "width": img.shape[1],
        "height": img.shape[0],
        "note": "Person detection model not available in this environment. Integration point ready; deploy with trained weights."
    }
