"""
Module 5 — Skin tone analyser (FE-5.3, FR7.7, FR7.8, BO-4).

Production path: face crop -> EfficientNet-B0 fine-tuned on Fitzpatrick17k + a Pakistani skin-tone set -> one of six
South-Asia-calibrated classes, each mapped to a Fitzpatrick type, a friendly tone name (e.g. "Warm Sand") and a
curated "wear / use carefully" colour palette. Target: macro-F1 >= 0.90 (FE-5.9).

When no trained checkpoint exists yet (early development) the service falls back to the Individual Typology Angle
(ITA, the dermatology-standard colourimetric measure) on skin pixels sampled from the cheeks and forehead, so every
endpoint works end-to-end. The result says which method produced it (`method`) — never present fallback numbers as
CNN accuracy in the report.

Privacy (SEC-1 / FE-3.9): the image exists only in memory for the duration of the call. Nothing here writes it to disk.
Consent (SEC-2) is enforced by the router BEFORE this function is called.
"""

import math
import os
from dataclasses import dataclass, asdict
from typing import Optional

import cv2
import numpy as np

CLASS_LABELS = ["fair_rosy", "light_medium", "warm_wheatish", "medium_warm", "deep_golden", "deep_espresso"]

# label -> Fitzpatrick type(s), display name (as on mockup M7), swatch colour
TONE_META = {
    "fair_rosy":     {"fitzpatrick": "I–II",  "name": "Porcelain Rose",  "hex": "#F1CFC0"},
    "light_medium":  {"fitzpatrick": "II–III", "name": "Light Ivory",     "hex": "#E8C3A2"},
    "warm_wheatish": {"fitzpatrick": "III",   "name": "Warm Sand",       "hex": "#D9A878"},
    "medium_warm":   {"fitzpatrick": "IV",    "name": "Golden Wheat",    "hex": "#C08A5B"},
    "deep_golden":   {"fitzpatrick": "V",     "name": "Deep Caramel",    "hex": "#9B6540"},
    "deep_espresso": {"fitzpatrick": "VI",    "name": "Rich Espresso",   "hex": "#5E3A28"},
}
# South-Asian-calibrated palettes — maintained by the styling team, not a global colour-theory chart.
PALETTES = {
    "fair_rosy":     {"recommend": ["navy", "burgundy", "forest_green", "silver", "lavender"], "avoid": ["orange", "mustard"]},
    "light_medium":  {"recommend": ["dusty_pink", "sage_green", "lavender", "gold", "teal"],  "avoid": ["neon_yellow", "black"]},
    "warm_wheatish": {"recommend": ["maroon", "mustard", "olive", "rust", "teal"],            "avoid": ["pale_pink", "ash_grey"]},
    "medium_warm":   {"recommend": ["coral", "turquoise", "camel", "gold", "emerald"],       "avoid": ["silver", "pale_pink"]},
    "deep_golden":   {"recommend": ["emerald", "royal_blue", "fuchsia", "gold", "white"],    "avoid": ["mustard", "brown"]},
    "deep_espresso": {"recommend": ["red", "cobalt_blue", "white", "gold", "orange"],        "avoid": ["black", "dark_brown"]},
}
# ITA thresholds (degrees) -> class, used by the fallback
ITA_BANDS = [(55, "fair_rosy"), (41, "light_medium"), (28, "warm_wheatish"), (10, "medium_warm"), (-30, "deep_golden")]

_face_cascade = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
_model = None


def _load_model():
    """Lazy-load the CNN so the service still imports (and the fallback works) without torch/weights."""
    global _model
    if _model is None:
        try:
            import torch
            import torch.nn as nn
            from torchvision import models
            m = models.efficientnet_b0(weights=None)
            m.classifier[1] = nn.Linear(m.classifier[1].in_features, len(CLASS_LABELS))
            path = os.environ.get("SKIN_TONE_CHECKPOINT", "checkpoints/skin_tone_classifier.pt")
            m.load_state_dict(torch.load(path, map_location="cpu"))
            m.eval()
            _model = m
        except Exception:
            _model = False
    return _model or None


@dataclass
class SkinToneResult:
    label: str
    name: str                 # "Warm Sand"
    fitzpatrick: str          # "III"
    undertone: str            # "warm" | "cool" | "neutral"
    swatch: str
    confidence: float
    method: str               # "cnn" | "ita_fallback"
    recommended_colors: list
    avoid_colors: list


