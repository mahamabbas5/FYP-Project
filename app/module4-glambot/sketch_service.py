"""
Sketch image generation for Glam Bot.

Providers are tried in the order of SKETCH_PROVIDERS in .env (default: huggingface,local,horde,pollinations).
A provider that is not configured is skipped automatically:
  huggingface  FLUX.1-schnell via the Hugging Face Inference API. Free account + free token (HF_TOKEN). Best quality.
  local        Stable Diffusion running on YOUR PC (diffusers). No internet / no limits after the one-time download.
               Needs the optional packages in requirements-sketch.txt and SKETCH_LOCAL=1.
  horde        AI Horde (stablehorde.net): free, anonymous key works, but queues can be slow.
  pollinations Pollinations.ai: free, no key, lowest quality (last resort).

Older description (still supported):
  1. Your own Module 6 (Dress Sketch Generator), if SKETCH_MODULE_URL is set in .env.
     Glam Bot POSTs {"prompt": "..."} as JSON and accepts any of these responses:
       - raw image bytes (Content-Type image/png or image/jpeg)
       - JSON with "image_base64" / "image" (base64 or data URL) or "image_url" / "url"
  2. Pollinations.ai public image endpoint: free, no account, no API key.
     Anonymous use is rate limited (about 1 image per 15 seconds), which is fine for a chat.

Images are saved to media/sketches/ and served by FastAPI at /media/sketches/<file>.
"""

from dotenv import load_dotenv
load_dotenv()          # so .env is also read when this file is run/tested on its own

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
HF_TOKEN = os.getenv("HF_TOKEN", "").strip()
HF_MODEL = os.getenv("HF_SKETCH_MODEL", "black-forest-labs/FLUX.1-schnell").strip()
HORDE_KEY = os.getenv("HORDE_API_KEY", "0000000000").strip() or "0000000000"
LOCAL_ENABLED = os.getenv("SKETCH_LOCAL", "0").strip() == "1"
LOCAL_MODEL = os.getenv("SKETCH_LOCAL_MODEL", "stabilityai/sdxl-turbo").strip()
PROVIDERS = [p.strip().lower() for p in os.getenv("SKETCH_PROVIDERS", "huggingface,local,horde,pollinations").split(",") if p.strip()]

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


def _full_prompt(prompt: str, strict: bool) -> str:
    return f"{STYLE_PREFIX} Garment: {prompt}. {STYLE_STRICT if strict else ''}".strip()


def _from_huggingface(prompt: str, strict: bool = False):
    if not HF_TOKEN:
        return None
    url = f"https://router.huggingface.co/hf-inference/models/{HF_MODEL}"
    body = {"inputs": _full_prompt(prompt, strict)[:900], "parameters": {"width": 768, "height": 1024}}
    for attempt in range(3):
        try:
            r = _http.post(url, json=body, headers={"Authorization": f"Bearer {HF_TOKEN}", "Accept": "image/png"}, timeout=180)
            ctype = r.headers.get("content-type", "")
            if r.ok and ctype.startswith("image/") and len(r.content) > 5000:
                return _save(r.content, _ext_for(ctype))
            print(f"[sketch] HuggingFace HTTP {r.status_code}: {r.text[:200]}")
            if r.status_code in (401, 402, 403):      # bad token / free credits used up -> next provider
                return None
        except requests.RequestException as exc:
            print(f"[sketch] HuggingFace error: {exc}")
        time.sleep(5)
    return None


_local_pipe = {"pipe": None, "failed": False}


def _from_local(prompt: str, strict: bool = False):
    if not LOCAL_ENABLED or _local_pipe["failed"]:
        return None
    try:
        if _local_pipe["pipe"] is None:
            import torch
            from diffusers import AutoPipelineForText2Image
            cuda = torch.cuda.is_available()
            print(f"[sketch] loading local model {LOCAL_MODEL} on {'GPU' if cuda else 'CPU (slow)'} ...")
            pipe = AutoPipelineForText2Image.from_pretrained(
                LOCAL_MODEL, torch_dtype=torch.float16 if cuda else torch.float32,
                variant="fp16" if cuda else None, cache_dir=os.getenv("WHISPER_CACHE_DIR") or None)
            _local_pipe["pipe"] = pipe.to("cuda" if cuda else "cpu")
        pipe = _local_pipe["pipe"]
        img = pipe(prompt=_full_prompt(prompt, strict)[:600], negative_prompt=NEGATIVE if "turbo" not in LOCAL_MODEL else None,
                   num_inference_steps=4 if "turbo" in LOCAL_MODEL else 25,
                   guidance_scale=0.0 if "turbo" in LOCAL_MODEL else 7.0, width=512, height=768).images[0]
        import io
        buf = io.BytesIO(); img.save(buf, format="PNG")
        return _save(buf.getvalue(), "png")
    except Exception as exc:
        print(f"[sketch] local generation failed (install requirements-sketch.txt?): {exc}")
        _local_pipe["failed"] = True
        return None


def _from_horde(prompt: str, strict: bool = False):
    base = "https://stablehorde.net/api/v2"
    hdr = {"apikey": HORDE_KEY, "Client-Agent": "fitcheck-glambot:1.0"}
    try:
        r = _http.post(f"{base}/generate/async", headers=hdr, timeout=30, json={
            "prompt": _full_prompt(prompt, strict)[:900] + " ### " + NEGATIVE,
            "params": {"width": 512, "height": 768, "steps": 25, "n": 1, "cfg_scale": 7},
            "nsfw": False, "censor_nsfw": True, "r2": True})
        r.raise_for_status()
        rid = r.json()["id"]
        deadline = time.time() + 150
        while time.time() < deadline:
            time.sleep(4)
            st = _http.get(f"{base}/generate/status/{rid}", headers=hdr, timeout=30).json()
            if st.get("done") and st.get("generations"):
                g = st["generations"][0]["img"]
                if g.startswith("http"):
                    img = _http.get(g, timeout=60); img.raise_for_status()
                    return _save(img.content, _ext_for(img.headers.get("content-type", "")))
                return _save(base64.b64decode(g), "webp")
            if st.get("faulted"):
                break
        print("[sketch] AI Horde timed out / faulted")
    except Exception as exc:
        print(f"[sketch] AI Horde error: {exc}")
    return None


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
            print(f"[sketch] Module 6 failed, trying other providers: {exc}")
    table = {"huggingface": _from_huggingface, "local": _from_local, "horde": _from_horde, "pollinations": _from_pollinations}
    for name in PROVIDERS:
        fn = table.get(name)
        if not fn:
            continue
        url = fn(prompt, strict)
        if url:
            print(f"[sketch] generated with {name}")
            return url
    return None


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
