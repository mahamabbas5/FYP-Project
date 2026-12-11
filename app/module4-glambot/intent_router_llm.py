"""
Glam Bot — local LLM brain (Ollama, 100% free, runs on your machine).

- One streaming call per normal message, so replies appear word by word.
- Reply language follows the user's own message: English / Urdu script / Roman Urdu.
- Short replies; prices only in Pakistani Rupees (Rs) and only when the user asks about cost.
- Sketches: "make a black frock", "sketch a lehenga", "khaka banao", "yes generate it" (after the
  bot offered a sketch) or "make it blue" (after a sketch) all produce an image via sketch_service.
- Module hand-off cards: Module 6 for sketches; Module 5 (recommendations) only when the user asks
  for recommendations / suggestions / options; other modules by their own keywords.
"""

import json
import os
import re
import threading
import queue
from dataclasses import dataclass
from typing import Optional

import requests

from chat_common import extract_entities, score_intent, URDU_SCRIPT_RE, INTENTS, GARMENTS
import sketch_service

OLLAMA_BASE = os.getenv("OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/")
OLLAMA_CHAT = OLLAMA_BASE + "/api/chat"
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "gemma3:4b")
KEEP_ALIVE = os.getenv("OLLAMA_KEEP_ALIVE", "1h")   # keep the model in memory between messages

_session = requests.Session()
_session.trust_env = False                          # Ollama is local; ignore system proxies


@dataclass
class RouterResult:
    reply: str
    intent: str
    module: Optional[str] = None
    engine: str = "llm_powered"
    image_url: Optional[str] = None


# ============================================================== language
# Words that appear in Roman Urdu but (almost) never in English, including common misspellings.
ROMAN_WORDS = set("""
mujhe mujhy mujhko mjhe mera meri mere mery humein hamein hamara humara aap ap apka apki apke apko aapko
tum tumhara tumhari tera teri
kya kia kyun kyon kiun kaise kese kaisa kaisi kesi kahan kahaan kab kitna kitni kitne kaun kon konsa konsi
hai hain hy hn hen tha thi thay thy ho hon hoga hogi hogy hona raha rahi rahe rha rhi
chahiye chahie chaiye chahye chaye chahta chahti chahte
karo kro karein karen krein kijiye kijye krna karna karni krni kardo krdo kar do kr
bana banao banado bnao bnado banayein banain banaen banaye
dikhao dikha dikhaen dikhayein dikhaye batao btao bataen batayein bataiye bta samjhao
ke ki ka ko se sy mein mai pe py aur or ya bhi nahi nahin nai haan jee hoon hun hu ky kay ka
wala wali wale acha accha achi achha bohat bohot bahut buhat bht zyada ziada thora thoda
sasta mehnga mehenga rang kapra kapray kapre libas darzi silai naap shadi shaadi baraat walima
khaka naksha tasveer tasweer jaisa jaisi waisa yeh ye woh wo isko usko iska uska iske uske
lagega lagegi lagta lagti pehen pehna pehnna pehenna karega karegi chalega upar neeche sath saath
bazu baazu gala daman lamba lambi chota choti
""".split())
ROMAN_WORDS -= {"or", "to", "me", "main", "is", "us", "he", "the"}


def detect_reply_language(text: str, history: list, ui_lang: str = "en") -> str:
    """Returns 'en', 'ur' (Urdu script) or 'roman' (Roman Urdu), based on the user's own words."""
    def classify(t: str) -> Optional[str]:
        t = t or ""
        urdu_chars = len(URDU_SCRIPT_RE.findall(t))
        latin = re.findall(r"[A-Za-z']+", t)
        if urdu_chars and urdu_chars >= len("".join(latin)) * 0.3:
            return "ur"
        if not latin:
            return None
        hits = sum(1 for w in latin if w.lower() in ROMAN_WORDS)
        if hits >= 2 or (hits >= 1 and len(latin) <= 3):
            return "roman"
        if len(latin) <= 2:
            return None          # one or two neutral words ("lehenga", "red?"): keep the conversation's language
        return "en"

    lang = classify(text)
    if lang:
        return lang
    for h in reversed(history):
        if h["role"] == "user":
            lang = classify(h["content"])
            if lang:
                return lang
    return "ur" if ui_lang == "ur" else "en"