def _crop_face(bgr: np.ndarray) -> Optional[np.ndarray]:
    if _face_cascade.empty():                      # OpenCV data files missing -> assume a centred selfie
        h, w = bgr.shape[:2]
        return bgr[int(h * .15): int(h * .85), int(w * .2): int(w * .8)]
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    faces = _face_cascade.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=5, minSize=(80, 80))
    if len(faces) == 0:
        return None
    x, y, w, h = max(faces, key=lambda f: f[2] * f[3])
    pad = int(0.10 * w)
    return bgr[max(0, y - pad): y + h + pad, max(0, x - pad): x + w + pad]


def _skin_pixels(face: np.ndarray) -> np.ndarray:
    """Cheeks + forehead boxes, then a YCrCb skin mask to drop hair, glasses and shadow."""
    h, w = face.shape[:2]
    boxes = [(0.15, 0.48, 0.38, 0.72), (0.62, 0.48, 0.85, 0.72), (0.30, 0.12, 0.70, 0.28)]   # x0,y0,x1,y1 fractions
    px = np.concatenate([face[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w)].reshape(-1, 3) for x0, y0, x1, y1 in boxes])
    ycc = cv2.cvtColor(px.reshape(-1, 1, 3), cv2.COLOR_BGR2YCrCb).reshape(-1, 3)
    mask = (ycc[:, 1] > 135) & (ycc[:, 1] < 180) & (ycc[:, 2] > 85) & (ycc[:, 2] < 135)
    return px[mask] if mask.sum() > 50 else px


def ita_from_pixels(px_bgr: np.ndarray) -> tuple:
    """-> (ITA degrees, undertone). ITA = atan((L* - 50) / b*) in degrees (Chardon et al.)."""
    med = np.median(px_bgr, axis=0).astype(np.uint8).reshape(1, 1, 3)
    L, a, b = cv2.cvtColor(med, cv2.COLOR_BGR2LAB)[0, 0].astype(float)
    L, a, b = L * 100 / 255, a - 128, b - 128                      # OpenCV 8-bit Lab -> true L*a*b*
    ita = math.degrees(math.atan2(L - 50, max(b, 1e-3)))
    undertone = "warm" if b - a > 8 else "cool" if b - a < 2 else "neutral"
    return ita, undertone


def _band(ita: float) -> str:
    return next((lab for t, lab in ITA_BANDS if ita > t), "deep_espresso")


def classify_skin_tone(image_bytes: bytes) -> SkinToneResult:
    arr = cv2.imdecode(np.frombuffer(image_bytes, np.uint8), cv2.IMREAD_COLOR)
    if arr is None:
        raise ValueError("Could not read that image — please use a JPEG or PNG.")
    face = _crop_face(arr)
    if face is None:
        raise ValueError("No face found — take the photo facing the camera in daylight.")
    px = _skin_pixels(face)
    ita, undertone = ita_from_pixels(px)

    model = _load_model()
    if model is not None:
        import torch
        from PIL import Image
        from torchvision import transforms
        tf = transforms.Compose([transforms.Resize((224, 224)), transforms.ToTensor(),
                                 transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])])
        with torch.no_grad():
            probs = torch.softmax(model(tf(Image.fromarray(cv2.cvtColor(face, cv2.COLOR_BGR2RGB))).unsqueeze(0)), 1)[0]
        idx = int(torch.argmax(probs))
        label, conf, method = CLASS_LABELS[idx], float(probs[idx]), "cnn"
    else:
        label, method = _band(ita), "ita_fallback"
        centre = {"fair_rosy": 62, "light_medium": 48, "warm_wheatish": 34, "medium_warm": 19, "deep_golden": -10, "deep_espresso": -45}[label]
        conf = max(0.4, 1 - abs(ita - centre) / 40)                 # distance to the band centre — not a calibrated probability

    meta, pal = TONE_META[label], PALETTES[label]
    return SkinToneResult(label=label, name=meta["name"], fitzpatrick=meta["fitzpatrick"], undertone=undertone, swatch=meta["hex"],
                          confidence=round(conf, 3), method=method, recommended_colors=pal["recommend"], avoid_colors=pal["avoid"])


def to_dict(r: SkinToneResult) -> dict:
    return asdict(r)
