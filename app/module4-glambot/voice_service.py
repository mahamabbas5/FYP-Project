"""
Free, offline speech-to-text for Glam Bot using faster-whisper (OpenAI Whisper weights, runs locally).
No API key; internet is needed only once to download the model.

Urdu handling: Whisper often labels spoken Urdu as Hindi and writes Devanagari. We detect the language
ourselves, treat Hindi/Urdu/Punjabi as Urdu, then transcribe with language="ur" and an Urdu vocabulary
prompt, so the text is always proper Urdu script.

WHISPER_MODEL: small (fastest) | medium (recommended) | large-v3 (best, needs GPU)
WHISPER_DEVICE: auto (GPU if it really works, else CPU) | cpu | cuda
"""

import os
import threading
import traceback
import numpy as np
from dotenv import load_dotenv

load_dotenv()
os.environ["HF_HUB_DISABLE_SYMLINKS_WARNING"] = "1"
from faster_whisper import WhisperModel

WHISPER_MODEL = os.getenv("WHISPER_MODEL", "large-v3").lower()
WHISPER_DEVICE = os.getenv("WHISPER_DEVICE", "auto").lower()

_model = None
_lock = threading.Lock()
_state = {"status": "not_loaded", "device": None, "model": WHISPER_MODEL, "error": None}

URDU_PROMPT = ("یہ فیشن اسسٹنٹ سے اردو میں گفتگو ہے: مجھے لال قمیض کے ساتھ کالی شلوار اور ملٹی کلر دوپٹہ چاہیے۔ "
               "لہنگا، فراک، غرارہ، شادی، مہندی، فارمل فنکشن، کڑھائی، گوٹا، شیفون، آرگنزا۔")
URDU_HOTWORDS = ("لال قمیض کالی شلوار دوپٹہ لہنگا غرارہ فراک کڑھائی گوٹا شیفون فارمل فنکشن مہندی بازو گلا "
                 "ملٹی کلر ڈیزائن اسکیچ درزی حجاب")
ENGLISH_HOTWORDS = "lehenga shalwar kameez dupatta farshi gharara mehndi embroidery chiffon organza formal function sleeves neckline"
ENGLISH_PROMPT = ("A conversation with a fashion assistant about lehenga, shalwar kameez, dupatta, mehndi, "
                  "embroidery, chiffon, organza, abaya and budget in rupees.")
URDU_LIKE = ("ur", "hi", "pa", "sd")


class VoiceUnavailable(RuntimeError):
    pass


def status():
    return dict(_state)


def _load(device):
    compute = "float16" if device == "cuda" else "int8"
    print(f"[voice] loading Whisper '{WHISPER_MODEL}' on {device} ({compute}). "
          f"First time this downloads the model, please wait...")
    root = os.getenv("WHISPER_CACHE_DIR") or None          # e.g. G:/GlamBotModels (default: your user folder on C:)
    if root:
        os.makedirs(root, exist_ok=True)
    where = root if root else "the default Hugging Face cache in your user folder"
    print("[voice] model files are kept in: " + where)

    

    model_path = os.path.join(
        root,
        "models--Systran--faster-whisper-large-v3",
        "snapshots",
        "edaa852ec7e145841d8ffdb056a99866b5f0a478"
    )

    m = WhisperModel(model_path, device=device, compute_type=compute)
    
    if device == "cuda":
        # Many Windows PCs have an NVIDIA GPU but not the CUDA libraries (cublas/cudnn).
        # Run a tiny test now so we can fall back to CPU instead of failing on the first voice note.
        segs, _ = m.transcribe(np.zeros(16000, dtype="float32"), language="en")
        list(segs)
    return m


def get_model():
    global _model
    if _model is not None:
        return _model
    with _lock:
        if _model is not None:
            return _model
        try:
            import faster_whisper  # noqa: F401
        except ImportError as exc:
            _state.update(status="error", error="faster-whisper is not installed. Run: pip install faster-whisper")
            raise VoiceUnavailable(_state["error"]) from exc
        _state.update(status="loading", error=None)
        devices = [WHISPER_DEVICE] if WHISPER_DEVICE in ("cpu", "cuda") else ["cuda", "cpu"]
        if WHISPER_DEVICE == "auto":
            try:
                import ctranslate2
                if ctranslate2.get_cuda_device_count() == 0:
                    devices = ["cpu"]
            except Exception:
                devices = ["cpu"]
        last_err = None
        for dev in devices:
            try:
                _model = _load(dev)
                _state.update(status="ready", device=dev, error=None)
                print(f"[voice] Whisper ready on {dev}.")
                return _model
            except Exception as exc:
                last_err = exc
                print(f"[voice] could not use {dev}: {exc}")
        _state.update(status="error", error=f"Whisper failed to load: {last_err}")
        raise VoiceUnavailable(_state["error"])


