"""
AI engine for ProctorAI. Uses ONLY pre-trained models (no training / datasets):
  * face_recognition (dlib)  -> face detection, 128-d encodings, identity verification
  * MediaPipe FaceMesh       -> facial landmarks, iris + head pose (gaze / looking away)
  * YOLOv8 (Ultralytics)     -> phones, books, extra persons (COCO classes)
  * OpenCV / NumPy           -> decoding, resizing, preprocessing, annotation
Every library is optional at import time so the web app still runs if one is missing
(unless PROCTOR_STRICT=True).
"""
import base64
import logging
import threading

import numpy as np
from django.conf import settings

log = logging.getLogger(__name__)

try:
    import cv2
except Exception:  # pragma: no cover
    cv2 = None
try:
    import face_recognition
except Exception:
    face_recognition = None
try:
    import mediapipe as mp
except Exception:
    mp = None
try:
    from ultralytics import YOLO
except Exception:
    YOLO = None

_lock = threading.Lock()   # MediaPipe / dlib / torch are not thread-safe under runserver
_cache = {}

COCO_PHONE, COCO_BOOK, COCO_PERSON, COCO_LAPTOP = 67, 73, 0, 63


class FaceError(Exception):
    pass


def availability():
    return {"opencv": cv2 is not None, "face_recognition": face_recognition is not None,
            "mediapipe": mp is not None, "yolov8": YOLO is not None}


def _require(name, lib):
    if lib is None and settings.PROCTOR_STRICT:
        raise FaceError(f"{name} is not installed on the server.")


# ---------------------------------------------------------------- decoding / preprocessing
def b64_bytes(data_url):
    if "," in data_url:
        data_url = data_url.split(",", 1)[1]
    return base64.b64decode(data_url)


def decode_frame(data_url):
    """Base64 -> BGR NumPy array."""
    arr = np.frombuffer(b64_bytes(data_url), np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Invalid image data")
    return img


def preprocess(img, max_w=640):
    """Resize for speed + light denoise. Returns (bgr, rgb)."""
    h, w = img.shape[:2]
    if w > max_w:
        img = cv2.resize(img, (max_w, int(h * max_w / w)), interpolation=cv2.INTER_AREA)
    img = cv2.GaussianBlur(img, (3, 3), 0)
    return img, cv2.cvtColor(img, cv2.COLOR_BGR2RGB)


def to_jpeg(img, quality=70):
    ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, quality])
    return buf.tobytes() if ok else b""


# ---------------------------------------------------------------- face encodings
def _locations(rgb):
    if face_recognition is not None:
        return face_recognition.face_locations(rgb, model="hog")
    if cv2 is not None:  # fallback: Haar cascade (count only)
        if "haar" not in _cache:
            _cache["haar"] = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
        if _cache["haar"].empty():
            return []
        gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
        boxes = _cache["haar"].detectMultiScale(gray, 1.2, 5, minSize=(60, 60))
        return [(y, x + w, y + h, x) for (x, y, w, h) in boxes]
    return []


def encode_registration_face(data_url):
    """Return 128-d encoding (list) from a registration photo, or None if library missing & non-strict."""
    _require("face_recognition", face_recognition)
    if face_recognition is None or cv2 is None:
        return None
    try:
        img, rgb = preprocess(decode_frame(data_url))
    except Exception:
        raise FaceError("Could not read the captured image. Try again.")
    with _lock:
        locs = face_recognition.face_locations(rgb, model="hog")
        if len(locs) == 0:
            raise FaceError("No face found. Face the camera in good light and capture again.")
        if len(locs) > 1:
            raise FaceError("Multiple faces found. Only you should be in the frame.")
        return face_recognition.face_encodings(rgb, locs)[0].tolist()


def verify_face(data_url, stored_encoding):
    """Return (ok, message). Compares a live frame with the stored registration encoding."""
    if not stored_encoding or face_recognition is None or cv2 is None:
        _require("face_recognition", face_recognition)
        return True, "Face verification skipped (not available)."
    try:
        _, rgb = preprocess(decode_frame(data_url))
    except Exception:
        return False, "Could not read camera image."
    with _lock:
        locs = face_recognition.face_locations(rgb, model="hog")
        if len(locs) == 0:
            return False, "No face detected. Look straight at the camera."
        if len(locs) > 1:
            return False, "More than one face detected."
        enc = face_recognition.face_encodings(rgb, locs)[0]
    match = face_recognition.compare_faces([np.array(stored_encoding)], enc, tolerance=settings.FACE_TOLERANCE)[0]
    return (True, "Face verified.") if match else (False, "Face does not match the registered student.")