LANG_RULE = {
    "en": "Reply in English.",
    "ur": "Reply ONLY in Urdu, written in Urdu script (اردو). Never use English letters or Hindi "
          "(Devanagari) script, except for brand names.",
    "roman": "Reply ONLY in Roman Urdu: the Urdu language written with English letters, the way people in "
             "Pakistan text (for example: 'Aap ke liye maroon lehenga bohat khoobsurat lagega'). "
             "Do not use Urdu script and do not switch to plain English.",
}


# ============================================================== prompts
SYSTEM_PROMPT = """You are Glam Bot, the friendly AI fashion stylist inside FitCheck, a Pakistani fashion app.
You help with outfits, colours, fabrics, Pakistani and western wear (shalwar kameez, lehenga, gharara,
sharara, saree, abaya, kurta, maxi, gowns), wedding, Eid, mehndi and party looks, hijab and modest styling,
stitching, skin tone, body shape and accessories.

Rules:
- Answer exactly what the user asked, using the conversation. Short follow-ups ("aur red mein?", "yes",
  "what about shoes") continue the previous topic.
- KEEP IT SHORT: at most 3 short sentences (about 50 words). Use a list only when the user asks for options
  or ideas, with at most 4 one-line points. Ask at most one question, and only if it truly helps.
- Be specific: name concrete colours, fabrics, cuts, necklines and embroidery.
- Do NOT mention prices, cost, rupees or budget unless the user asks about price, cost or budget.
  When they do, use Pakistani Rupees written as "Rs" (for example Rs 15,000). Never use ₹, INR or Indian rupees.
- If the user sends a photo, base your answer on what you actually see in it.
- Never invent specific shop stock, product links or exact product prices.
- Sketches are created by the app separately. Never write image tags or placeholders, and never claim that a
  sketch or picture is shown in your message. You may offer to make a sketch when it would help.
- If a question is not about fashion, answer briefly and kindly, then steer back to fashion.

LANGUAGE (most important rule): {lang_rule}"""

SKETCH_PROMPT_SYSTEM = """You turn a user's fashion design request into an English prompt for an image generator.
Use the whole conversation: keep every design detail the user gave earlier and apply any change asked for now.
Urdu words: gala = neckline, bazu/baazu = sleeves, daman = hem, lamba/lambi = long, chota/choti = short.
If the user sent a photo of an outfit, use its details. Fill missing details with tasteful choices that suit
the garment. Describe: garment type, colours, fabric, neckline, sleeves, length and silhouette, embroidery or
embellishment, dupatta or accessories. Under 60 words, no people's names, no prices.
Return JSON: {"prompt": "...", "summary": "..."} where summary is a 6-12 word English title of the design."""

ACTION_SYSTEM = """You classify the user's latest message in a fashion chat app. The app can draw outfit sketches.
Return JSON {"action": "sketch"} or {"action": "chat"}.
"sketch" = the user wants the app to make, create, design, draw or generate an outfit or a picture of it. Examples:
  "make a black long frock", "design me a lehenga", "ek white suit banao", "yes generate it" or "haan bana do"
  after the assistant offered a sketch, or a change to a sketch that was just shown ("make it blue",
  "sleeves full kar do", "add golden embroidery").
"chat" = anything else: questions, advice, opinions, recommendations, suggestions, thanks, greetings,
  "how do I make my outfit look slimmer"."""

SKETCH_REPLY_TASK = ("[A sketch of this design is being created by the app: \"{summary}\". "
                     "In ONE or TWO short sentences, say what you designed with its key features and invite changes "
                     "(colour, sleeves, neckline or embroidery). No prices. No image tags. {lang_rule}]")

# ============================================================== intent signals
_SKETCH_WORDS = re.compile(
    r"\b(sketch\w*|draw|drawing|drawn|illustrat\w*|render|visuali[sz]e|khaka|khakha|khaaka|naksha|naqsha|"
    r"croquis|mock ?up)\b|خاکہ|خاکے|اسکیچ|سکیچ|ڈرائنگ|نقشہ", re.I)
_MAKE_VERBS = (r"(make|create|generate|design|produce|bana|banao|banado|bana do|banain|banayein|banaen|bnao|bna do|"
               r"bnado|بنا|بنائیں|بناؤ|بنا دیں|بنا دو)")
_IMAGE_NOUNS = r"(image|picture|pic|tasveer|tasweer|tasvir|تصویر|ڈیزائن)"
_MAKE_IMAGE = re.compile(rf"{_MAKE_VERBS}.{{0,40}}{_IMAGE_NOUNS}|{_IMAGE_NOUNS}.{{0,25}}{_MAKE_VERBS}", re.I)
_MAYBE_SKETCH = re.compile(rf"\b{_MAKE_VERBS}\b|\b(generate|create|design)\b|بنا|تیار", re.I)
_AFFIRM = re.compile(r"\b(yes|yeah|yep|yup|sure|ok|okay|go ahead|please|plz|haan|han|ji|jee|bilkul|zaroor|zarur|"
                     r"theek|thik|do it|kar do|kardo|krdo)\b|ہاں|جی|ضرور|بالکل|ٹھیک", re.I)