def warm_up():
    try:
        get_model()
    except Exception as exc:
        print(f"[voice] Whisper warm-up failed: {exc}")


def _language_probs(model, audio):
    if hasattr(model, "detect_language"):
        try:
            _, _, probs = model.detect_language(audio)
            return dict(probs)
        except Exception:
            pass
    _, info = model.transcribe(audio, language=None, beam_size=1)   # detection runs before decoding
    return dict(info.all_language_probs or [(info.language, info.language_probability)])


def _load_audio(path):
    """16 kHz mono float32 samples. The browser sends a ready-made WAV, so no ffmpeg/PyAV is needed;
    other formats fall back to faster-whisper's own decoder."""
    import wave
    import numpy as np
    try:
        with wave.open(path, "rb") as wf:
            if wf.getsampwidth() == 2 and wf.getframerate() == 16000:
                raw = wf.readframes(wf.getnframes())
                audio = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
                if wf.getnchannels() > 1:
                    audio = audio.reshape(-1, wf.getnchannels()).mean(axis=1)
                return audio
    except Exception:
        pass                                   # not a plain WAV
    try:
        from faster_whisper import decode_audio
        return decode_audio(path, sampling_rate=16000)
    except Exception as exc:
        raise ValueError("This audio format could not be read on the server. Update the audio libraries with: "
                         f"pip install -U av faster-whisper  ({exc})") from exc


def transcribe(path: str, ui_lang: str = "en") -> dict:
    if _state["status"] == "loading" and _model is None:
        raise VoiceUnavailable("The voice engine is still loading (the first start downloads the Whisper "
                               "model, about 1.5 GB). Please try again in a minute.")
    model = get_model()
    audio = _load_audio(path)
    duration = len(audio) / 16000.0
    if duration > 125:
        raise ValueError("Audio is longer than 2 minutes. Please use a shorter voice note.")
    if duration < 0.4:
        return {"text": "", "language": ui_lang, "duration": duration}

    try:
        probs = _language_probs(model, audio)
        p_ur = sum(probs.get(code, 0.0) for code in URDU_LIKE)
        p_en = probs.get("en", 0.0)
        if ui_lang == "ur":
            p_ur *= 1.3
        lang = "ur" if p_ur > p_en else "en"

        kwargs = dict(
            language=lang, beam_size=5, vad_filter=True,
            vad_parameters={"min_silence_duration_ms": 500},
            condition_on_previous_text=False,
            initial_prompt=URDU_PROMPT if lang == "ur" else ENGLISH_PROMPT,
            temperature=[0.0, 0.2, 0.4],
        )
        import inspect
        if "hotwords" in inspect.signature(model.transcribe).parameters:      # newer faster-whisper only
            kwargs["hotwords"] = URDU_HOTWORDS if lang == "ur" else ENGLISH_HOTWORDS
        segments, _ = model.transcribe(audio, **kwargs)
        segs = list(segments)
        text = " ".join(s.text.strip() for s in segs).strip()
    except Exception as exc:
        traceback.print_exc()
        raise VoiceUnavailable(f"Transcription failed: {exc}") from exc

    if text and (text in URDU_PROMPT or text in ENGLISH_PROMPT):      # echo of the prompt on silence
        text = ""
    # Low confidence = Whisper itself was unsure (noise, mumbling, no real speech)
    if segs:
        avg_lp = sum(x.avg_logprob for x in segs) / len(segs)
        low = avg_lp < -1.0 or max(x.no_speech_prob for x in segs) > 0.6
    else:
        low = True
    return {"text": text, "language": lang, "duration": round(duration, 2), "low_confidence": bool(low),
            "peaks": _peaks(audio)}


def _peaks(audio, bars=40):
    """Waveform heights (8-100) for the voice-note bubble."""
    import numpy as np
    n = len(audio)
    if n == 0:
        return [8] * bars
    chunks = np.array_split(np.abs(audio), bars)
    vals = np.array([float(c.mean()) if len(c) else 0.0 for c in chunks])
    top = vals.max() or 1.0
    return [int(8 + 92 * (v / top) ** 0.7) for v in vals]
