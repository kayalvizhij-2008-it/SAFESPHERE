"""PPE detection (helmet + safety vest) using a YOLO11s model exported to ONNX.

Model: nd_ppe_yolo11s (https://huggingface.co/nduka1999/nd_ppe_yolo11s)
Source repo: https://github.com/Nduka99/ppe_compliance_detection
Classes (index order): 0 hardhat, 1 no-hardhat, 2 vest, 3 no-vest, 4 person
Dataset: Construction Site Safety (Roboflow) + SHWD + Pictor-PPE (~10k images)
Licence: model card lists MIT. The YOLO11s architecture and Ultralytics runtime are
AGPL-3.0. Training datasets keep their own licences (check before redistribution).
Input: 1x3x640x640. Output: 1x9x8400 (4 box coords + 5 class scores). NMS is NOT in the graph.

The model is OPTIONAL. If backend/models/ppe_yolo11s.onnx is absent, PPE stays
reported as unavailable (honest). No fake PPE compliance is ever produced.
"""
import os
import threading
import math

import cv2
import numpy as np

try:
    import onnxruntime as ort
except Exception:  # pragma: no cover
    ort = None

MODEL_PATH = os.environ.get("SAFESPHERE_PPE_ONNX") or os.path.join(
    os.path.dirname(os.path.dirname(__file__)), "models", "ppe_yolo11s.onnx"
)
MODEL_NAME = "nd_ppe_yolo11s (YOLO11s, PPE)"
MODEL_LICENSE = "Model card: MIT. YOLO11s/Ultralytics: AGPL-3.0."
MODEL_DATASET = "Construction Site Safety (Roboflow) + SHWD + Pictor-PPE (~10k images)"
MODEL_DATASET_SOURCE = (
    "https://huggingface.co/nduka1999/nd_ppe_yolo11s#training-data"
)
MODEL_SOURCE = "https://huggingface.co/nduka1999/nd_ppe_yolo11s"
INPUT_SIZE = 640
CONF_THRESHOLD = 0.35       # minimum score kept by the detector
LOW_CONFIDENCE = 0.5        # below this, a detection is marked "Uncertain"
NMS_THRESHOLD = 0.45

# Map model class names to the labels expected by ppe_status().
CLASS_NAMES = ["hardhat", "no-hardhat", "vest", "no-vest", "person"]
LABEL_MAP = {
    "hardhat": "helmet",
    "no-hardhat": "no_helmet",
    "vest": "vest",
    "no-vest": "no_vest",
}

_lock = threading.Lock()
_state = {"checked": False, "session": None, "error": None}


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
                "PPE model file is missing. Expected backend/models/ppe_yolo11s.onnx. "
                "Download from https://huggingface.co/nduka1999/nd_ppe_yolo11s (best.onnx)."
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
            _state["error"] = f"PPE model could not be loaded: {exc}"
            _state["session"] = None
        return _state["session"]


def ppe_model_status():
    session = _load_session()
    return {
        "available": session is not None,
        "model": MODEL_NAME,
        "file": os.path.basename(MODEL_PATH),
        "format": "ONNX",
        "runtime": f"onnxruntime {getattr(ort, '__version__', 'unavailable')}",
        "inputSize": INPUT_SIZE,
        "classes": ", ".join(CLASS_NAMES),
        "confidenceThreshold": CONF_THRESHOLD,
        "lowConfidenceThreshold": LOW_CONFIDENCE,
        "dataset": MODEL_DATASET,
        "datasetSource": MODEL_DATASET_SOURCE,
        "license": MODEL_LICENSE,
        "source": MODEL_SOURCE,
        "error": _state["error"],
    }


def confidence_status(confidence, min_conf=LOW_CONFIDENCE):
    """Mark low-confidence detections as Uncertain."""
    if confidence is None or float(confidence) < float(min_conf):
        return "Uncertain"
    return "Detected"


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


