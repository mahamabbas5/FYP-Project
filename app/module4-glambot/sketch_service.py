"""
Sketch image generation for Glam Bot.

Order of preference (all free):
  1. Your own Module 6 (Dress Sketch Generator), if SKETCH_MODULE_URL is set in .env.
     Glam Bot POSTs {"prompt": "..."} as JSON and accepts any of these responses:
       - raw image bytes (Content-Type image/png or image/jpeg)
       - JSON with "image_base64" / "image" (base64 or data URL) or "image_url" / "url"
  2. Pollinations.ai public image endpoint: free, no account, no API key.
     Anonymous use is rate limited (about 1 image per 15 seconds), which is fine for a chat.

Images are saved to media/sketches/ and served by FastAPI at /media/sketches/<file>.
"""

import base64
import os
import random
import time
import uuid
from urllib.parse import quote

import requests

from media_config import MEDIA_DIR, SKETCH_DIR

SKETCH_MODULE_URL = os.getenv("SKETCH_MODULE_URL", "").strip()
POLLINATIONS_URL = "https://image.pollinations.ai/prompt/"

STYLE_PREFIX = ("Technical fashion flat drawing of one garment only, laid flat, front view, clean black ink line art "
                "with soft flat colour fill, like a fashion designer's CAD flat sketch on a plain white background. "
                "No person, no model, no mannequin, no face, no head, no hands, no body, no frame, no scenery.")
STYLE_STRICT = ("Isolated empty garment floating on a plain white background, absolutely no human, no skin, no face, "
                "no hands, no body parts, no mannequin, product illustration only.")
NEGATIVE = ("person, woman, girl, model, human, face, head, hands, skin, body, mannequin, portrait, photo, "
            "frame, painting, background scenery")

_http = requests.Session()


def _save(data: bytes, ext: str = "jpg") -> str:
    name = f"{uuid.uuid4().hex}.{ext}"
    with open(os.path.join(SKETCH_DIR, name), "wb") as f:
        f.write(data)
    return f"/media/sketches/{name}"


def _ext_for(content_type: str) -> str:
    return "png" if "png" in (content_type or "") else ("webp" if "webp" in (content_type or "") else "jpg")


def _from_module6(prompt: str):
    r = _http.post(SKETCH_MODULE_URL, json={"prompt": prompt}, timeout=180)
    r.raise_for_status()
    ctype = r.headers.get("content-type", "")
    if ctype.startswith("image/"):
        return _save(r.content, _ext_for(ctype))
    data = r.json()
    b64 = data.get("image_base64") or data.get("image")
    if b64:
        if b64.startswith("data:"):
            b64 = b64.split(",", 1)[1]
        return _save(base64.b64decode(b64), "png")
    url = data.get("image_url") or data.get("url")
    if url:
        img = _http.get(url, timeout=120)
        img.raise_for_status()
        return _save(img.content, _ext_for(img.headers.get("content-type", "")))
    raise ValueError("Module 6 response had no image")


def _from_pollinations(prompt: str, strict: bool = False):
    full = f"{STYLE_PREFIX} Garment: {prompt}. {STYLE_STRICT if strict else ''}"
    url = POLLINATIONS_URL + quote(full[:900], safe="")
    params = {"width": 768, "height": 1152, "model": "flux", "nologo": "true", "negative_prompt": NEGATIVE,
              "seed": random.randint(1, 10_000_000)}
    for attempt in range(3):
        try:
            r = _http.get(url, params=params, timeout=120)
            ctype = r.headers.get("content-type", "")
            if r.ok and ctype.startswith("image/") and len(r.content) > 5000:
                return _save(r.content, _ext_for(ctype))
            print(f"[sketch] Pollinations HTTP {r.status_code} ({ctype}), attempt {attempt + 1}")
            if r.status_code == 429:
                time.sleep(16)          # anonymous tier: ~1 request per 15 s
                continue
        except requests.RequestException as exc:
            print(f"[sketch] Pollinations error: {exc}")
        time.sleep(3)
    return None


def generate_sketch(prompt: str, strict: bool = False):
    """Returns a URL path like '/media/sketches/abc.jpg', or None if every option failed."""
    if SKETCH_MODULE_URL:
        try:
            return _from_module6(prompt)
        except Exception as exc:
            print(f"[sketch] Module 6 failed, falling back to Pollinations: {exc}")
    return _from_pollinations(prompt, strict)


def read_b64(url: str):
    try:
        with open(os.path.join(MEDIA_DIR, url[len("/media/"):].replace("/", os.sep)), "rb") as f:
            return base64.b64encode(f.read()).decode()
    except OSError:
        return None


def remove(url: str):
    try:
        os.remove(os.path.join(MEDIA_DIR, url[len("/media/"):].replace("/", os.sep)))
    except OSError:
        pass