_OFFERED_SKETCH = re.compile(r"sketch|khaka|draw|design|خاکہ|اسکیچ|ڈیزائن", re.I)
_RECO_WORDS = re.compile(
    r"\b(recommend\w*|suggest\w*|options?|ideas?|alternatives?|show me|what should i wear|what to wear|"
    r"tajweez|mashwara|mashura|dikhao|dikhaen|dikhayein|kya pehnu|kya pehnoon)\b|تجاویز|تجویز|مشورہ|آپشن|دکھائیں|دکھاؤ",
    re.I)


_OUTFIT_WORDS = re.compile(r"\b(dress|outfit|suit|shirt|kameez|frock|gown|maxi|lehenga|lehnga|saree|sari|kurta|kurti|"
                           r"abaya|gharara|sharara|blouse|top|skirt|jumpsuit|jora|joda|libas)\b|لباس|جوڑا|سوٹ|فراک", re.I)
_QUESTION = re.compile(r"\?|؟|^\s*(how|why|what|which|kaise|kese|kyun|kya|کیسے|کیوں|کیا)\b", re.I)


def wants_sketch(text: str) -> bool:
    """Unmistakable sketch requests (no model call needed)."""
    t = text or ""
    if _SKETCH_WORDS.search(t) or _MAKE_IMAGE.search(t):
        return True
    # "make a black long frock", "ek white suit banao" -> design it
    return bool(_MAYBE_SKETCH.search(t) and _OUTFIT_WORDS.search(t) and not _QUESTION.search(t))


# ============================================================== output cleaning
_SPECIAL = re.compile(r"<\s*/?\s*(start_of_image|end_of_image|image_soft_token|start_of_turn|end_of_turn|"
                      r"image|img|bos|eos|pad)\s*/?\s*>", re.I)


def clean_text(s: str) -> str:
    s = _SPECIAL.sub("", s or "")
    s = re.sub(r"₹\s*", "Rs ", s)
    s = re.sub(r"\bINR\s*", "Rs ", s)
    s = re.sub(r"\bIndian [Rr]upees?\b", "Pakistani Rupees", s)
    return s


class _TokenFilter:
    """Cleans the stream, holding back a possible half-received <tag> until it is complete."""
    def __init__(self):
        self.buf = ""

    def feed(self, piece):
        self.buf += piece
        i = self.buf.rfind("<")
        if i != -1 and ">" not in self.buf[i:] and len(self.buf) - i < 30:
            out, self.buf = self.buf[:i], self.buf[i:]
        else:
            out, self.buf = self.buf, ""
        return clean_text(out)

    def flush(self):
        out, self.buf = clean_text(self.buf), ""
        return out


# ============================================================== Ollama helpers
class OllamaUnavailable(RuntimeError):
    pass


def _payload(messages, *, stream, fmt=None, temperature=0.5, num_predict=260):
    p = {
        "model": OLLAMA_MODEL,
        "messages": messages,
        "stream": stream,
        "keep_alive": KEEP_ALIVE,
        "options": {"temperature": temperature, "top_p": 0.9, "repeat_penalty": 1.1,
                    "num_ctx": 4096, "num_predict": num_predict},
    }
    if fmt is not None:
        p["format"] = fmt
    return p


def _post(payload, stream):
    try:
        r = _session.post(OLLAMA_CHAT, json=payload, stream=stream, timeout=(5, 300))
    except requests.ConnectionError as exc:
        raise OllamaUnavailable("Ollama is not running (start the Ollama app or run: ollama serve)") from exc
    if r.status_code == 404:
        raise OllamaUnavailable(f"Model '{OLLAMA_MODEL}' is not installed. Run: ollama pull {OLLAMA_MODEL}")
    if not r.ok:
        raise RuntimeError(f"Ollama HTTP {r.status_code}: {r.text[:300]}")
    return r


def _json_call(messages, schema, num_predict=200):
    r = _post(_payload(messages, stream=False, fmt=schema, temperature=0.1, num_predict=num_predict), False)
    return json.loads(r.json().get("message", {}).get("content") or "{}")


