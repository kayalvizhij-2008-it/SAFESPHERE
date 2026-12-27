"""SafeSphere Video Intelligence Engine.

Real analysis pipeline on uploaded or library video:
  1. Validate the file (type, size, duration, decodability).
  2. Sample frames evenly (about 1 frame/second, capped to keep CPU use sane).
  3. Detect people with YOLOX-S (ONNX, COCO person class).
  4. Detect helmet and vest with the nd_ppe_yolo11s ONNX model when installed.
  5. Link detections into short tracks (IoU + centre-distance association).
  6. Derive temporal findings only from observable evidence:
       - workers staying in close proximity (image-space heuristic),
       - possible fall or bending (body-box aspect-ratio heuristic),
       - PPE violations that last for the persistence threshold.
     Restricted zones and machine clearance are NOT measured because no camera
     calibration or zone mapping is available for uploaded video.
  7. Score risk with transparent rules (severity is separate from confidence).
  8. Save annotated evidence frames, per-detection rows and reports.
     Detections below the confidence threshold are marked Uncertain.
"""
import asyncio
import csv
import datetime
import io
import ipaddress
import json
import math
import os
import shutil
import socket
import threading
import traceback
import urllib.parse
import urllib.request
import uuid
import xml.sax.saxutils as saxutils
from collections import Counter

import cv2
from fastapi import APIRouter, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool

from app.cv import (
    PERSON_CONF,
    PERSON_NMS,
    annotate_persons,
    detect_persons,
    person_model_status,
)
from app.ppe import (
    CONF_THRESHOLD as PPE_CONF_THRESHOLD,
    LOW_CONFIDENCE as PPE_LOW_CONFIDENCE,
    detect_ppe,
    ppe_model_status,
    ppe_status,
    ppe_status_detailed,
    confidence_status,
)
from app.persistence import confirmed_violations
from app.db import exec_sql, one, q

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(BASE_DIR, "data")
UPLOAD_ROOT = os.path.join(DATA_DIR, "video_uploads")
LIB_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "video_library")

MAX_UPLOAD_BYTES = 200 * 1024 * 1024
MIN_UPLOAD_BYTES = 1024
MAX_DURATION_SEC = 900.0
MAX_FRAMES = 45
TARGET_SAMPLE_FPS = 1.0
ALLOWED_EXT = {
    ".mp4": "video/mp4",
    ".m4v": "video/mp4",
    ".mov": "video/quicktime",
    ".webm": "video/webm",
    ".mkv": "video/x-matroska",
}
EXT_BY_MIME = {
    "video/mp4": ".mp4",
    "video/webm": ".webm",
    "video/quicktime": ".mov",
    "video/x-matroska": ".mkv",
}

# Heuristic thresholds (documented in results so users can read them).
CLOSE_PROXIMITY_RATIO = 1.2      # centre distance / mean body height
CLOSE_MIN_SAMPLES = 2
FALL_UPRIGHT_RATIO = 1.25        # height / width
FALL_LOW_RATIO = 0.95            # width / height
FALL_MIN_UPRIGHT_SAMPLES = 2

# Score thresholds: LOW 0-24.9, MEDIUM 25-49.9, HIGH 50-74.9, CRITICAL 75-100.
SEVERITY_BASE = {"low": 10.0, "medium": 25.0, "high": 50.0, "critical": 80.0}
RISK_THRESHOLDS = {"medium": 25.0, "high": 50.0, "critical": 75.0}
EXTRA_FINDING_POINTS = 10.0
STAGE_STEPS = [
    ("queued", "Queued"),
    ("open", "Open video"),
    ("detect", "Detect people"),
    ("track", "Track people"),
    ("events", "Temporal events"),
    ("risk", "Risk assessment"),
    ("evidence", "Evidence frames"),
    ("done", "Report ready"),
]

router = APIRouter(prefix="/api/video-analysis", tags=["video-analysis"])

_loop = None
_cancel_flags = {}
_active_lock = threading.Lock()


