"""Computer-vision helpers.

Person detection uses YOLOX-S (COCO) exported to ONNX, from the OpenCV Model Zoo
(Apache-2.0). Only COCO class 0 ("person") is kept. No PPE model is bundled, so
PPE compliance is never reported as measured.
"""
import base64
import os
import threading
import time

import cv2
import numpy as np

try:
    import onnxruntime as ort
except Exception:  # pragma: no cover - exercised only when runtime missing
    ort = None

MODEL_PATH = os.environ.get("SAFESPHERE_PERSON_ONNX") or os.path.join(
    os.path.dirname(os.path.dirname(__file__)), "models", "yolox_s.onnx"
)
MODEL_NAME = "YOLOX-S (COCO) · OpenCV Model Zoo"
MODEL_LICENSE = "Apache-2.0"
INPUT_SIZE = 640
PERSON_CONF = 0.35
PERSON_NMS = 0.45
PERSON_CLASS_ID = 0

_lock = threading.Lock()
_state = {"checked": False, "session": None, "error": None}
_grid_cache = {}


def _load_session():
    with _lock:
        if _state["checked"]:
            return _state["session"]
        _state["checked"] = True
        if ort is None:
            _state["error"] = "onnxruntime is not installed."
            return None
        if not os.path.isfile(MODEL_PATH):
            _state["error"] = (
                "Person model file is missing. Expected backend/models/yolox_s.onnx. "
                "Download it from the OpenCV Model Zoo (object_detection_yolox)."
            )
            return None
        try:
            opts = ort.SessionOptions()
            opts.intra_op_num_threads = max(1, min(4, os.cpu_count() or 1))
            opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
            _state["session"] = ort.InferenceSession(
                MODEL_PATH, sess_options=opts, providers=["CPUExecutionProvider"]
            )
            _state["error"] = None
        except Exception as exc:
            _state["error"] = f"Person model could not be loaded: {exc}"
            _state["session"] = None
        return _state["session"]


def person_model_status():
    session = _load_session()
    return {
        "available": session is not None,
        "model": MODEL_NAME,
        "file": os.path.basename(MODEL_PATH),
        "format": "ONNX",
        "runtime": f"onnxruntime {getattr(ort, '__version__', 'unavailable')}",
        "inputSize": INPUT_SIZE,
        "classes": "person (COCO class 0 only)",
        "confidenceThreshold": PERSON_CONF,
        "license": MODEL_LICENSE,
        "source": "https://github.com/opencv/opencv_zoo/tree/main/models/object_detection_yolox",
        "error": _state["error"],
    }


def _grid(size):
    if size in _grid_cache:
        return _grid_cache[size]
    grids, strides = [], []
    for stride in (8, 16, 32):
        h = size // stride
        y, x = np.meshgrid(np.arange(h), np.arange(h), indexing="ij")
        grids.append(np.stack((x, y), 2).reshape(-1, 2))
        strides.append(np.full((h * h,), stride, dtype=np.float32))
    grid = np.concatenate(grids, 0).astype(np.float32)
    stride_arr = np.concatenate(strides, 0)
    _grid_cache[size] = (grid, stride_arr)
    return grid, stride_arr


def _nms(boxes, scores, iou_threshold):
    if len(boxes) == 0:
        return []
    boxes = np.asarray(boxes, dtype=np.float32)
    scores = np.asarray(scores, dtype=np.float32)
    x1, y1, x2, y2 = boxes[:, 0], boxes[:, 1], boxes[:, 2], boxes[:, 3]
    areas = np.maximum(0, x2 - x1) * np.maximum(0, y2 - y1)
    order = scores.argsort()[::-1]
    keep = []
    while order.size > 0:
        i = order[0]
        keep.append(int(i))
        if order.size == 1:
            break
        rest = order[1:]
        xx1 = np.maximum(x1[i], x1[rest])
        yy1 = np.maximum(y1[i], y1[rest])
        xx2 = np.minimum(x2[i], x2[rest])
        yy2 = np.minimum(y2[i], y2[rest])
        inter = np.maximum(0, xx2 - xx1) * np.maximum(0, yy2 - yy1)
        iou = inter / np.maximum(1e-6, areas[i] + areas[rest] - inter)
        order = rest[iou <= iou_threshold]
    return keep