def _stream_tokens(messages, num_predict=260):
    r = _post(_payload(messages, stream=True, num_predict=num_predict), True)
    f = _TokenFilter()
    with r:
        for line in r.iter_lines():
            if not line:
                continue
            chunk = json.loads(line)
            piece = f.feed(chunk.get("message", {}).get("content", ""))
            if piece:
                yield piece
            if chunk.get("done"):
                break
    tail = f.flush()
    if tail:
        yield tail


def warm_up():
    """Load the model into memory at server start so the first message is fast."""
    try:
        _session.post(OLLAMA_CHAT, json={"model": OLLAMA_MODEL, "messages": [], "keep_alive": KEEP_ALIVE},
                      timeout=(5, 300))
        print(f"[glambot] Ollama model '{OLLAMA_MODEL}' loaded.")
    except Exception as exc:
        print(f"[glambot] Ollama warm-up skipped: {exc}")


def ollama_status():
    try:
        r = _session.get(OLLAMA_BASE + "/api/tags", timeout=3)
        names = [m.get("name", "") for m in r.json().get("models", [])]
        ok = any(n == OLLAMA_MODEL or n.split(":")[0] == OLLAMA_MODEL for n in names)
        return {"running": True, "model": OLLAMA_MODEL, "model_installed": ok}
    except Exception as exc:
        return {"running": False, "model": OLLAMA_MODEL, "error": str(exc)}


# ============================================================== messages
OFFLINE_MSG = {
    "en": "I can't reach my AI engine right now. Please make sure Ollama is running and try again.",
    "roman": "Abhi mera AI engine connect nahi ho raha. Please check karein ke Ollama chal raha hai, phir dobara try karein.",
    "ur": "ابھی میرا اے آئی انجن دستیاب نہیں۔ براہ کرم یقینی بنائیں کہ اولاما چل رہا ہے، پھر دوبارہ کوشش کریں۔",
}
SKETCH_FAIL_MSG = {
    "en": " (The sketch image could not be generated this time. Please ask again in a few seconds.)",
    "roman": " (Is dafa sketch image nahi ban saki. Kuch second baad dobara try karein.)",
    "ur": " (اس بار خاکے کی تصویر نہیں بن سکی۔ چند سیکنڈ بعد دوبارہ کوشش کریں۔)",
}


def _route_module(text, has_image):
    """Hand-off card for non-sketch replies."""
    text = text or ""
    if _RECO_WORDS.search(text):
        return "outfit_search", INTENTS["outfit_search"]["module"]
    sc = score_intent(text, extract_entities(text), {})
    if sc.key in ("try_on", "hijab", "vendor", "budget", "skin_tone", "body", "mood", "style_dna", "brand") \
            and sc.confidence >= 0.7:
        return sc.key, INTENTS[sc.key]["module"]
    if has_image:
        return "image_query", None
    return (sc.key if sc.key and sc.key not in ("sketch", "outfit_search") else "general"), None


def _decide_sketch(text, history, last_bot_had_sketch):
    """True if this message should produce a sketch."""
    if wants_sketch(text):
        return True
    if not text:
        return False
    last_bot = next((h["content"] for h in reversed(history) if h["role"] == "assistant"), "")
    maybe = (_MAYBE_SKETCH.search(text)
             or last_bot_had_sketch
             or (_AFFIRM.search(text) and _OFFERED_SKETCH.search(last_bot)))
    if not maybe:
        return False
    ans = _json_call(
        [{"role": "system", "content": ACTION_SYSTEM}] + history[-2:] + [{"role": "user", "content": text}],
        {"type": "object", "properties": {"action": {"type": "string", "enum": ["sketch", "chat"]}},
         "required": ["action"]},
        num_predict=20)
    return ans.get("action") == "sketch"