def detect_ppe(img):
    """Return list of (label, conf, box) with labels helmet/no_helmet/vest/no_vest.

    boxes are [x1,y1,x2,y2] in pixel coords. Returns [] if model unavailable.
    Returns None if model could not be loaded (so caller can distinguish).
    """
    session = _load_session()
    if session is None:
        return None
    if img is None or getattr(img, "size", 0) == 0:
        return []
    h, w = img.shape[:2]
    ratio = min(INPUT_SIZE / float(h), INPUT_SIZE / float(w))
    rh, rw = max(1, int(round(h * ratio))), max(1, int(round(w * ratio)))
    padded = np.full((INPUT_SIZE, INPUT_SIZE, 3), 114, np.uint8)
    resized = cv2.resize(img, (rw, rh), interpolation=cv2.INTER_LINEAR)
    padded[:rh, :rw] = resized
    blob = padded[:, :, ::-1].transpose(2, 0, 1).astype(np.float32)[None] / 255.0
    input_name = session.get_inputs()[0].name
    out = session.run(None, {input_name: blob})[0][0]  # [9, 8400]
    if out.ndim != 2 or out.shape[0] < 5:
        return []
    boxes_xywh = out[:4].T  # [8400,4]
    cls_scores = out[4:].T  # [8400,5]
    # decode xywh (center) -> x1y1x2y2, scaled back
    cx = boxes_xywh[:, 0] / ratio
    cy = boxes_xywh[:, 1] / ratio
    bw = boxes_xywh[:, 2] / ratio
    bh = boxes_xywh[:, 3] / ratio
    x1 = cx - bw / 2.0
    y1 = cy - bh / 2.0
    x2 = cx + bw / 2.0
    y2 = cy + bh / 2.0
    # clip
    x1 = np.clip(x1, 0, w)
    y1 = np.clip(y1, 0, h)
    x2 = np.clip(x2, 0, w)
    y2 = np.clip(y2, 0, h)
    confs = cls_scores.max(axis=1)
    cls_ids = cls_scores.argmax(axis=1)
    keep = np.where(confs >= CONF_THRESHOLD)[0]
    if keep.size == 0:
        return []
    boxes = np.stack([x1[keep], y1[keep], x2[keep], y2[keep]], axis=1)
    scores = confs[keep]
    ids = cls_ids[keep]
    idxs = _nms(boxes, scores, NMS_THRESHOLD)
    results = []
    for i in idxs:
        cid = int(ids[i])
        if cid >= len(CLASS_NAMES):
            continue
        name = CLASS_NAMES[cid]
        if name == "person":
            continue
        label = LABEL_MAP.get(name)
        if label is None:
            continue
        b = boxes[i]
        results.append((label, round(float(scores[i]), 3), [int(round(b[0])), int(round(b[1])), int(round(b[2])), int(round(b[3]))]))
    return results


def _inside(item_box, person_box, top, bottom):
    cx, cy = (item_box[0] + item_box[2]) / 2, (item_box[1] + item_box[3]) / 2
    h = person_box[3] - person_box[1]
    return (person_box[0] <= cx <= person_box[2] and
            person_box[1] + top * h <= cy <= person_box[1] + bottom * h)


def ppe_status_detailed(person_box, dets, min_conf=LOW_CONFIDENCE):
    """Return per-item status, confidence and display label for one person box.

    dets: [(label, conf, box)] with labels helmet, no_helmet, vest, no_vest.
    A weak detection below min_conf is reported as uncertain, not missing.
    """
    out = {}
    for item, top, bottom in (("helmet", -0.1, 0.35), ("vest", 0.15, 0.75)):
        relevant = [(c, l, b) for l, c, b in dets
                    if l in (item, "no_" + item) and _inside(b, person_box, top, bottom)]
        strong = [(c, l) for c, l, _ in relevant if c >= min_conf]
        if strong:
            best_conf, best_label = max(strong, key=lambda h: h[0])
            state = "present" if best_label == item else "missing"
            out[item] = {
                "status": state,
                "label": "Present" if state == "present" else "Missing",
                "confidence": round(float(best_conf), 3),
                "box": [int(v) for v in next(b for c, l, b in relevant if c == best_conf and l == best_label)],
            }
        elif relevant:
            best_conf, _, best_box = max(relevant, key=lambda h: h[0])
            out[item] = {
                "status": "uncertain",
                "label": "Uncertain",
                "confidence": round(float(best_conf), 3),
                "box": [int(v) for v in best_box],
                "reason": f"confidence below {min_conf}",
            }
        else:
            out[item] = {
                "status": "uncertain",
                "label": "Uncertain",
                "confidence": None,
                "box": None,
                "reason": "no PPE detection inside the person box",
            }
    return out


def ppe_status(person_box, dets, min_conf=LOW_CONFIDENCE):
    """Return only the status word for each item: present, missing or uncertain."""
    detailed = ppe_status_detailed(person_box, dets, min_conf=min_conf)
    return {item: value["status"] for item, value in detailed.items()}