def detect_persons(img, conf=PERSON_CONF, nms=PERSON_NMS):
    """Return person detections in pixel coordinates: [{box:[x1,y1,x2,y2], confidence, label}]."""
    session = _load_session()
    if session is None:
        raise RuntimeError(_state["error"] or "Person model is unavailable.")
    if img is None or getattr(img, "size", 0) == 0:
        return []
    h, w = img.shape[:2]
    ratio = min(INPUT_SIZE / float(h), INPUT_SIZE / float(w))
    rh, rw = max(1, int(round(h * ratio))), max(1, int(round(w * ratio)))
    padded = np.full((INPUT_SIZE, INPUT_SIZE, 3), 114, np.uint8)
    resized = cv2.resize(img, (rw, rh), interpolation=cv2.INTER_LINEAR)
    padded[:rh, :rw] = resized
    blob = padded[:, :, ::-1].transpose(2, 0, 1).astype(np.float32)[None]
    input_name = session.get_inputs()[0].name
    out = session.run(None, {input_name: blob})[0][0]
    if out.ndim != 2 or out.shape[1] < 6:
        return []
    # Keep only the person class (COCO class 0).
    scores = out[:, 4] * out[:, 5 + PERSON_CLASS_ID]
    keep = np.where(scores >= conf)[0]
    if keep.size == 0:
        return []
    grid, stride_arr = _grid(INPUT_SIZE)
    rows = out[keep]
    xy = (rows[:, :2] + grid[keep]) * stride_arr[keep, None]
    wh = np.exp(rows[:, 2:4]) * stride_arr[keep, None]
    x1 = (xy[:, 0] - wh[:, 0] / 2.0) / ratio
    y1 = (xy[:, 1] - wh[:, 1] / 2.0) / ratio
    x2 = (xy[:, 0] + wh[:, 0] / 2.0) / ratio
    y2 = (xy[:, 1] + wh[:, 1] / 2.0) / ratio
    boxes = np.stack(
        [np.clip(x1, 0, w), np.clip(y1, 0, h), np.clip(x2, 0, w), np.clip(y2, 0, h)], 1
    )
    widths = boxes[:, 2] - boxes[:, 0]
    heights = boxes[:, 3] - boxes[:, 1]
    valid = (widths > 2) & (heights > 2)
    boxes, scores_kept = boxes[valid], scores[keep][valid]
    idxs = _nms(boxes, scores_kept, nms)
    detections = []
    for i in idxs:
        b = boxes[i]
        detections.append(
            {
                "box": [int(round(b[0])), int(round(b[1])), int(round(b[2])), int(round(b[3]))],
                "confidence": round(float(scores_kept[i]), 3),
                "label": "person",
            }
        )
    detections.sort(key=lambda d: d["confidence"], reverse=True)
    return detections


def annotate_persons(img, persons, labels=None):
    """Draw person boxes and confidence labels on a copy of the frame."""
    out = img.copy()
    gold = (106, 178, 216)  # BGR for #D8B26A
    for idx, p in enumerate(persons):
        x1, y1, x2, y2 = [int(v) for v in p["box"]]
        cv2.rectangle(out, (x1, y1), (x2, y2), gold, 2, cv2.LINE_AA)
        text = f"Person {p['confidence']:.2f}"
        if labels and idx < len(labels) and labels[idx]:
            text = f"{labels[idx]} · {p['confidence']:.2f}"
        (tw, th), _ = cv2.getTextSize(text, cv2.FONT_HERSHEY_SIMPLEX, 0.48, 1)
        ty = max(0, y1 - th - 10)
        cv2.rectangle(out, (x1, ty), (min(out.shape[1] - 1, x1 + tw + 10), ty + th + 8), (9, 10, 13), -1)
        cv2.putText(
            out, text, (x1 + 5, ty + th + 3), cv2.FONT_HERSHEY_SIMPLEX, 0.48,
            (244, 239, 230), 1, cv2.LINE_AA,
        )
    return out


def _ppe_cap():
    try:
        from app.ppe import ppe_model_status
        st = ppe_model_status()
    except Exception as exc:
        return {"available": False, "reason": f"PPE module could not be loaded: {exc}"}
    if st["available"]:
        return {
            "available": True,
            "model": st["model"],
            "runtime": st["runtime"],
            "classes": st["classes"],
            "confidenceThreshold": st["confidenceThreshold"],
            "lowConfidenceThreshold": st.get("lowConfidenceThreshold"),
            "dataset": st.get("dataset"),
            "datasetSource": st.get("datasetSource"),
            "license": st["license"],
            "source": st["source"],
            "error": st["error"],
            "note": "Helmet and safety-vest detection. Model card: MIT. YOLO11s/Ultralytics: AGPL-3.0.",
        }
    return {
        "available": False,
        "reason": st.get("error") or "No trained PPE model is installed.",
        "model": st.get("model"),
        "dataset": st.get("dataset"),
        "license": st.get("license"),
        "source": st.get("source"),
    }

def capabilities():
    status = person_model_status()
    return {
        "opencv": True,
        "opencv_version": cv2.__version__,
        "person_detection": {
            "available": status["available"],
            "model": status["model"],
            "runtime": status["runtime"],
            "classes": status["classes"],
            "confidenceThreshold": status["confidenceThreshold"],
            "license": status["license"],
            "source": status["source"],
            "error": status["error"],
            "note": "Detects people in a still image. Counts are for that image only.",
        },
        "ppe_detection": _ppe_cap(),
        "tracking": {
            "available": status["available"],
            "method": "IoU and centre-distance association on sampled video frames.",
            "note": "Track IDs are short-lived and only apply inside one analysis session.",
        },
        "calibration": {
            "available": False,
            "reason": "Camera calibration is not configured. Pixel distances are not converted to metres.",
        },
        "models_available": [status["file"]] if status["available"] else [],
        "notes": "This endpoint reports capabilities honestly. Person and PPE detection run only when their model files are installed. Zones and machine clearance are not measured.",
    }