class ValidationError(Exception):
    def __init__(self, message, status_code=400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class AnalysisCancelled(Exception):
    pass


class AnalysisError(Exception):
    pass


# --------------------------------------------------------------------------
# helpers
# --------------------------------------------------------------------------
def now_iso():
    return datetime.datetime.now().isoformat(timespec="seconds")


def _raw(sid):
    return one("SELECT * FROM video_sessions WHERE id=?", (sid,))


def _json_load(value, default):
    if not value:
        return default
    try:
        return json.loads(value)
    except Exception:
        return default


def _public_session(row, with_events=False):
    """Convert a DB row to the public API shape. Internal paths never leave the server."""
    meta = _json_load(row.get("meta"), {})
    private = {k: meta.get(k) for k in ("_file", "_dir", "_cover") if k in meta}
    public_meta = {k: v for k, v in meta.items() if not k.startswith("_")}
    summary = _json_load(row.get("summary"), {})
    risk = _json_load(row.get("risk"), {})
    sid = row["id"]
    cover_name = private.get("_cover")
    out = {
        "id": sid,
        "title": row.get("title"),
        "filename": row.get("filename"),
        "source": row.get("source"),
        "sourceRef": row.get("source_ref"),
        "mime": row.get("mime"),
        "sizeBytes": row.get("size_bytes"),
        "sha256": row.get("sha256"),
        "duration": row.get("duration"),
        "width": row.get("width"),
        "height": row.get("height"),
        "fps": row.get("fps"),
        "status": row.get("status"),
        "progress": row.get("progress") or 0,
        "stage": row.get("stage"),
        "stageLabel": row.get("stage_label"),
        "error": row.get("error"),
        "createdAt": row.get("created_at"),
        "startedAt": row.get("started_at"),
        "completedAt": row.get("completed_at"),
        "meta": public_meta,
        "summary": summary,
        "risk": risk,
        "mediaUrl": f"/api/video-analysis/sessions/{sid}/media",
        "posterUrl": f"/api/video-analysis/sessions/{sid}/poster",
        "coverReady": bool(cover_name and os.path.isfile(os.path.join(private.get("_dir", ""), cover_name))) if private.get("_dir") else False,
        "reportUrls": {
            "json": f"/api/video-analysis/sessions/{sid}/report?format=json",
            "csv": f"/api/video-analysis/sessions/{sid}/report?format=csv",
            "pdf": f"/api/video-analysis/sessions/{sid}/report?format=pdf",
        },
    }
    if with_events:
        out["events"] = list_events(sid)
    return out


def _event_public(row):
    confidence = row["confidence"]
    det_status = row.get("detection_status") or confidence_status(confidence)
    return {
        "id": row["id"],
        "sessionId": row["session_id"],
        "kind": row["kind"],
        "title": row["title"],
        "severity": row["severity"],
        "riskScore": row["risk_score"],
        "riskCategory": row["risk_category"],
        "confidence": confidence,
        "confidenceStatus": det_status,
        "className": row.get("class_name"),
        "box": _json_load(row.get("box"), None),
        "method": row["method"],
        "frameIndex": row["frame_index"],
        "frameTime": row["frame_time"],
        "startTime": row["start_time"],
        "endTime": row["end_time"],
        "trackingIds": _json_load(row["tracking_ids"], []),
        "evidenceUrl": (
            f"/api/video-analysis/sessions/{row['session_id']}/evidence/{row['id']}"
            if row.get("evidence_frame") else None
        ),
        "explanation": row["explanation"],
        "factors": _json_load(row["factors"], []),
        "recommendation": row["recommendation"],
        "reviewStatus": row["review_status"] or "unreviewed",
        "reviewNote": row["review_note"],
        "reviewedAt": row["reviewed_at"],
    }


def list_events(sid):
    rows = q(
        "SELECT * FROM video_events WHERE session_id=? ORDER BY start_time ASC, id ASC", (sid,)
    )
    return [_event_public(r) for r in rows]


def _detection_public(row):
    sid = row["session_id"]
    frame_index = row["frame_index"]
    return {
        "id": row["id"],
        "sessionId": sid,
        "frameIndex": frame_index,
        "timestamp": row["timestamp"],
        "className": row["class_name"],
        "confidence": row["confidence"],
        "box": _json_load(row["box"], []),
        "trackId": row["track_id"],
        "status": row["status"] or confidence_status(row["confidence"]),
        "lowConfidence": (row["status"] or confidence_status(row["confidence"])) == "Uncertain",
        "evidenceFrame": row["evidence_frame"],
        "evidenceUrl": (
            f"/api/video-analysis/sessions/{sid}/frames/{frame_index}"
            if row.get("evidence_frame") else None
        ),
    }


def list_detections(sid):
    rows = q(
        "SELECT * FROM video_detections WHERE session_id=? ORDER BY timestamp ASC, frame_index ASC, id ASC",
        (sid,),
    )
    return [_detection_public(r) for r in rows]


def _notify(payload):
    if _loop is None:
        return
    try:
        from app.ws import hub

        asyncio.run_coroutine_threadsafe(hub.broadcast({"type": "video_session", "data": payload}), _loop)
    except Exception:
        pass


def bind_loop(loop):
    global _loop
    _loop = loop


def _progress(sid, stage, label, progress, broadcast=True, **extra):
    sets = ["stage=?", "stage_label=?", "progress=?"]
    params = [stage, label, int(max(0, min(100, progress)))]
    for key, value in extra.items():
        sets.append(f"{key}=?")
        params.append(value)
    params.append(sid)
    exec_sql(f"UPDATE video_sessions SET {', '.join(sets)} WHERE id=?", tuple(params))
    if broadcast:
        _notify({"id": sid, "stage": stage, "stageLabel": label, "progress": int(progress), **extra})


def _audit(action, target, note):
    try:
        exec_sql(
            "INSERT INTO audit VALUES (?,?,?,?,?,?)",
            ("A-" + uuid.uuid4().hex[:8], now_iso(), "system", action, target, note),
        )
    except Exception:
        pass


# --------------------------------------------------------------------------
# library
# --------------------------------------------------------------------------
def _library_raw():
    path = os.path.join(LIB_DIR, "library.json")
    if not os.path.isfile(path):
        return []
    data = _json_load(open(path, encoding="utf-8").read(), [])
    return data if isinstance(data, list) else []


def library_list():
    out = []
    for clip in _library_raw():
        file_ok = os.path.isfile(os.path.join(LIB_DIR, clip.get("file", "")))
        out.append(
            {
                "id": clip["id"],
                "label": clip.get("label", clip["id"]),
                "title": clip.get("title"),
                "description": clip.get("description", ""),
                "license": clip.get("license"),
                "licenseUrl": clip.get("license_url"),
                "author": clip.get("author"),
                "attribution": clip.get("attribution", ""),
                "sourcePage": clip.get("source_page"),
                "duration": clip.get("duration"),
                "width": clip.get("width"),
                "height": clip.get("height"),
                "sizeBytes": clip.get("size_bytes"),
                "note": clip.get("note", ""),
                "available": file_ok,
                "fileUrl": f"/api/video-analysis/library/{clip['id']}/file" if file_ok else None,
                "posterUrl": f"/api/video-analysis/library/{clip['id']}/poster" if file_ok else None,
            }
        )
    return out


def _library_clip(clip_id):
    for clip in _library_raw():
        if clip["id"] == clip_id:
            return clip
    return None


# --------------------------------------------------------------------------
# validation and import
# --------------------------------------------------------------------------
def _probe_video(path):
    """Read video metadata with OpenCV. Raise ValidationError when it cannot be decoded."""
    if not os.path.isfile(path):
        raise ValidationError("Video file was not found after saving.")
    cap = cv2.VideoCapture(path)
    if not cap.isOpened():
        raise ValidationError(
            "This file could not be opened as video. Use MP4 (H.264), WebM or MOV.", 415
        )
    fps = float(cap.get(cv2.CAP_PROP_FPS) or 0.0)
    frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
    ok, probe_frame = cap.read()
    cap.release()
    if not ok or probe_frame is None or width <= 0 or height <= 0:
        raise ValidationError(
            "The first frame of this video could not be decoded. The file may be corrupt or use an unsupported codec.", 415
        )
    duration = frame_count / fps if fps > 0 and frame_count > 0 else 0.0
    if duration <= 0.0:
        raise ValidationError("The duration of this video could not be read. The file may be incomplete.")
    if duration > MAX_DURATION_SEC:
        raise ValidationError(
            f"Video is {duration:.0f}s long. The limit is {int(MAX_DURATION_SEC)}s (15 minutes) per analysis.", 400
        )
    if fps <= 0:
        fps = 25.0
    return {
        "fps": round(fps, 2),
        "frame_count": frame_count,
        "width": width,
        "height": height,
        "duration": round(duration, 2),
    }


def _insert_session(
    *, title, filename, source, source_ref, mime, size_bytes, sha256, video_path, meta, status="ready"
):
    sid = "VID-" + uuid.uuid4().hex[:8].upper()
    sdir = os.path.join(UPLOAD_ROOT, sid)
    os.makedirs(sdir, exist_ok=True)
    # Move the validated temp file into the session folder.
    ext = os.path.splitext(video_path)[1].lower()
    dest = os.path.join(sdir, "source" + ext)
    if os.path.abspath(video_path) != os.path.abspath(dest):
        shutil.move(video_path, dest)
    info = _probe_video(dest)
    meta = dict(meta or {})
    meta["_file"] = dest
    meta["_dir"] = sdir
    meta["analysisParams"] = {
        "targetSampleFps": TARGET_SAMPLE_FPS,
        "maxFrames": MAX_FRAMES,
        "personConfidenceThreshold": PERSON_CONF,
        "personNmsThreshold": PERSON_NMS,
        "closeProximityRatio": CLOSE_PROXIMITY_RATIO,
        "closeMinimumSamples": CLOSE_MIN_SAMPLES,
        "fallUprightHeightWidthRatio": FALL_UPRIGHT_RATIO,
        "fallLowWidthHeightRatio": FALL_LOW_RATIO,
        "fallMinimumUprightSamples": FALL_MIN_UPRIGHT_SAMPLES,
    }
    exec_sql(
        """INSERT INTO video_sessions
        (id,title,filename,source,source_ref,mime,size_bytes,sha256,duration,width,height,fps,status,progress,
         stage,stage_label,error,created_at,started_at,completed_at,meta,summary,risk)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (
            sid, title, filename, source, source_ref, mime, size_bytes, sha256,
            info["duration"], info["width"], info["height"], info["fps"], status, 0,
            "queued", "Ready for analysis", None, now_iso(), None, None,
            json.dumps(meta), json.dumps({}), json.dumps({}),
        ),
    )
    _audit("video_import", sid, f"{source}: {filename}")
    return _public_session(_raw(sid))


def _clean_filename(filename):
    base = os.path.basename((filename or "video").replace("\\", "/")).strip() or "video"
    base = "".join(ch for ch in base if ch.isprintable() and ch not in '<>:"|?*')
    if len(base) > 140:
        stem, ext = os.path.splitext(base)
        base = stem[: 140 - len(ext)] + ext
    return base


def _validate_and_store(filename, data, source, source_ref, extra_meta, require_min=True):
    filename = _clean_filename(filename)
    if not data:
        raise ValidationError("The video file is empty.")
    if require_min and len(data) < MIN_UPLOAD_BYTES:
        raise ValidationError("The video file is too small to be a valid clip.")
    if len(data) > MAX_UPLOAD_BYTES:
        raise ValidationError(
            f"File is larger than the {MAX_UPLOAD_BYTES // (1024 * 1024)} MB upload limit.", 413
        )
    ext = os.path.splitext(filename)[1].lower()
    if ext not in ALLOWED_EXT:
        raise ValidationError(
            f"Unsupported file type '{ext or 'unknown'}'. Use MP4, MOV, WebM or MKV video.", 415
        )
    os.makedirs(UPLOAD_ROOT, exist_ok=True)
    tmp_dir = os.path.join(UPLOAD_ROOT, "_incoming")
    os.makedirs(tmp_dir, exist_ok=True)
    tmp_path = os.path.join(tmp_dir, uuid.uuid4().hex + ext)
    with open(tmp_path, "wb") as fh:
        fh.write(data)
    try:
        info = _probe_video(tmp_path)
        if info["duration"] < 0.5:
            raise ValidationError("Video is shorter than 1 second. Upload a clip of at least 1 second.")
        if info["width"] < 64 or info["height"] < 64:
            raise ValidationError("Video resolution is too small. Use at least 64×64 pixels.")
        title = os.path.splitext(filename)[0].replace("_", " ").replace("-", " ").strip() or "Uploaded video"
        title = title[:80]
        import hashlib

        sha256 = hashlib.sha256(data).hexdigest()
        meta = dict(extra_meta or {})
        meta["video"] = {"fps": info["fps"], "frameCount": info["frame_count"]}
        meta["capabilities"] = video_analysis_capabilities()
        return _insert_session(
            title=title,
            filename=filename,
            source=source,
            source_ref=source_ref,
            mime=ALLOWED_EXT[ext],
            size_bytes=len(data),
            sha256=sha256,
            video_path=tmp_path,
            meta=meta,
        )
    except Exception:
        if os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass
        raise


def import_upload(filename, data):
    return _validate_and_store(
        filename, data, "upload", None,
        {"originNote": "Uploaded by the user. Stored locally on this server."},
    )


def import_library(clip_id):
    clip = _library_clip(clip_id)
    if not clip:
        raise ValidationError("Demo clip was not found.", 404)
    path = os.path.join(LIB_DIR, clip["file"])
    if not os.path.isfile(path):
        raise ValidationError("Demo clip file is missing on the server.", 404)
    with open(path, "rb") as fh:
        data = fh.read()
    library_meta = {
        "isLibraryClip": True,
        "title": clip.get("title"),
        "label": clip.get("label"),
        "license": clip.get("license"),
        "licenseUrl": clip.get("license_url"),
        "author": clip.get("author"),
        "attribution": clip.get("attribution"),
        "sourcePage": clip.get("source_page"),
        "originalDescription": clip.get("description"),
        "originNote": "Licensed third-party demo clip from Wikimedia Commons. Not footage of a SafeSphere facility.",
    }
    session = _validate_and_store(
        clip["file"], data, "library", clip.get("source_page"), library_meta
    )
    if clip.get("source_page"):
        exec_sql("UPDATE video_sessions SET source_ref=? WHERE id=?", (clip["source_page"], session["id"]))
    return get_session(session["id"])


def _check_public_url(url):
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ValidationError("Enter a full http:// or https:// video URL.")
    try:
        infos = socket.getaddrinfo(parsed.hostname, parsed.port or (443 if parsed.scheme == "https" else 80))
    except socket.gaierror:
        raise ValidationError("The video URL host could not be resolved.")
    for family, _, _, _, sockaddr in infos:
        ip = ipaddress.ip_address(sockaddr[0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
            raise ValidationError("Only public internet URLs are allowed. Local and private network addresses are blocked.")
    return parsed


def import_url(url):
    url = (url or "").strip()
    if not url:
        raise ValidationError("Enter a video URL.")
    parsed = _check_public_url(url)
    req = urllib.request.Request(url, headers={"User-Agent": "SafeSphereVideoImport/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=25) as resp:
            ctype = (resp.headers.get("Content-Type") or "").split(";")[0].strip().lower()
            length = resp.headers.get("Content-Length")
            if length and int(length) > MAX_UPLOAD_BYTES:
                raise ValidationError(
                    f"Remote file is larger than the {MAX_UPLOAD_BYTES // (1024 * 1024)} MB limit.", 413
                )
            if ctype and not (ctype.startswith("video/") or ctype == "application/octet-stream"):
                raise ValidationError(f"The URL did not return a video (Content-Type: {ctype}).", 415)
            ext = os.path.splitext(parsed.path)[1].lower()
            if ext not in ALLOWED_EXT:
                if ctype in EXT_BY_MIME:
                    ext = EXT_BY_MIME[ctype]
                elif ctype == "application/octet-stream" and ext in ("", ".bin") and any(
                    ext2 in parsed.path.lower() for ext2 in ALLOWED_EXT
                ):
                    ext = next(e for e in ALLOWED_EXT if e in parsed.path.lower())
                else:
                    raise ValidationError(
                        "The URL must point to an MP4, MOV, WebM or MKV file (direct video link).", 415
                    )
            chunks, total = [], 0
            while True:
                chunk = resp.read(1024 * 1024)
                if not chunk:
                    break
                total += len(chunk)
                if total > MAX_UPLOAD_BYTES:
                    raise ValidationError(
                        f"Remote file is larger than the {MAX_UPLOAD_BYTES // (1024 * 1024)} MB limit.", 413
                    )
                chunks.append(chunk)
            data = b"".join(chunks)
            name = os.path.basename(parsed.path) or ("remote-video" + ext)
            if not name.lower().endswith(ext):
                name += ext
            final_url = resp.geturl()
    except ValidationError:
        raise
    except Exception as exc:
        raise ValidationError(f"Could not download the video URL: {exc}")
    return _validate_and_store(
        name, data, "url", final_url,
        {
            "sourceUrl": final_url,
            "originNote": "Imported by the user from an external URL. SafeSphere did not verify the content or its license.",
        },
    )


# --------------------------------------------------------------------------
# sessions
# --------------------------------------------------------------------------
def list_sessions():
    rows = q("SELECT * FROM video_sessions ORDER BY created_at DESC, id DESC")
    return [_public_session(r) for r in rows]


def get_session(sid):
    row = _raw(sid)
    if not row:
        raise HTTPException(status_code=404, detail="Analysis session was not found.")
    return _public_session(row, with_events=True)


def get_status(sid):
    row = _raw(sid)
    if not row:
        raise HTTPException(status_code=404, detail="Analysis session was not found.")
    return {
        "id": sid,
        "status": row["status"],
        "progress": row["progress"] or 0,
        "stage": row["stage"],
        "stageLabel": row["stage_label"],
        "error": row["error"],
        "startedAt": row["started_at"],
        "completedAt": row["completed_at"],
        "steps": [{"key": k, "label": v} for k, v in STAGE_STEPS],
        "eventCount": (one("SELECT COUNT(*) AS n FROM video_events WHERE session_id=?", (sid,)) or {}).get("n", 0),
    }


def delete_session(sid):
    row = _raw(sid)
    if not row:
        raise HTTPException(status_code=404, detail="Analysis session was not found.")
    meta = _json_load(row.get("meta"), {})
    flag = _cancel_flags.get(sid)
    if flag is not None:
        flag.set()
    exec_sql("DELETE FROM video_events WHERE session_id=?", (sid,))
    exec_sql("DELETE FROM video_detections WHERE session_id=?", (sid,))
    exec_sql("DELETE FROM video_sessions WHERE id=?", (sid,))
    if flag is None:
        sdir = meta.get("_dir")
        if sdir and os.path.isdir(sdir):
            shutil.rmtree(sdir, ignore_errors=True)
    _cancel_flags.pop(sid, None)
    _audit("video_delete", sid, "Session, events and local files deleted")
    return {"ok": True, "id": sid}


class ReviewUpdate(BaseModel):
    status: str = "unreviewed"
    note: str | None = None


def review_event(sid, eid, body):
    if body.status not in ("unreviewed", "acknowledged", "dismissed", "escalated"):
        raise HTTPException(status_code=400, detail="Review status must be unreviewed, acknowledged, dismissed or escalated.")
    row = one("SELECT * FROM video_events WHERE session_id=? AND id=?", (sid, eid))
    if not row:
        raise HTTPException(status_code=404, detail="Finding was not found.")
    note = (body.note or "").strip()[:500] or None
    exec_sql(
        "UPDATE video_events SET review_status=?, review_note=?, reviewed_at=? WHERE id=?",
        (body.status, note, now_iso(), eid),
    )
    updated = _event_public(one("SELECT * FROM video_events WHERE id=?", (eid,)))
    _notify({"id": sid, "eventReviewed": eid, "reviewStatus": body.status})
    return updated


def _ppe_cap_for_video():
    try:
        st = ppe_model_status()
    except Exception as exc:
        return {"available": False, "reason": f"PPE module could not be loaded: {exc}"}
    if st["available"]:
        return {
            "available": True,
            "model": st["model"],
            "license": st["license"],
            "dataset": st.get("dataset"),
            "datasetSource": st.get("datasetSource"),
            "classes": st["classes"],
            "confidenceThreshold": st["confidenceThreshold"],
            "lowConfidenceThreshold": st.get("lowConfidenceThreshold"),
            "source": st.get("source"),
            "note": "Helmet and vest detection per person. Low-confidence boxes are marked Uncertain. Model card: MIT. YOLO11s/Ultralytics: AGPL-3.0.",
        }
    return {
        "available": False,
        "reason": st.get("error") or "No trained PPE model installed.",
        "model": st.get("model"), "dataset": st.get("dataset"),
        "license": st.get("license"), "source": st.get("source"),
    }

def video_analysis_capabilities():
    status = person_model_status()
    return {
        "personDetection": {
            "available": status["available"],
            "model": status["model"],
            "license": status["license"],
            "classes": status["classes"],
            "confidenceThreshold": status["confidenceThreshold"],
            "note": "Each sampled frame is checked for people.",
        },
        "tracking": {"available": status["available"], "method": "IoU + centre distance association"},
        "ppeDetection": _ppe_cap_for_video(),
        "zoneMapping": {
            "available": False,
            "reason": "No camera-to-facility mapping is configured for uploaded video. Restricted-zone events are not generated.",
        },
        "machineProximity": {
            "available": False,
            "reason": "Machine detection and camera calibration are not configured. Machine clearance is not measured.",
        },
        "fallDetection": {
            "available": status["available"],
            "method": "Body-box aspect ratio heuristic. Low certainty. Requires human review.",
        },
        "closeProximity": {
            "available": status["available"],
            "method": "Image-space distance between workers, scaled by body height. Not a metric measurement.",
        },
        "calibration": {
            "available": False,
            "reason": "Camera calibration is not configured. Pixel distances are not converted to metres.",
        },
        "supportedFormats": ["mp4", "m4v", "mov", "webm", "mkv"],
        "maxUploadMB": MAX_UPLOAD_BYTES // (1024 * 1024),
        "maxDurationSeconds": int(MAX_DURATION_SEC),
        "sampling": {"targetFps": TARGET_SAMPLE_FPS, "maxFrames": MAX_FRAMES},
    }


# --------------------------------------------------------------------------
# analysis worker
# --------------------------------------------------------------------------
def start_analysis(sid):
    row = _raw(sid)
    if not row:
        raise HTTPException(status_code=404, detail="Analysis session was not found.")
    if row["status"] in ("processing", "queued"):
        return _public_session(row)
    meta = _json_load(row.get("meta"), {})
    if not meta.get("_file") or not os.path.isfile(meta["_file"]):
        raise HTTPException(status_code=400, detail="Source video file is missing. Upload the clip again.")
    status = person_model_status()
    if not status["available"]:
        raise HTTPException(status_code=503, detail=status["error"] or "Person detection model is unavailable.")
    exec_sql("DELETE FROM video_events WHERE session_id=?", (sid,))
    exec_sql("DELETE FROM video_detections WHERE session_id=?", (sid,))
    flag = threading.Event()
    _cancel_flags[sid] = flag
    exec_sql(
        "UPDATE video_sessions SET status='queued', progress=0, stage='queued', stage_label='Queued', error=NULL, "
        "started_at=NULL, completed_at=NULL, summary=?, risk=? WHERE id=?",
        (json.dumps({}), json.dumps({}), sid),
    )
    t = threading.Thread(target=_analysis_thread, args=(sid, flag), name=f"video-{sid}", daemon=True)
    t.start()
    _notify({"id": sid, "status": "queued", "stage": "queued", "stageLabel": "Queued", "progress": 0})
    return get_session(sid)


def _analysis_thread(sid, flag):
    loop = None
    try:
        loop = asyncio.new_event_loop()
        loop.run_until_complete(_run_pipeline(sid))
    except AnalysisCancelled:
        pass
    finally:
        if loop is not None:
            try:
                loop.close()
            except Exception:
                pass


async def _run_pipeline(sid):
    """Run the blocking pipeline in a worker thread, then tidy up."""
    await run_in_threadpool(_pipeline_blocking, sid)


def _iou(a, b):
    x1, y1 = max(a[0], b[0]), max(a[1], b[1])
    x2, y2 = min(a[2], b[2]), min(a[3], b[3])
    inter = max(0, x2 - x1) * max(0, y2 - y1)
    if inter <= 0:
        return 0.0
    area_a = max(1, (a[2] - a[0]) * (a[3] - a[1]))
    area_b = max(1, (b[2] - b[0]) * (b[3] - b[1]))
    return inter / float(area_a + area_b - inter)


def _track_detections(frames):
    """Link detections across sampled frames. Returns (tracks, frames with trackId set)."""
    tracks = {}
    next_id = 1
    active = []  # (tid, box) from previous sampled frame that had detections
    for fr in frames:
        dets = fr["detections"]
        used_tracks, used_dets, matches = set(), set(), []
        for di, det in enumerate(dets):
            box = det["box"]
            dh = max(box[3] - box[1], 1)
            cx, cy = (box[0] + box[2]) / 2.0, (box[1] + box[3]) / 2.0
            for tid, pbox, ptime in active:
                p_gap = fr["time"] - ptime
                if p_gap > 4.0 * fr.get("step", 1.0) + 2.5:
                    continue
                iou = _iou(box, pbox)
                pm = max(pbox[3] - pbox[1], 1)
                pcx, pcy = (pbox[0] + pbox[2]) / 2.0, (pbox[1] + pbox[3]) / 2.0
                cd = math.hypot(cx - pcx, cy - pcy) / float(max(dh, pm))
                if iou >= 0.2 or cd <= 0.6:
                    matches.append((iou + (0.5 - min(cd, 0.5)) if cd <= 0.6 else iou, tid, di))
        matches.sort(key=lambda m: m[0], reverse=True)
        for score, tid, di in matches:
            if tid in used_tracks or di in used_dets:
                continue
            used_tracks.add(tid)
            used_dets.add(di)
            det = dets[di]
            fr["detections"][di]["trackId"] = tid
            tr = tracks[tid]
            tr["hits"] += 1
            tr["lastTime"] = fr["time"]
            tr["lastBox"] = det["box"]
            tr["confSum"] += det["confidence"]
            tr["maxConf"] = max(tr["maxConf"], det["confidence"])
            tr["frames"].append(fr["index"])
        new_active = []
        for di, det in enumerate(dets):
            if di not in used_dets:
                tid = f"T{next_id:02d}"
                next_id += 1
                tr = {
                    "id": tid,
                    "firstTime": fr["time"],
                    "lastTime": fr["time"],
                    "firstBox": det["box"],
                    "lastBox": det["box"],
                    "hits": 1,
                    "confSum": det["confidence"],
                    "maxConf": det["confidence"],
                    "frames": [fr["index"]],
                }
                tracks[tid] = tr
                fr["detections"][di]["trackId"] = tid
                used_dets.add(di)
        for tid in used_tracks:
            boxes = [
                d["box"] for d in dets if d.get("trackId") == tid
            ]
            if boxes:
                new_active.append((tid, boxes[0], fr["time"]))
        for di in used_dets:
            tid = dets[di].get("trackId")
            if tid and not any(a[0] == tid for a in new_active):
                new_active.append((tid, dets[di]["box"], fr["time"]))
        active = new_active
    return tracks, frames


def _annotate_ppe_frame(img, ppe_dets):
    """Draw PPE boxes on an evidence frame. Weak boxes are labelled Uncertain."""
    out = img.copy()
    for label, conf, box in ppe_dets or []:
        x1, y1, x2, y2 = [int(v) for v in box]
        uncertain = confidence_status(conf, PPE_LOW_CONFIDENCE) == "Uncertain"
        color = (120, 120, 120) if uncertain else ((80, 190, 100) if label in ("helmet", "vest") else (70, 100, 230))
        cv2.rectangle(out, (x1, y1), (x2, y2), color, 2, cv2.LINE_AA)
        text = f"{label} {conf:.2f}" + (" Uncertain" if uncertain else "")
        (tw, th), _ = cv2.getTextSize(text, cv2.FONT_HERSHEY_SIMPLEX, 0.45, 1)
        ty = min(out.shape[0] - 1, y2 + th + 8)
        cv2.rectangle(out, (x1, ty - th - 6), (min(out.shape[1] - 1, x1 + tw + 8), ty + 4), (9, 10, 13), -1)
        cv2.putText(out, text, (x1 + 4, ty - 1), cv2.FONT_HERSHEY_SIMPLEX, 0.45, color, 1, cv2.LINE_AA)
    return out


def _track_for_ppe_box(box, person_dets):
    cx, cy = (box[0] + box[2]) / 2.0, (box[1] + box[3]) / 2.0
    for d in person_dets or []:
        b = d.get("box") or []
        if len(b) == 4 and b[0] <= cx <= b[2] and b[1] <= cy <= b[3]:
            return d.get("trackId")
    return None


def _category_from_score(score):
    if score >= RISK_THRESHOLDS["critical"]:
        return "CRITICAL"
    if score >= RISK_THRESHOLDS["high"]:
        return "HIGH"
    if score >= RISK_THRESHOLDS["medium"]:
        return "MEDIUM"
    return "LOW"


def _assess_risk(severity, duration):
    base = SEVERITY_BASE.get(severity, SEVERITY_BASE["medium"])
    duration_factor = 1.0 + min(0.4, max(0.0, duration - 2.0) * 0.05)
    score = round(min(100.0, base * duration_factor), 1)
    return score, _category_from_score(score), duration_factor


def _derive_events(frames, tracks, interval):
    events = []
    frames_by_index = {f["index"]: f for f in frames}

    # --- close proximity between tracked workers (image-space heuristic) ---
    close_hits = {}
    for fr in frames:
        dets = [d for d in fr["detections"] if d.get("trackId")]
        for i in range(len(dets)):
            for j in range(i + 1, len(dets)):
                a, b = dets[i], dets[j]
                ba, bb = a["box"], b["box"]
                ha, hb = ba[3] - ba[1], bb[3] - bb[1]
                if ha < 0.05 * fr["height"] or hb < 0.05 * fr["height"]:
                    continue
                cax, cay = (ba[0] + ba[2]) / 2.0, (ba[1] + ba[3]) / 2.0
                cbx, cby = (bb[0] + bb[2]) / 2.0, (bb[1] + bb[3]) / 2.0
                ratio = math.hypot(cax - cbx, cay - cby) / max(1.0, (ha + hb) / 2.0)
                if ratio < CLOSE_PROXIMITY_RATIO:
                    key = (a["trackId"], b["trackId"])
                    close_hits.setdefault(key, []).append(
                        {
                            "frame": fr, "ratio": ratio,
                            "conf": (a["confidence"] + b["confidence"]) / 2.0,
                            "hAspect": (ha / max(1.0, ba[2] - ba[0]), hb / max(1.0, bb[2] - bb[0])),
                        }
                    )
    episodes = []
    for (t1, t2), hits in sorted(close_hits.items()):
        hits.sort(key=lambda h: h["frame"]["index"])
        cur = []
        for h in hits:
            if cur and (h["frame"]["index"] - cur[-1]["frame"]["index"] > 2 or h["frame"]["time"] - cur[-1]["frame"]["time"] > interval * 2.5):
                episodes.append((cur, t1, t2))
                cur = []
            cur.append(h)
        if cur:
            episodes.append((cur, t1, t2))
    for hits, t1, t2 in episodes:
        first, last = hits[0]["frame"], hits[-1]["frame"]
        samples = len(hits)
        if samples < CLOSE_MIN_SAMPLES:
            continue
        duration = round(max(0.0, last["time"] - first["time"]) + interval, 2)
        min_ratio = min(h["ratio"] for h in hits)
        confidences = []
        for h in hits:
            for d in h["frame"]["detections"]:
                if d.get("trackId") in (t1, t2):
                    confidences.append(d["confidence"])
        confidence = round(sum(confidences) / len(confidences), 3) if confidences else None
        severity = "medium" if (duration >= 2.0 or min_ratio < 0.7) else "low"
        score, category, factor = _assess_risk(severity, duration)
        first_person = next((d for d in first["detections"] if d.get("trackId") in (t1, t2)), None)
        events.append(
            {
                "kind": "proximity",
                "title": "Workers in close proximity",
                "severity": severity,
                "confidence": confidence,
                "className": "person",
                "box": first_person["box"] if first_person else None,
                "method": "heuristic",
                "frameIndex": first["index"],
                "frameTime": first["time"],
                "startTime": round(first["time"], 2),
                "endTime": round(last["time"], 2),
                "duration": duration,
                "trackingIds": [t1, t2],
                "riskScore": score,
                "riskCategory": category,
                "explanation": (
                    f"In {samples} sampled frames from {first['time']:.1f}s to {last['time']:.1f}s, "
                    f"tracked workers {t1} and {t2} stayed close. Their centre distance fell to "
                    f"{min_ratio:.2f}× their average body height (threshold {CLOSE_PROXIMITY_RATIO}×). "
                    "This is an image-space heuristic. It does not measure machine clearance or a physical distance in metres."
                ),
                "factors": [
                    {"label": "Closest relative distance", "value": f"{min_ratio:.2f} × body height"},
                    {"label": "Duration in view", "value": f"{duration:.1f} s"},
                    {"label": "Supporting frames", "value": samples},
                    {"label": "Workers involved", "value": "2"},
                    {"label": "Method", "value": "Image-space proximity heuristic (no calibration)"},
                ],
                "recommendation": (
                    "Review the video at this timestamp. Check whether the workers were in a walkway, near moving equipment or just passing each other. "
                    "Use site rules and a supervisor's judgement before raising an incident."
                ),
            }
        )

    # --- possible fall or bending (body-box aspect-ratio heuristic) ---
    for tid, tr in sorted(tracks.items()):
        seq = tr["frames"]
        upright_run = 0
        emitted = False
        for pos, fidx in enumerate(seq):
            fr = frames_by_index.get(fidx)
            if not fr:
                continue
            det = next((d for d in fr["detections"] if d.get("trackId") == tid), None)
            if not det:
                continue
            box = det["box"]
            w = max(1.0, box[2] - box[0])
            h = max(1.0, box[3] - box[1])
            h_over_w = h / w
            if h_over_w >= FALL_UPRIGHT_RATIO:
                upright_run += 1
                continue
            low_over_h = w / h
            if upright_run >= FALL_MIN_UPRIGHT_SAMPLES and low_over_h >= 1.0 / FALL_LOW_RATIO:
                # Need one more supporting low sample if the track continues.
                next_low = 0
                for nidx in seq[pos + 1 : pos + 3]:
                    nfr = frames_by_index.get(nidx)
                    if not nfr:
                        continue
                    ndet = next((d for d in nfr["detections"] if d.get("trackId") == tid), None)
                    if ndet:
                        nw, nh = max(1.0, ndet["box"][2] - ndet["box"][0]), max(1.0, ndet["box"][3] - ndet["box"][1])
                        if nw / nh >= 1.0 / FALL_LOW_RATIO:
                            next_low += 1
                if next_low >= 1 or pos == len(seq) - 1:
                    confs = [det["confidence"]]
                    for nidx in seq[pos + 1 : pos + 3]:
                        nfr = frames_by_index.get(nidx)
                        ndet = next((d for d in nfr["detections"] if d.get("trackId") == tid), None) if nfr else None
                        if ndet:
                            confs.append(ndet["confidence"])
                    confidence = round(sum(confs) / len(confs), 3)
                    start_t = tr["firstTime"]
                    duration = round(max(interval, fr["time"] - start_t + interval), 2)
                    score, category, factor = _assess_risk("medium", duration)
                    events.append(
                        {
                            "kind": "hazard",
                            "title": "Possible fall or bending — needs review",
                            "severity": "medium",
                            "confidence": confidence,
                            "className": "person",
                            "box": det["box"],
                            "method": "heuristic",
                            "frameIndex": fr["index"],
                            "frameTime": fr["time"],
                            "startTime": round(start_t, 2),
                            "endTime": round(fr["time"], 2),
                            "duration": duration,
                            "trackingIds": [tid],
                            "riskScore": score,
                            "riskCategory": category,
                            "explanation": (
                                f"Worker track {tid} was upright in {upright_run} earlier samples, then the body box became wide "
                                f"(width {low_over_h:.2f}× height, i.e. height/width {h_over_w:.2f}) at {fr['time']:.1f}s. "
                                "A wide box can mean a fall, bending down, crouching or reaching. This is a low-certainty heuristic, not a confirmed fall."
                            ),
                            "factors": [
                                {"label": "Upright samples before change", "value": upright_run},
                                {"label": "Aspect ratio at change", "value": f"width/height {low_over_h:.2f}"},
                                {"label": "Supporting frames", "value": 1 + next_low},
                                {"label": "Method", "value": "Body-box aspect-ratio heuristic (low certainty)"},
                            ],
                            "recommendation": (
                                "Watch the clip at this timestamp and decide whether the worker fell, bent down or reached low. "
                                "Do not record this as a confirmed fall without human review."
                            ),
                        }
                    )
                    emitted = True
                    break
            else:
                upright_run = 0 if h_over_w < FALL_UPRIGHT_RATIO and low_over_h < 1.0 / FALL_LOW_RATIO else upright_run
        if emitted:
            continue

    # --- PPE compliance (persistence rule) ---
    try:
        min_seconds = float((one("SELECT value FROM settings WHERE key='ppe_persistence_seconds'") or {}).get("value") or 15.0)
    except Exception:
        min_seconds = 15.0
    ppe_available = any(f.get("ppeAvailable") for f in frames)
    if ppe_available:
        observations = []
        obs_rows = []
        for fr in frames:
            for d in fr["detections"]:
                tid = d.get("trackId")
                if not tid:
                    continue
                ppe = d.get("ppe") or {}
                detail = d.get("ppeDetail") or {}
                for item, vtype in (("helmet", "no_helmet"), ("vest", "no_vest")):
                    if ppe.get(item) != "missing":
                        continue
                    observations.append((fr["time"], tid, vtype))
                    info = detail.get(item) or {}
                    obs_rows.append(
                        {
                            "time": fr["time"],
                            "track": tid,
                            "type": vtype,
                            "confidence": info.get("confidence"),
                            "box": info.get("box"),
                            "frameIndex": fr["index"],
                        }
                    )
        max_gap = interval * 1.5
        confirmed = confirmed_violations(observations, min_seconds=min_seconds, max_gap=max_gap)
        for c in confirmed:
            tid = c["track"]
            vtype = c["type"]
            label = "Helmet missing" if vtype == "no_helmet" else "Safety vest missing"
            start_t = c["start"]
            end_t = start_t + c.get("duration", min_seconds)
            support = [
                r for r in obs_rows
                if r["track"] == tid and r["type"] == vtype
                and start_t - 0.001 <= r["time"] <= end_t + 0.001
            ]
            if not support:
                support = [
                    {"time": f["time"], "confidence": None, "box": None, "frameIndex": f["index"]}
                    for f in frames if f["index"] == min(frames, key=lambda x: abs(x["time"] - start_t))["index"]
                ]
            first = min(support, key=lambda r: r["time"])
            confs = [r["confidence"] for r in support if r.get("confidence") is not None]
            confidence = round(sum(confs) / len(confs), 3) if confs else None
            det_status = confidence_status(confidence, PPE_LOW_CONFIDENCE)
            # find supporting frame
            fr = min(frames, key=lambda f: abs(f["time"] - first["time"]))
            duration = c.get("duration", round(fr["time"] - start_t + interval, 2))
            score, category, factor = _assess_risk("high", duration)
            events.append(
                {
                    "kind": "ppe",
                    "title": label,
                    "severity": "high",
                    "confidence": confidence,
                    "className": vtype,
                    "box": first.get("box"),
                    "detectionStatus": det_status,
                    "method": "ppe_model",
                    "frameIndex": first.get("frameIndex", fr["index"]),
                    "frameTime": first["time"],
                    "startTime": round(start_t, 2),
                    "endTime": round(start_t + duration, 2),
                    "duration": duration,
                    "trackingIds": [tid],
                    "riskScore": score,
                    "riskCategory": category,
                    "explanation": (
                        f"Worker track {tid} was observed without "
                        + ("a helmet" if vtype == "no_helmet" else "a safety vest")
                        + f" in {len(support)} sampled frame(s) over {duration:.1f}s (threshold {min_seconds:.0f}s). "
                        + (f"Mean detection confidence is {confidence:.2f}" if confidence is not None else "Detection confidence is not available")
                        + (", marked Uncertain." if det_status == "Uncertain" else ".")
                        + " PPE detection uses the nd_ppe_yolo11s model (model card MIT; YOLO11s/Ultralytics AGPL-3.0)."
                    ),
                    "factors": [
                        {"label": "PPE item", "value": "helmet" if vtype == "no_helmet" else "vest"},
                        {"label": "Detection class", "value": vtype},
                        {"label": "Detection confidence", "value": f"{confidence:.2f}" if confidence is not None else "Uncertain"},
                        {"label": "Duration in view", "value": f"{duration:.1f} s"},
                        {"label": "Persistence threshold", "value": f"{min_seconds:.0f} s"},
                        {"label": "Supporting frames", "value": len(support)},
                        {"label": "Method", "value": "YOLO11s PPE model + persistence rule"},
                    ],
                    "recommendation": "Review the evidence and confirm or mark as false alarm. Provide the worker with the missing equipment.",
                }
            )

    events.sort(key=lambda e: (e["startTime"], e["kind"]))
    return events


def _summary(events, tracks, frames, interval, extra_limitations=None, ppe_available=False):
    all_dets = [d for f in frames for d in f["detections"]]
    track_list = sorted(tracks.values(), key=lambda t: (t["firstTime"], t["id"]))
    observation_tracks = []
    for t in track_list:
        observation_tracks.append(
            {
                "id": t["id"],
                "firstSeen": round(t["firstTime"], 2),
                "lastSeen": round(t["lastTime"], 2),
                "samples": t["hits"],
                "maxConfidence": round(t["maxConf"], 3),
                "meanConfidence": round(t["confSum"] / t["hits"], 3),
            }
        )
    sev_counts = Counter(e["severity"] for e in events)
    kind_counts = Counter(e["kind"] for e in events)
    review_counts = Counter(e.get("reviewStatus", "unreviewed") for e in events)
    persons_counted = len([t for t in track_list if t["hits"] >= 2])
    ppe_all = [d for f in frames for d in f.get("ppeDetections", []) if d]
    ppe_uncertain = sum(1 for d in ppe_all if confidence_status(d[1], PPE_LOW_CONFIDENCE) == "Uncertain")
    limitations = [
        "Workers are counted as distinct tracks seen in at least two sampled frames. A track can split when people cross or leave the frame, so this is not a headcount. Brief edge appearances with one sample are not counted.",
        ("PPE compliance is measured with the nd_ppe_yolo11s model (model card MIT; YOLO11s/Ultralytics AGPL-3.0). Low-confidence boxes are marked Uncertain. Results need human review." if ppe_available else "PPE compliance is not measured because no trained PPE model is installed."),
        "Restricted-zone and machine-clearance events are not generated for uploaded video. There is no camera-to-facility mapping or calibration.",
        "Close proximity and possible fall/bending findings are heuristics. Review the evidence before you act on them.",
        "A clip with no findings does not prove that the area was safe. Only sampled frames were checked.",
    ]
    if extra_limitations:
        limitations.extend(extra_limitations)
    return {
        "framesSampled": len(frames),
        "framesWithPersons": len([f for f in frames if f["detections"]]),
        "samplingInterval": round(interval, 3),
        "personsDetections": len(all_dets),
        "ppeDetections": len(ppe_all),
        "uncertainPpeDetections": ppe_uncertain,
        "workersDetected": persons_counted,
        "uniqueTracks": len(track_list),
        "peakWorkersInFrame": max((len(f["detections"]) for f in frames), default=0),
        "meanDetectionConfidence": round(sum(d["confidence"] for d in all_dets) / len(all_dets), 3) if all_dets else None,
        "eventsTotal": len(events),
        "eventsBySeverity": {k: int(sev_counts.get(k, 0)) for k in ("low", "medium", "high", "critical")},
        "eventsByKind": dict(kind_counts),
        "eventsByReviewStatus": dict(review_counts),
        "tracks": observation_tracks,
        "timeline": [
            {
                "time": round(f["time"], 2),
                "persons": len(f["detections"]),
                "maxConfidence": max((d["confidence"] for d in f["detections"]), default=None),
                "frameIndex": f["index"],
            }
            for f in frames
        ],
        "capabilities": {
            "personDetection": True,
            "tracking": True,
            "closeProximityHeuristic": True,
            "fallBendingHeuristic": True,
            "ppeDetection": bool(ppe_available),
            "restrictedZones": False,
            "machineProximity": False,
            "calibration": False,
        },
        "limitations": limitations,
        "privacy": "Video and evidence frames are processed locally on this server. Delete the session to remove its files.",
    }


def _risk_summary(events, ppe_available=False):
    if events:
        # Highest finding sets the base. Each additional finding adds a fixed 10 points, capped at 100.
        total = round(min(100.0, max(e["riskScore"] for e in events) + EXTRA_FINDING_POINTS * (len(events) - 1)), 1)
    else:
        total = 0.0
    category = _category_from_score(total)
    counts = Counter(e["riskCategory"] for e in events)
    ppe_clause = "It includes observed PPE findings, but excludes restricted zones and machine clearance because those are not measured." if ppe_available else "It excludes PPE, restricted zones and machine clearance because those are not measured."
    if events:
        summary_text = (
            f"Observed-event risk is {total:.1f}/100 ({category}) from {len(events)} finding(s). "
            f"The score starts at the highest finding and adds 10 points per extra finding. {ppe_clause}"
        )
    else:
        summary_text = (
            "No findings were generated from the sampled frames, so the observed-event score is 0 (LOW). "
            "This does not prove the area was safe; "
            + ("PPE findings were checked but none passed the persistence rule. " if ppe_available else "PPE was not assessed. ")
            + "Machine clearance was not assessed."
        )
    return {
        "score": total,
        "category": category,
        "maxCategory": max([e["riskCategory"] for e in events], key=lambda c: {"LOW": 0, "MEDIUM": 1, "HIGH": 2, "CRITICAL": 3}.get(c, 0)) if events else "LOW",
        "distribution": {k: int(counts.get(k, 0)) for k in ("LOW", "MEDIUM", "HIGH", "CRITICAL")},
        "eventCount": len(events),
        "summary": summary_text,
        "method": (
            "Each finding gets base points from its severity (low 10, medium 25, high 50, critical 80). "
            "Exposure adds up to 40% for a finding that lasts longer than 2 seconds. The clip score is the highest finding score plus 10 points for each extra finding, capped at 100. "
            "Thresholds: LOW below 25, MEDIUM 25-49.9, HIGH 50-74.9, CRITICAL 75 and above."
        ),
        "confidenceVsSeverity": (
            "Confidence (0–1) is the mean detector confidence for the boxes that support a finding. "
            "For PPE findings it is the mean PPE detection confidence. Low confidence is marked Uncertain. "
            "Severity and risk points come from transparent rules about the finding type and duration. A high-confidence detection can still be a low-severity finding."
        ),
        "excludedFactors": [
            *([] if ppe_available else ["PPE compliance (no model installed)"]),
            "Restricted-zone entry (no zone mapping for uploaded video)",
            "Machine clearance (no machine detection or calibration)",
            "Site-specific likelihood, exposure and controls (not measured from one clip)",
        ],
        "limitations": [
            "This is an observed-clip risk score, not a prediction of future incidents.",
            "Heuristic findings need human review before they become incidents.",
        ],
    }


def _pipeline_blocking(sid):
    row = _raw(sid)
    if not row:
        return
    flag = _cancel_flags.get(sid) or threading.Event()
    meta = _json_load(row.get("meta"), {})
    sdir = meta.get("_dir") or os.path.join(UPLOAD_ROOT, sid)
    video_path = meta.get("_file")
    cap = None

    def check_cancel():
        if flag.is_set() or _raw(sid) is None:
            raise AnalysisCancelled()

    try:
        check_cancel()
        exec_sql(
            "UPDATE video_sessions SET status='processing', progress=2, stage='open', stage_label='Opening video', "
            "started_at=?, completed_at=NULL, error=NULL, summary=?, risk=? WHERE id=?",
            (now_iso(), json.dumps({}), json.dumps({}), sid),
        )
        _notify({"id": sid, "status": "processing", "stage": "open", "stageLabel": "Opening video", "progress": 2})
        if not video_path or not os.path.isfile(video_path):
            raise AnalysisError("Source video file is missing on the server.")
        cap = cv2.VideoCapture(video_path)
        if not cap.isOpened():
            raise AnalysisError("The video stream could not be opened.")
        fps = float(cap.get(cv2.CAP_PROP_FPS) or 0.0)
        frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        duration = float(row["duration"] or 0.0)
        if duration <= 0 and fps > 0:
            duration = frame_count / fps
        if duration <= 0:
            raise AnalysisError("Video duration could not be read.")
        if duration > MAX_DURATION_SEC:
            raise AnalysisError(f"Video is longer than the {int(MAX_DURATION_SEC)}s analysis limit.")
        check_cancel()
        interval = max(1.0 / TARGET_SAMPLE_FPS, duration / float(MAX_FRAMES))
        n_target = min(MAX_FRAMES, max(1, int(math.ceil(duration / interval))))
        times = []
        for i in range(n_target):
            t = round(i * interval + min(0.35, interval * 0.2), 3)
            if t < duration - 0.05:
                times.append(t)
        if not times:
            times = [0.0]
        _progress(sid, "open", "Video opened and validated", 6)
        _progress(sid, "detect", "Detecting people in sampled frames", 8)

        sampled_dir = os.path.join(sdir, "sampled")
        os.makedirs(sampled_dir, exist_ok=True)
        frames, failed = [], 0
        for k, t in enumerate(times):
            check_cancel()
            cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000.0)
            ok, frame = cap.read()
            if not ok or frame is None:
                failed += 1
                continue
            h, w = frame.shape[:2]
            try:
                persons = detect_persons(frame, conf=PERSON_CONF, nms=PERSON_NMS)
            except Exception as exc:
                raise AnalysisError(f"Person detection failed: {exc}")
            # PPE detection runs after person detection (optional model).
            ppe_dets = None
            try:
                ppe_dets = detect_ppe(frame)
            except Exception:
                ppe_dets = None
            ppe_available = ppe_dets is not None
            raw_ppe = list(ppe_dets) if ppe_available else []
            dets_out = []
            for p in persons:
                d = {"box": p["box"], "confidence": p["confidence"], "label": "person"}
                if ppe_available:
                    detail = ppe_status_detailed(p["box"], raw_ppe, min_conf=PPE_LOW_CONFIDENCE)
                    d["ppe"] = {item: value["status"] for item, value in detail.items()}
                    d["ppeDetail"] = detail
                else:
                    d["ppe"] = {"helmet": "uncertain", "vest": "uncertain"}
                    d["ppeDetail"] = {}
                dets_out.append(d)
            evidence_name = None
            if dets_out or raw_ppe:
                evidence_name = f"frame_{k}.jpg"
                ann = annotate_persons(frame, [{"box": d["box"], "confidence": d["confidence"]} for d in dets_out])
                if ppe_available:
                    ann = _annotate_ppe_frame(ann, raw_ppe)
                cv2.imwrite(os.path.join(sampled_dir, evidence_name), ann, [int(cv2.IMWRITE_JPEG_QUALITY), 82])
            frames.append(
                {
                    "index": k,
                    "time": round(t, 2),
                    "width": w,
                    "height": h,
                    "step": interval,
                    "detections": dets_out,
                    "ppeDetections": raw_ppe,
                    "ppeAvailable": ppe_available,
                    "evidenceFrame": evidence_name,
                }
            )
            progress = 8 + int(62 * (k + 1) / len(times))
            _progress(
                sid, "detect", f"Detecting people (frame {k + 1}/{len(times)})", progress,
                broadcast=(k == len(times) - 1 or (k + 1) % 2 == 0),
            )
        if not frames:
            raise AnalysisError(
                "No frames could be decoded from this video. The codec may not be supported. Try MP4 (H.264)."
            )
        check_cancel()
        _progress(sid, "track", "Linking detections into tracks", 74)
        tracks, frames = _track_detections(frames)
        check_cancel()
        _progress(sid, "events", "Analysing temporal events", 80)
        events = _derive_events(frames, tracks, interval)
        for ev in events:
            ev["id"] = "EV-" + uuid.uuid4().hex[:8].upper()
        check_cancel()
        _progress(sid, "risk", "Assessing risk and building explanations", 88)

        # --- save evidence frames and cover ---
        ev_dir = os.path.join(sdir, "evidence")
        os.makedirs(ev_dir, exist_ok=True)
        cap.release()
        cap = None
        reader = cv2.VideoCapture(video_path)
        for ev in events:
            if not reader.isOpened():
                break
            reader.set(cv2.CAP_PROP_POS_MSEC, ev["frameTime"] * 1000.0)
            ok, img = reader.read()
            if not ok or img is None:
                continue
            fr = next((f for f in frames if f["index"] == ev["frameIndex"]), None)
            persons = []
            labels = []
            for d in (fr["detections"] if fr else []):
                persons.append({"box": d["box"], "confidence": d["confidence"]})
                labels.append(d.get("trackId", ""))
            annotated = annotate_persons(img, persons, labels)
            if fr and fr.get("ppeAvailable"):
                annotated = _annotate_ppe_frame(annotated, fr.get("ppeDetections") or [])
            ev["evidence_frame"] = f"{ev['id']}.jpg"
            cv2.imwrite(os.path.join(ev_dir, ev["evidence_frame"]), annotated, [int(cv2.IMWRITE_JPEG_QUALITY), 82])
        # cover: frame with most persons, else first sampled frame
        best = max(frames, key=lambda f: (len(f["detections"]), -f["time"]))
        cover_name = "cover.jpg"
        if reader.isOpened():
            reader.set(cv2.CAP_PROP_POS_MSEC, best["time"] * 1000.0)
            ok, img = reader.read()
            if ok and img is not None:
                persons = [{"box": d["box"], "confidence": d["confidence"]} for d in best["detections"]]
                labels = [d.get("trackId", "") for d in best["detections"]]
                cv2.imwrite(
                    os.path.join(sdir, cover_name), annotate_persons(img, persons, labels),
                    [int(cv2.IMWRITE_JPEG_QUALITY), 84],
                )
        reader.release()
        check_cancel()
        _progress(sid, "evidence", "Saving evidence frames and results", 94)

        # --- persist detections and events ---
        created = now_iso()
        ppe_available = any(f.get("ppeAvailable") for f in frames)
        detection_rows = []
        for fr in frames:
            evidence_name = fr.get("evidenceFrame")
            for d in fr["detections"]:
                detection_rows.append(
                    {
                        "frameIndex": fr["index"], "timestamp": fr["time"],
                        "className": "person", "confidence": d["confidence"],
                        "box": d["box"], "trackId": d.get("trackId"),
                        "status": confidence_status(d["confidence"], PPE_LOW_CONFIDENCE),
                        "evidenceFrame": evidence_name,
                    }
                )
            for label, conf, box in fr.get("ppeDetections") or []:
                detection_rows.append(
                    {
                        "frameIndex": fr["index"], "timestamp": fr["time"],
                        "className": label, "confidence": conf,
                        "box": box, "trackId": _track_for_ppe_box(box, fr["detections"]),
                        "status": confidence_status(conf, PPE_LOW_CONFIDENCE),
                        "evidenceFrame": evidence_name,
                    }
                )
        for det in detection_rows:
            exec_sql(
                """INSERT INTO video_detections
                (id,session_id,frame_index,timestamp,class_name,confidence,box,track_id,status,evidence_frame,created_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    "DET-" + uuid.uuid4().hex[:8].upper(), sid, det["frameIndex"], det["timestamp"],
                    det["className"], det["confidence"], json.dumps(det["box"]), det["trackId"],
                    det["status"], det["evidenceFrame"], created,
                ),
            )
        for ev in events:
            ev["reviewStatus"] = "unreviewed"
            det_status = ev.get("detectionStatus") or confidence_status(ev.get("confidence"), PPE_LOW_CONFIDENCE)
            class_name = ev.get("className") or ("person" if ev["kind"] in ("proximity", "hazard") else None)
            exec_sql(
                """INSERT INTO video_events
                (id,session_id,kind,title,severity,risk_score,risk_category,confidence,method,frame_index,frame_time,
                 start_time,end_time,tracking_ids,evidence_frame,explanation,factors,recommendation,review_status,
                 review_note,reviewed_at,created_at,class_name,box,detection_status)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    ev["id"], sid, ev["kind"], ev["title"], ev["severity"], ev["riskScore"], ev["riskCategory"],
                    ev["confidence"], ev["method"], ev["frameIndex"], ev["frameTime"], ev["startTime"],
                    ev["endTime"], json.dumps(ev["trackingIds"]), ev.get("evidence_frame"), ev["explanation"],
                    json.dumps(ev["factors"]), ev["recommendation"], "unreviewed", None, None, created,
                    class_name, json.dumps(ev.get("box")) if ev.get("box") is not None else None, det_status,
                ),
            )
            ev["evidenceUrl"] = (
                f"/api/video-analysis/sessions/{sid}/evidence/{ev['id']}" if ev.get("evidence_frame") else None
            )
        summary = _summary(events, tracks, frames, interval, ppe_available=ppe_available)
        risk = _risk_summary(events, ppe_available=ppe_available)
        summary["failedFrameReads"] = failed
        if failed:
            summary["limitations"].append(f"{failed} sampled frame(s) could not be read; results cover the decoded frames only.")
        meta["_cover"] = cover_name if os.path.isfile(os.path.join(sdir, cover_name)) else None
        meta["detector"] = person_model_status()
        meta["ppeDetector"] = ppe_model_status()
        meta["library"] = {k: meta.get(k) for k in ("isLibraryClip", "title", "label", "license", "licenseUrl", "author", "attribution", "sourcePage", "originalDescription", "originNote", "sourceUrl") if k in meta}
        # Keep only public metadata keys; private keys are placed back for internal use.
        private = {k: meta.get(k) for k in ("_file", "_dir", "_cover")}
        public_meta = {k: v for k, v in meta.items() if not k.startswith("_")}
        public_meta["capabilities"] = video_analysis_capabilities()
        stored_meta = {**public_meta, **private}
        exec_sql(
            "UPDATE video_sessions SET status='completed', progress=100, stage='done', stage_label='Completed', "
            "completed_at=?, error=NULL, meta=?, summary=?, risk=? WHERE id=?",
            (now_iso(), json.dumps(stored_meta), json.dumps(summary), json.dumps(risk), sid),
        )
        _notify({"id": sid, "status": "completed", "stage": "done", "stageLabel": "Completed", "progress": 100})
        _audit("video_analysis", sid, f"Completed: {len(frames)} frames, {len(tracks)} tracks, {len(events)} findings")
    except AnalysisCancelled:
        if cap is not None:
            cap.release()
        if _raw(sid) is not None:
            exec_sql(
                "UPDATE video_sessions SET status='cancelled', stage='cancelled', stage_label='Cancelled', error='Analysis was cancelled.' WHERE id=?",
                (sid,),
            )
            _notify({"id": sid, "status": "cancelled", "stage": "cancelled", "stageLabel": "Cancelled", "progress": 0})
        else:
            shutil.rmtree(sdir, ignore_errors=True)
    except Exception as exc:
        if cap is not None:
            cap.release()
        message = str(exc) if isinstance(exc, AnalysisError) else f"Analysis failed: {exc}"
        if not isinstance(exc, AnalysisError):
            traceback.print_exc()
        if _raw(sid) is not None:
            exec_sql(
                "UPDATE video_sessions SET status='failed', stage='failed', stage_label='Failed', error=? WHERE id=?",
                (message[:500], sid),
            )
            _notify({"id": sid, "status": "failed", "stage": "failed", "stageLabel": "Failed", "error": message[:500]})
    finally:
        _cancel_flags.pop(sid, None)


# --------------------------------------------------------------------------
# reports
# --------------------------------------------------------------------------
def _safe_text(value):
    return saxutils.escape(str(value if value is not None else ""))


def _session_results(sid):
    row = _raw(sid)
    if not row:
        raise HTTPException(status_code=404, detail="Analysis session was not found.")
    return _public_session(row, with_events=True)


def report_csv(sid):
    session = _session_results(sid)
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["session_id", "title", "status", "duration_s", "completed_at", "risk_score", "risk_category"])
    w.writerow([
        session["id"], session["title"], session["status"], session["duration"], session["completedAt"],
        session["risk"].get("score"), session["risk"].get("category"),
    ])
    w.writerow([])
    w.writerow(["event_id", "kind", "title", "class", "severity", "risk_score", "risk_category", "confidence",
                "confidence_status", "box", "method", "start_time_s", "end_time_s", "review_status",
                "explanation", "recommendation"])
    for ev in session.get("events", []):
        w.writerow([
            ev["id"], ev["kind"], ev["title"], ev.get("className"), ev["severity"], ev["riskScore"],
            ev["riskCategory"], ev["confidence"], ev.get("confidenceStatus"), json.dumps(ev.get("box")),
            ev["method"], ev["startTime"], ev["endTime"], ev["reviewStatus"], ev["explanation"],
            ev["recommendation"],
        ])
    w.writerow([])
    w.writerow(["detection_id", "frame_index", "timestamp_s", "class", "confidence", "status", "box", "track_id"])
    for d in list_detections(sid):
        w.writerow([
            d["id"], d["frameIndex"], d["timestamp"], d["className"], d["confidence"],
            d["status"], json.dumps(d["box"]), d.get("trackId"),
        ])
    w.writerow([])
    w.writerow(["limitation"])
    for item in session.get("summary", {}).get("limitations", []):
        w.writerow([item])
    return buf.getvalue()


def report_json(sid):
    return json.dumps(_session_results(sid), indent=2, ensure_ascii=False)


def _pdf_escape(text):
    # ReportLab's built-in fonts cover Latin-1 only. Replace other characters.
    text = str(text if text is not None else "")
    return saxutils.escape(text.encode("latin-1", "replace").decode("latin-1"))


def report_pdf(sid):
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.lib.units import mm
    from reportlab.platypus import Image as RLImage
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
    from reportlab.lib.utils import ImageReader

    s = _session_results(sid)
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=A4, leftMargin=16 * mm, rightMargin=16 * mm, topMargin=16 * mm, bottomMargin=16 * mm,
        title=f"SafeSphere AI Video Analysis Report - {s['id']}",
    )
    styles = getSampleStyleSheet()
    h1 = ParagraphStyle("H1", parent=styles["Title"], fontName="Helvetica-Bold", fontSize=18, textColor=colors.HexColor("#D8B26A"), spaceAfter=4, alignment=0)
    h2 = ParagraphStyle("H2", parent=styles["Heading2"], fontName="Helvetica-Bold", fontSize=11.5, spaceBefore=10, spaceAfter=4, textColor=colors.HexColor("#1c1c1c"))
    body = ParagraphStyle("Body", parent=styles["BodyText"], fontSize=8.8, leading=12)
    small = ParagraphStyle("Small", parent=styles["BodyText"], fontSize=7.4, leading=10, textColor=colors.HexColor("#555555"))
    story = [
        Paragraph("SafeSphere AI - Video Analysis Report", h1),
        Paragraph(_pdf_escape("Session: " + s["id"] + "  |  Title: " + str(s["title"])), body),
        Spacer(1, 6),
    ]
    lib = (s.get("meta") or {}).get("library") or {}
    info_rows = [
        ["Source", s.get("source") or "-"],
        ["Filename", s.get("filename") or "-"],
        ["Duration", f"{s['duration'] or 0:.1f} s"],
        ["Resolution", f"{s.get('width')} x {s.get('height')}  at {s.get('fps')} fps"],
        ["Status", s.get("status") or "-"],
        ["Analysed", s.get("completedAt") or "-"],
        ["Model", (s.get("meta") or {}).get("detector", {}).get("model") or "YOLOX-S (ONNX)"],
    ]
    ppe_meta = (s.get("meta") or {}).get("ppeDetector") or {}
    if ppe_meta.get("available"):
        info_rows.append(["PPE model", ppe_meta.get("model") or "-"])
        info_rows.append(["PPE dataset", ppe_meta.get("dataset") or "-"])
        info_rows.append(["PPE licence", ppe_meta.get("license") or "-"])
    if lib.get("license"):
        info_rows.append(["Clip license", f"{lib.get('license')} - {lib.get('author') or ''}"])
        if lib.get("sourcePage"):
            info_rows.append(["Clip source", lib.get("sourcePage")])
    tbl = Table([[Paragraph(_pdf_escape(a), small), Paragraph(_pdf_escape(b), small)] for a, b in info_rows], colWidths=[28 * mm, 150 * mm])
    tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#f1ede4")),
        ("GRID", (0, 0), (-1, -1), 0.3, colors.HexColor("#cccccc")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 4), ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
    ]))
    story.append(tbl)

    summary = s.get("summary") or {}
    risk = s.get("risk") or {}
    story.append(Paragraph("Summary", h2))
    story.append(Paragraph(
        _pdf_escape(
            f"Frames sampled: {summary.get('framesSampled', 0)}. Frames with people: {summary.get('framesWithPersons', 0)}. "
            f"Workers counted (two or more samples): {summary.get('workersDetected', 0)}. Peak people in one frame: {summary.get('peakWorkersInFrame', 0)}. "
            f"Findings: {summary.get('eventsTotal', 0)}."
        ), body,
    ))
    story.append(Paragraph("Risk assessment", h2))
    story.append(Paragraph(
        _pdf_escape(f"{risk.get('category', 'LOW')} - score {risk.get('score', 0)}/100. " + (risk.get("summary") or "")), body,
    ))
    story.append(Paragraph(_pdf_escape("Method: " + (risk.get("method") or "")), small))
    story.append(Paragraph(_pdf_escape(risk.get("confidenceVsSeverity") or ""), small))

    story.append(Paragraph("Findings", h2))
    events = s.get("events") or []
    if not events:
        story.append(Paragraph(
            _pdf_escape("No findings were generated from the sampled frames. This does not prove the area was safe; only sampled frames were checked."), body,
        ))
    else:
        data = [["Time", "Finding", "Severity", "Confidence", "Risk", "Review"]]
        for ev in events:
            data.append([
                f"{ev['startTime']:.1f}-{ev['endTime']:.1f}s", ev["title"], ev["severity"],
                f"{ev['confidence']:.2f}" if ev["confidence"] is not None else "-",
                f"{ev['riskScore']} ({ev['riskCategory']})", ev["reviewStatus"],
            ])
        t = Table([[Paragraph(_pdf_escape(c), small) for c in row] for row in data], colWidths=[21 * mm, 50 * mm, 17 * mm, 19 * mm, 27 * mm, 24 * mm], repeatRows=1)
        t.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#121419")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("GRID", (0, 0), (-1, -1), 0.3, colors.HexColor("#cccccc")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ("LEFTPADDING", (0, 0), (-1, -1), 3), ("RIGHTPADDING", (0, 0), (-1, -1), 3),
        ]))
        story.append(t)
        story.append(Spacer(1, 6))
        for ev in events:
            story.append(Paragraph(_pdf_escape(f"{ev['id']} - {ev['title']} ({ev['startTime']:.1f}s)"), body))
            story.append(Paragraph(_pdf_escape("Why: " + ev["explanation"]), small))
            factors_text = "; ".join(f"{f['label']}: {f['value']}" for f in ev.get("factors", []))
            if factors_text:
                story.append(Paragraph(_pdf_escape("Factors: " + factors_text), small))
            story.append(Paragraph(_pdf_escape("Recommended review: " + ev["recommendation"]), small))
            if ev.get("reviewNote"):
                story.append(Paragraph(_pdf_escape("Review note: " + str(ev["reviewNote"])), small))
            ev_path = os.path.join(UPLOAD_ROOT, s["id"], "evidence", f"{ev['id']}.jpg")
            if os.path.isfile(ev_path):
                try:
                    iw, ih = ImageReader(ev_path).getSize()
                    w = 70 * mm
                    story.append(Spacer(1, 3))
                    story.append(RLImage(ev_path, width=w, height=w * ih / max(1.0, iw)))
                except Exception:
                    pass
            story.append(Spacer(1, 5))

    story.append(Paragraph("Limitations", h2))
    for item in summary.get("limitations", []):
        story.append(Paragraph(_pdf_escape("- " + item), small))
    story.append(Paragraph(_pdf_escape("Privacy: " + str(summary.get("privacy") or "")), small))
    story.append(Spacer(1, 8))
    story.append(Paragraph(
        _pdf_escape("Generated by SafeSphere AI from the stored analysis session. Findings need human review. This report is not a legal safety certification."), small,
    ))
    doc.build(story)
    return buf.getvalue()


# --------------------------------------------------------------------------
# API routes
# --------------------------------------------------------------------------
@router.get("/capabilities")
def capabilities_endpoint():
    return video_analysis_capabilities()


@router.get("/library")
def library_endpoint():
    return library_list()


@router.get("/library/{clip_id}/file")
def library_file(clip_id: str):
    clip = _library_clip(clip_id)
    if not clip:
        raise HTTPException(status_code=404, detail="Demo clip was not found.")
    path = os.path.join(LIB_DIR, clip["file"])
    if not os.path.isfile(path):
        raise HTTPException(status_code=404, detail="Demo clip file is missing.")
    return FileResponse(path, media_type="video/mp4", filename=clip["file"], content_disposition_type="inline")


@router.get("/library/{clip_id}/poster")
def library_poster(clip_id: str):
    clip = _library_clip(clip_id)
    if not clip:
        raise HTTPException(status_code=404, detail="Demo clip was not found.")
    path = os.path.join(LIB_DIR, clip["poster"])
    if not os.path.isfile(path):
        raise HTTPException(status_code=404, detail="Poster is missing.")
    return FileResponse(path, media_type="image/jpeg")


@router.post("/upload")
async def upload_endpoint(file: UploadFile = File(...)):
    data = await file.read()
    try:
        return await run_in_threadpool(import_upload, file.filename or "video.mp4", data)
    except ValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/library/{clip_id}/import")
async def import_library_endpoint(clip_id: str):
    try:
        return await run_in_threadpool(import_library, clip_id)
    except ValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


class UrlImport(BaseModel):
    url: str


@router.post("/from-url")
async def import_url_endpoint(body: UrlImport):
    try:
        return await run_in_threadpool(import_url, body.url)
    except ValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.get("/sessions")
def sessions_endpoint():
    return list_sessions()


@router.get("/sessions/{sid}")
def session_endpoint(sid: str):
    return get_session(sid)


@router.post("/sessions/{sid}/start")
async def start_endpoint(sid: str):
    session = await run_in_threadpool(start_analysis, sid)
    return session


@router.get("/sessions/{sid}/status")
def status_endpoint(sid: str):
    return get_status(sid)


@router.get("/sessions/{sid}/results")
def results_endpoint(sid: str):
    return _session_results(sid)


@router.get("/sessions/{sid}/events")
def events_endpoint(sid: str):
    if not _raw(sid):
        raise HTTPException(status_code=404, detail="Analysis session was not found.")
    return list_events(sid)


@router.get("/sessions/{sid}/detections")
def detections_endpoint(sid: str):
    if not _raw(sid):
        raise HTTPException(status_code=404, detail="Analysis session was not found.")
    return list_detections(sid)


@router.get("/sessions/{sid}/frames/{frame_index}")
def frame_evidence_endpoint(sid: str, frame_index: int):
    meta = _private_paths(sid)
    path = os.path.join(meta.get("_dir") or "", "sampled", f"frame_{frame_index}.jpg")
    if not os.path.isfile(path):
        raise HTTPException(status_code=404, detail="Frame evidence is not available.")
    return FileResponse(path, media_type="image/jpeg")


@router.patch("/sessions/{sid}/events/{eid}")
def review_event_endpoint(sid: str, eid: str, body: ReviewUpdate):
    return review_event(sid, eid, body)


@router.get("/sessions/{sid}/report")
def report_endpoint(sid: str, format: str = Query("pdf", pattern="^(pdf|csv|json)$")):
    session = _session_results(sid)
    if format == "pdf":
        data = report_pdf(sid)
        return Response(
            content=data, media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="safesphere_{sid}_video_analysis.pdf"'},
        )
    if format == "csv":
        data = report_csv(sid)
        return Response(
            content=data, media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="safesphere_{sid}_video_analysis.csv"'},
        )
    return Response(
        content=report_json(sid), media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="safesphere_{sid}_video_analysis.json"'},
    )


def _private_paths(sid):
    row = _raw(sid)
    if not row:
        raise HTTPException(status_code=404, detail="Analysis session was not found.")
    return _json_load(row.get("meta"), {})


@router.get("/sessions/{sid}/media")
def media_endpoint(sid: str):
    meta = _private_paths(sid)
    path = meta.get("_file")
    if not path or not os.path.isfile(path):
        raise HTTPException(status_code=404, detail="Video file is missing.")
    row = _raw(sid)
    return FileResponse(path, media_type=row.get("mime") or "video/mp4", content_disposition_type="inline")


@router.get("/sessions/{sid}/poster")
def session_poster(sid: str):
    meta = _private_paths(sid)
    path = os.path.join(meta.get("_dir") or "", meta.get("_cover") or "")
    if not meta.get("_cover") or not os.path.isfile(path):
        raise HTTPException(status_code=404, detail="Poster is not ready.")
    return FileResponse(path, media_type="image/jpeg")


@router.get("/sessions/{sid}/evidence/{eid}")
def evidence_endpoint(sid: str, eid: str):
    ev = one("SELECT * FROM video_events WHERE session_id=? AND id=?", (sid, eid))
    if not ev or not ev.get("evidence_frame"):
        raise HTTPException(status_code=404, detail="Evidence frame is not available.")
    meta = _private_paths(sid)
    path = os.path.join(meta.get("_dir") or "", "evidence", ev["evidence_frame"])
    if not os.path.isfile(path):
        raise HTTPException(status_code=404, detail="Evidence frame file is missing.")
    return FileResponse(path, media_type="image/jpeg")


@router.delete("/sessions/{sid}")
def delete_endpoint(sid: str):
    return delete_session(sid)