# ---------------------------------------------------------------- gaze (MediaPipe FaceMesh)
def _mesh():
    if "mesh" not in _cache:
        _cache["mesh"] = mp.solutions.face_mesh.FaceMesh(
            static_image_mode=True, max_num_faces=1, refine_landmarks=True, min_detection_confidence=0.5)
    return _cache["mesh"]


def looking_away(rgb):
    """True/False, or None if no landmarks. Combines head yaw/pitch and iris position."""
    res = _mesh().process(rgb)
    if not res.multi_face_landmarks:
        return None, ""
    lm = res.multi_face_landmarks[0].landmark
    yaw = (lm[1].x - lm[234].x) / (lm[454].x - lm[234].x + 1e-6)         # nose between cheeks
    pitch = (lm[1].y - lm[10].y) / (lm[152].y - lm[10].y + 1e-6)          # nose between forehead/chin
    r1 = (lm[468].x - lm[33].x) / (lm[133].x - lm[33].x + 1e-6)           # iris position in eye 1
    r2 = (lm[473].x - lm[362].x) / (lm[263].x - lm[362].x + 1e-6)         # iris position in eye 2
    iris = (r1 + r2) / 2
    if yaw < 0.30 or yaw > 0.70:
        return True, "Head turned away from the screen"
    if pitch < 0.28 or pitch > 0.78:
        return True, "Head tilted up/down away from the screen"
    if iris < 0.30 or iris > 0.70:
        return True, "Eyes looking away from the screen"
    return False, ""


# ---------------------------------------------------------------- YOLOv8
def _yolo():
    if "yolo" not in _cache:
        _cache["yolo"] = YOLO(settings.YOLO_MODEL)  # downloads weights on first use
    return _cache["yolo"]


def detect_objects(bgr):
    res = _yolo()(bgr, imgsz=320, conf=0.45, verbose=False)[0]
    counts = {"phone": 0, "book": 0, "person": 0}
    for c in res.boxes.cls.tolist():
        c = int(c)
        if c == COCO_PHONE: counts["phone"] += 1
        elif c == COCO_BOOK: counts["book"] += 1
        elif c == COCO_PERSON: counts["person"] += 1
    return counts


# ---------------------------------------------------------------- main pipeline
def analyze_frame(data_url, stored_encoding=None):
    """
    Analyse a single webcam frame.
    Returns {"faces": int, "events": [{"type","description"}], "image": bgr_ndarray}
    Events are raw per-frame findings; the view applies streak + cooldown filtering.
    """
    if cv2 is None:
        raise RuntimeError("OpenCV is not installed")
    bgr, rgb = preprocess(decode_frame(data_url))
    events = []

    # 1. very dark / covered camera
    if float(rgb.mean()) < 18:
        return {"faces": 0, "image": bgr,
                "events": [{"type": "no_face", "description": "Camera covered or the room is too dark"}]}

    with _lock:
        # 2. face detection / count / identity
        locs = _locations(rgb)
        n = len(locs)
        if n == 0:
            events.append({"type": "no_face", "description": "No face detected in the frame"})
        elif n > 1:
            events.append({"type": "multiple_faces", "description": f"{n} faces detected in the frame"})
        if n >= 1 and stored_encoding and face_recognition is not None:
            encs = face_recognition.face_encodings(rgb, locs)
            known = np.array(stored_encoding)
            if encs and not any(face_recognition.compare_faces([known], e, tolerance=settings.FACE_TOLERANCE)[0] for e in encs):
                events.append({"type": "face_mismatch", "description": "Face does not match the registered student"})

        # 3. gaze / head pose
        if n == 1 and mp is not None:
            try:
                away, why = looking_away(rgb)
                if away:
                    events.append({"type": "looking_away", "description": why})
            except Exception as e:
                log.warning("FaceMesh failed: %s", e)

        # 4. objects
        if YOLO is not None:
            try:
                o = detect_objects(bgr)
                if o["phone"]:
                    events.append({"type": "phone_detected", "description": "Mobile phone detected"})
                if o["book"]:
                    events.append({"type": "book_detected", "description": "Book / notes detected"})
                if o["person"] > 1 and n <= 1:
                    events.append({"type": "multiple_faces", "description": "Another person detected in the frame"})
            except Exception as e:
                log.warning("YOLO failed: %s", e)

    return {"faces": n, "events": events, "image": bgr}