def _annotate_ppe(img, ppe_dets, min_conf=0.5):
    """Draw PPE boxes. Low-confidence items are labelled Uncertain."""
    out = img.copy()
    for label, conf, box in ppe_dets or []:
        x1, y1, x2, y2 = [int(v) for v in box]
        uncertain = conf < min_conf
        color = (120, 120, 120) if uncertain else ((80, 190, 100) if label in ("helmet", "vest") else (70, 100, 230))
        cv2.rectangle(out, (x1, y1), (x2, y2), color, 2, cv2.LINE_AA)
        text = f"{label} {conf:.2f}" + (" Uncertain" if uncertain else "")
        (tw, th), _ = cv2.getTextSize(text, cv2.FONT_HERSHEY_SIMPLEX, 0.45, 1)
        ty = min(out.shape[0] - 1, y2 + th + 8)
        cv2.rectangle(out, (x1, ty - th - 6), (min(out.shape[1] - 1, x1 + tw + 8), ty + 4), (9, 10, 13), -1)
        cv2.putText(out, text, (x1 + 4, ty - 1), cv2.FONT_HERSHEY_SIMPLEX, 0.45, color, 1, cv2.LINE_AA)
    return out


def detect_persons_image(image_bytes):
    if not image_bytes:
        return {"available": False, "error": "Empty image file.", "count": 0, "boxes": []}
    arr = np.frombuffer(image_bytes, np.uint8)
    try:
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    except Exception:
        img = None
    if img is None:
        return {"available": False, "error": "Invalid image file. Upload a JPEG, PNG or WebP image.", "count": 0, "boxes": []}
    status = person_model_status()
    if not status["available"]:
        return {
            "available": False,
            "error": status["error"],
            "count": 0,
            "boxes": [],
            "width": int(img.shape[1]),
            "height": int(img.shape[0]),
            "model": status,
        }
    started = time.time()
    persons = detect_persons(img)
    ppe_available = False
    ppe_dets = []
    ppe_cap = _ppe_cap()
    if ppe_cap.get("available"):
        try:
            from app.ppe import detect_ppe, ppe_model_status
            raw = detect_ppe(img)
            if raw is not None:
                ppe_available = True
                ppe_dets = raw
                ppe_status_info = ppe_model_status()
            else:
                ppe_status_info = ppe_cap.get("error")
        except Exception as exc:
            ppe_status_info = f"PPE detection failed: {exc}"
    else:
        ppe_status_info = ppe_cap.get("reason")
    annotated = annotate_persons(img, persons)
    if ppe_available:
        annotated = _annotate_ppe(annotated, ppe_dets, min_conf=0.5)
    ok, buf = cv2.imencode(".jpg", annotated, [int(cv2.IMWRITE_JPEG_QUALITY), 86])
    b64 = base64.b64encode(buf.tobytes()).decode() if ok else None
    elapsed_ms = int((time.time() - started) * 1000)
    mean_conf = round(sum(p["confidence"] for p in persons) / len(persons), 3) if persons else None
    ppe_rows = [
        {
            "className": label,
            "confidence": conf,
            "box": [int(v) for v in box],
            "status": "Uncertain" if conf < 0.5 else "Detected",
        }
        for label, conf, box in ppe_dets
    ]
    return {
        "available": True,
        "count": len(persons),
        "boxes": persons,
        "meanConfidence": mean_conf,
        "ppeAvailable": ppe_available,
        "ppeDetections": ppe_rows,
        "ppeUncertain": sum(1 for row in ppe_rows if row["status"] == "Uncertain"),
        "annotated_b64": b64,
        "width": int(img.shape[1]),
        "height": int(img.shape[0]),
        "latencyMs": elapsed_ms,
        "model": {
            "name": status["model"], "classes": status["classes"],
            "confidenceThreshold": status["confidenceThreshold"],
        },
        "ppeModel": (
            {
                "name": ppe_cap.get("model"), "dataset": ppe_cap.get("dataset"),
                "license": ppe_cap.get("license"), "confidenceThreshold": ppe_cap.get("confidenceThreshold"),
                "lowConfidenceThreshold": ppe_cap.get("lowConfidenceThreshold"),
            }
            if ppe_available else {"available": False, "reason": ppe_status_info} if not isinstance(ppe_status_info, dict) else ppe_status_info
        ),
        "note": (
            "Person and PPE detectors ran on this single image. Low-confidence PPE boxes are marked Uncertain."
            if ppe_available else
            "Person detector ran on this image. PPE detection is not measured because no trained PPE model is installed."
        ),
    }