# ============================================================== main entry
def respond_stream(text, history, image_b64=None, ui_lang="en", last_bot_had_sketch=False):
    """
    Generator of events:
      {"type": "status", "stage": "sketch"}       a sketch is being drawn
      {"type": "token", "text": "..."}            streamed reply text
      {"type": "image", "url": "/media/..."}      finished sketch
      {"type": "final", reply, intent, module, image_url, language}
    """
    text = (text or "").strip()
    history = [h for h in history if h.get("content")][-12:]
    lang = detect_reply_language(text, history, ui_lang)
    lang_rule = LANG_RULE[lang]
    system = {"role": "system", "content": SYSTEM_PROMPT.format(lang_rule=lang_rule)}

    try:
        sketch = _decide_sketch(text, history, last_bot_had_sketch)
    except OllamaUnavailable as exc:
        print("[glambot]", exc)
        yield {"type": "token", "text": OFFLINE_MSG[lang]}
        yield {"type": "final", "reply": OFFLINE_MSG[lang], "intent": "error", "module": None,
               "image_url": None, "language": lang}
        return
    except Exception as exc:
        print("[glambot] sketch decision failed:", exc)
        sketch = False

    if sketch:
        yield from _sketch_flow(text, history, image_b64, lang, lang_rule, system)
        return

    user_msg = {"role": "user",
                "content": (text or "Please look at this photo and give me styling advice.")
                + f"\n\n[Keep it short. {lang_rule}]"}
    if image_b64:
        user_msg["images"] = [image_b64]

    intent, module = _route_module(text, bool(image_b64))
    reply = ""
    try:
        for piece in _stream_tokens([system] + history + [user_msg]):
            reply += piece
            yield {"type": "token", "text": piece}
    except OllamaUnavailable as exc:
        print("[glambot]", exc)
        reply = OFFLINE_MSG[lang]
        yield {"type": "token", "text": reply}
        intent, module = "error", None
    except Exception as exc:
        print("[glambot] Ollama stream error:", exc)
        if not reply:
            reply = OFFLINE_MSG[lang]
            yield {"type": "token", "text": reply}
    yield {"type": "final", "reply": clean_text(reply).strip(), "intent": intent, "module": module,
           "image_url": None, "language": lang}


def _sketch_flow(text, history, image_b64, lang, lang_rule, system):
    yield {"type": "status", "stage": "sketch"}

    # 1. English image prompt from the whole conversation (works for Urdu / Roman Urdu input too).
    prompt, summary = None, None
    try:
        req = {"role": "user", "content": text or "Design an outfit inspired by this photo."}
        if image_b64:
            req["images"] = [image_b64]
        out = _json_call([{"role": "system", "content": SKETCH_PROMPT_SYSTEM}] + history[-8:] + [req],
                         {"type": "object",
                          "properties": {"prompt": {"type": "string"}, "summary": {"type": "string"}},
                          "required": ["prompt", "summary"]},
                         num_predict=180)
        prompt, summary = (out.get("prompt") or "").strip(), (out.get("summary") or "").strip()
    except Exception as exc:
        print("[glambot] sketch prompt error:", exc)
    if not prompt:
        e = extract_entities(" ".join([h["content"] for h in history if h["role"] == "user"][-3:] + [text]))
        prompt = " ".join(x for x in (e["color"], e["fabric"], e["garment"] or "Pakistani formal dress") if x)
        prompt += ", elegant embroidery, full length"
        summary = prompt

    # 2. Generate the image in the background while the reply streams.
    result_q: "queue.Queue" = queue.Queue()
    threading.Thread(target=lambda: result_q.put(sketch_service.generate_sketch(prompt)), daemon=True).start()

    # 3. Short description in the user's language.
    reply = ""
    task = SKETCH_REPLY_TASK.format(summary=summary, lang_rule=lang_rule)
    try:
        for piece in _stream_tokens([system] + history[-6:]
                                    + [{"role": "user", "content": (text or "Design an outfit") + "\n\n" + task}],
                                    num_predict=140):
            reply += piece
            yield {"type": "token", "text": piece}
    except Exception as exc:
        print("[glambot] sketch reply error:", exc)

    image_url = result_q.get()            # waits for the image (usually 5-25 s)
    if image_url:
        yield {"type": "image", "url": image_url}
    else:
        reply += SKETCH_FAIL_MSG[lang]
        yield {"type": "token", "text": SKETCH_FAIL_MSG[lang]}

    yield {"type": "final", "reply": clean_text(reply).strip(), "intent": "sketch", "module": "dress_sketch",
           "image_url": image_url, "language": lang, "sketch_prompt": prompt}


# ============================================================== backward-compatible API
def process_message(text, context=None, language_hint="en", image_b64=None):
    """Non-streaming wrapper (used by evaluation scripts and the plain /message endpoint)."""
    context = context or {}
    history = [{"role": h["role"], "content": str(h["content"])}
               for h in (context.get("conversation_history") or []) if h.get("content")]
    final = {}
    for ev in respond_stream(text, history, image_b64, language_hint,
                             context.get("last_bot_had_sketch", False)):
        if ev["type"] == "final":
            final = ev
    return RouterResult(reply=final.get("reply", ""), intent=final.get("intent", "general"),
                        module=final.get("module"), image_url=final.get("image_url"))
