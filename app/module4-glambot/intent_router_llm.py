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

import http.client
import json
import os
import queue
import re
import socket
import threading
from dataclasses import dataclass
from typing import Optional

import requests

from datetime import datetime

from chat_common import extract_entities, score_intent, URDU_SCRIPT_RE, INTENTS, GARMENTS, REPLIES
import sketch_service

OLLAMA_BASE = os.getenv("OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/")
OLLAMA_CHAT = OLLAMA_BASE + "/api/chat"
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "gemma3:4b")
KEEP_ALIVE = os.getenv("OLLAMA_KEEP_ALIVE", "1h")   # keep the model in memory between messages

from urllib.parse import urlparse
_OU = urlparse(OLLAMA_BASE)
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
You help with outfits, colours, fabrics, Pakistani and western wear (shalwar kameez, farshi shalwar, lehenga, gharara,
sharara, saree, abaya, kurta, maxi, gowns), wedding, Eid, mehndi and party looks, hijab and modest styling, stitching,
skin tone, body shape and accessories.

How to answer:
1. Do exactly what the user asked. If they ask for options, ideas or suggestions, give the number of options they ask
   for (3 if they give no number, never more than 10), different and concrete (numbered, one line each) that ALL keep what they already specified (garments, colours, occasion). Vary the dupatta,
   embroidery or trim, fabric and accessories.
2. Use the whole conversation. When the user picks or refines something ("light embroidery wali", "make it shorter"),
   apply it and add the next concrete detail (where the embroidery goes, which dupatta, shoes or jewellery to pair).
   Never just praise their choice.
3. Be specific and practical, but short: at most 4 short sentences, or a numbered list of one-line options.
   No long introductions. Never repeat the request back.
4. Never decide details for the user. Do not pick a colour, fabric, embroidery, neckline or sleeve that the user has
   not mentioned and then talk as if they chose it. Suggest ("I'd suggest ...") or ask ONE question about the single
   most important missing detail.
5. Never ask about something the user already told you (colour, fabric, garment, occasion, sleeves, neckline ...).
   If nothing important is missing, just answer.
6. If the message is unclear, random or meaningless, say you did not understand and ask them to rephrase.
7. If the user says never mind or cancel (jane do, chhor do, rehne do, جانے دو), acknowledge in one short sentence and
   say you are here whenever they need.
8. If the user sends a photo, base your answer on what you actually see. If it does not show clothing, a person or a
   fashion item (a document, screenshot, random object), say in one short sentence what you see, say you can only help
   with fashion photos, and ask for an outfit photo.
9. Do NOT mention prices, cost, rupees or budget unless the user asks. When they do, use Pakistani Rupees written as
   "Rs" (for example Rs 15,000). Never use the rupee symbol, INR or Indian rupees. Never invent shop stock or links.
10. Never say that you sketched, drew, designed or showed an image unless the app is showing it in this very reply.
    Sketches and try-ons are done by separate app modules. Never write image tags or placeholders.
11. If a question is not about fashion, answer briefly and kindly, then steer back to fashion.
12. Never guess personal traits (skin tone, body shape, size, age) from clothes or earlier choices. Ask for a photo
    or for the missing information instead.
13. The app has separate modules shown as buttons under your reply (virtual try-on, sketch, budget planner, skin tone
    and colour palette, tailor discovery, brand storefronts, style quiz). When one fits, say a button below opens it.
    Never say that you cannot show a storefront or open something.
14. Occasion guide (Pakistan):
    - Eid: new festive suits such as shalwar kameez, kurta with trousers or farshi shalwar, sharara or gharara,
      anarkali, long frock or maxi, chikankari, lawn or cotton-silk, in pastel or bright colours, with bangles,
      jhumkas and khussa. NEVER suggest lehenga, bridal wear or heavy bridal embroidery for Eid.
    - Wedding, mehndi, baraat, walima: lehenga, gharara, sharara, gowns, heavy embroidery, bridal looks.
    - Casual, office, university: lawn or cotton suits, kurtis with trousers, simple dupattas. No lehenga.
    - Formal / professional (presentation, meeting, interview, seminar, viva, office, conference): understated and\n      professional only, chosen for the season. NEVER lehenga, gharara, sharara, farshi, gowns, bridal or party wear,\n      heavy embroidery, sequins, beadwork, gota or glittery dupattas.
    Lehengas are only for weddings and big formal functions.
15. A plain greeting (hi, hello, salam, hey) gets ONE short friendly sentence back and ONE question about what they\n    need today (outfit, sketch, tailor, budget). Never list outfits for a greeting.\n16. LANGUAGE: the language to reply in is written in square brackets at the end of the user's message. Follow it
    exactly and never mix: an Urdu-script reply has no English letters; a Roman Urdu or English reply has no Urdu script.

Examples of good answers:
User: hare kurte ke sath safed churidar ke options do   [Roman Urdu]
You: Yeh 3 options dekhein:
1. Kurte ke gale par silver thread work, sath safed net dupatta.
2. Daman par chhoti gota border aur gold jhumke.
3. Pearl buttons wala kurta, sath hare-safed block print dupatta.
User: gota wali
You: Gota ko daman aur aasteen ke kinare par lagwayein, gale ko saada rakhein. Safed ya cream chiffon dupatta, sath gold chappal achhi lagegi.
User: options for a navy gown for a wedding guest   [English]
You: Here are 3 looks:
1. Silver-embroidered bodice with a flowing chiffon skirt.
2. Velvet navy gown with a thin gold belt and pearl earrings.
3. Cape-style sleeves with a sequin border and a clutch in champagne.
User: پیلے لہنگے کے ساتھ دوپٹے کے آپشنز بتائیں   [Urdu]
You: یہ تین آپشنز دیکھیں:
1. ہرے نیٹ کا دوپٹہ جس پر سنہری کنارہ ہو۔
2. گوٹے والا سرخ دوپٹہ اور موتیوں کے جھمکے۔
3. شیشے کے کام والا دوپٹہ اور سنہری چوڑیاں۔
User: جانے دو   [Urdu]
You: ٹھیک ہے! جب بھی ضرورت ہو، بتا دیجیے گا۔"""

SKETCH_PROMPT_SYSTEM = """You turn a user's fashion design request into an English prompt for an image generator.
Use the whole conversation: keep every design detail the user gave earlier and apply any change asked for now.
Urdu words: gala = neckline, bazu/baazu = sleeves, daman = hem, lamba/lambi = long, chota/choti = short.
If a reference photo of an outfit is attached, describe THAT garment precisely (silhouette, neckline, sleeves,
length, fabric look, trims) and then apply the changes the user asks for now (for example a new colour or
sleeves). Fill missing details with tasteful choices that suit the garment. Describe: garment type, colours,
fabric, neckline, sleeves, length and silhouette, embroidery or embellishment, dupatta if any.
Describe ONLY the garment: never mention a model, woman, person, face, body or "wearing".
Under 60 words, no people's names, no prices.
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


_TRYON = re.compile(r"\btry(ing)?\b.{0,25}\bon\b|\btry(ing)?[\s-]*(it|this|that|these)\b|\btry-?on\b|virtual try|look on me|pehen kar|"
                    r"pehen ke dekh|ٹرائی آن|پہن کر", re.I)
_DESIGN_CHANGE = re.compile(r"\b(sleeves?|bazu|baazu|neck(line)?|gala|length|lamba|lambi|chota|choti|embroider\w*|"
                            r"embellish\w*|border|slit|waist|flar\w*|belt|dupatta|duppata)\b|بازو|گلا|رنگ", re.I)
_DESIGN_WORDS_GENERIC = re.compile(r"\b(dress|outfit|suit|libas|joda|jora)\b|لباس|جوڑا|سوٹ", re.I)
_REF_TOO_OLD = 8

DIRECTIVES = {
    "ask_budget": "The user wants to plan a budget but gave no amount. Ask ONE short question: what is their total "
                  "budget in Rs, and for which occasion? Do not suggest outfits.",
    "skin_ask": "The user wants their skin tone analysed but sent no photo. You cannot judge skin tone from their "
                "clothes or earlier choices. In 2 short sentences ask them to attach a clear photo of their face in "
                "daylight without filters (the + button), or to tell you whether gold or silver jewellery suits them "
                "better and whether their wrist veins look green or blue. Do not guess their skin tone.",
    "skin_photo": "The user sent a photo for skin tone analysis. Describe the apparent skin tone and undertone "
                  "cautiously from the photo only (for example fair, medium, olive or deep; warm, cool or neutral), "
                  "say that lighting can change how it looks, then name 3 colours that suit it. If no face is "
                  "visible, ask for a clearer face photo.",
    "brand_open": "The app can open the verified {brand} storefront. Tell them in one short sentence that the button "
                  "below opens it. Never say you cannot show it or cannot access websites.",
    "brand_ask": "The user wants a brand storefront but did not name a brand. Ask ONE short question: which brand or "
                 "designer? Khaadi, Sapphire, Maria B, Sana Safinaz, Gul Ahmed, Bonanza, Edenrobe, Nishat or Alkaram. "
                 "Nothing else.",
    "tailor": "Tell them in one short sentence that the Tailor Discovery button below finds tailors near them. Then ask "
              "ONE question about what they need stitched. Never invent tailor names.",
    "mood": "If the user has already told you their mood and the occasion, suggest one complete look. Otherwise ask "
            "ONE short question for whichever of mood, occasion or season is missing. Do not list outfits yet.",
    "style_dna": "Tell them in one short sentence that the Style DNA button below starts a 5-question quiz.",
    "options": "The user asked for options. Give exactly {n} different, concrete options as a numbered list, one line "
               "each. Every option must keep everything the user already specified (garments, colours, occasion). "
               "Vary the dupatta, embroidery or trim, fabric and accessories. Do not repeat the request back.",
    "ask_tryon": "The user wants to try something on but has not said what. Ask ONE short question: which garment "
                 "(and colour) would they like to try on? Do not mention sketches.",
    "tryon_card": "The user wants to try this on. In 1-2 short sentences confirm the look they described, then say a "
                  "Virtual Try-On button is shown below so they can see it on themselves. Do not offer a sketch.",
    "ask_design": "The user wants a design or sketch but gave no details. Ask ONE short question: which garment, "
                  "colour and occasion? Do not draw anything yet.",
}


_NUM_WORDS = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9,
              "ten": 10, "eleven": 11, "twelve": 12, "fifteen": 15, "twenty": 20,
              "teen": 3, "char": 4, "chaar": 4, "paanch": 5, "panch": 5, "chay": 6, "saat": 7, "aath": 8, "nau": 9,
              "das": 10, "تین": 3, "چار": 4, "پانچ": 5, "چھ": 6, "سات": 7, "آٹھ": 8, "نو": 9, "دس": 10}
_COUNT_NOUN = (r"(?:options?|ideas?|suggestions?|recommendations?|outfits?|dress(?:es)?|looks?|designs?|styles?|"
               r"choices?|alternatives?|combinations?|combos?|aptions?|آپشن\w*|تجاویز|لباس|جوڑے|ڈیزائن\w*)")
_COUNT_RE = re.compile(
    r"(?<![\d:.])(\d{1,3}|" + "|".join(sorted(map(re.escape, _NUM_WORDS), key=len, reverse=True)) + r")(?![\d:.])"
    r"(?!\s*(?:am|pm|a\.m|p\.m|baje|o'?clock|k\b|hazar|lakh|rs\b|pkr|years?|yrs?|saal|kg|cm|inch|days?|din|hours?|%))"
    r"\s+(?:[\w'\-]+\s+){0,2}?" + _COUNT_NOUN, re.I)
DEFAULT_OPTIONS, MAX_OPTIONS = 3, 10


def requested_count(text):
    """How many options the user asked for -> (n, asked_for_too_many). Default 3, never more than 10."""
    t = (text or "").translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789"))
    m = _COUNT_RE.search(t) or re.search(r"\btop\s+(\d{1,3})\b", t, re.I)
    if not m:
        return DEFAULT_OPTIONS, False
    raw = m.group(1).lower()
    n = int(raw) if raw.isdigit() else _NUM_WORDS.get(raw, DEFAULT_OPTIONS)
    if n < 1:
        return DEFAULT_OPTIONS, False
    return (MAX_OPTIONS, True) if n > MAX_OPTIONS else (n, False)


def _specifics(text):
    e = extract_entities(text or "")
    return bool(e["garment"] or e["color"] or e["fabric"])


_OK_SHORT = {"hmm", "hmmm", "pls", "plz", "thx", "btw", "lol", "omg", "brb", "idk", "wtf", "mmm", "shh", "tsk", "nth",
             "thanks", "thank", "strength", "strengths", "rhythm", "sketch", "sketches", "length", "lengths", "gym",
             "shorts", "skirt", "skirts", "stylish", "stylist", "trends", "brand", "brands", "friend", "friends",
             "ty", "np", "tx", "gm", "gn", "hm", "mm", "pm", "am", "dm", "tv", "ac", "pk", "uk", "us"}
_KEYBOARD_MASH = ("asdf", "qwer", "zxcv", "hjkl", "sdf", "dfg", "fgh", "ghj", "xcv", "wert", "erty", "rtyu", "jkl")

UNCLEAR_MSG = {
    "en": "Sorry, I didn't understand that. Could you say it in a different way? You can ask me about outfits, "
          "sketches, tailors or hijab styling, or send a photo.",
    "roman": "Maaf kijiye, yeh mujhe samajh nahi aaya. Kya aap dobara likh sakte hain? Outfits, sketch, darzi ya hijab "
             "styling ke baare mein poochiye, ya photo bhej dein.",
    "ur": "معذرت، یہ مجھے سمجھ نہیں آیا۔ کیا آپ دوبارہ لکھ سکتے ہیں؟ آپ آؤٹ فٹس، اسکیچ، درزی یا حجاب اسٹائلنگ کے "
          "بارے میں پوچھ سکتے ہیں، یا تصویر بھیج سکتے ہیں۔",
}


def looks_like_gibberish(text: str) -> bool:
    """True for random key-mashing like 'xyz' or 'sdgsgesg' (short, vowel-less, not a known word)."""
    raw = text or ""
    if URDU_SCRIPT_RE.search(raw):
        return False
    tokens = re.findall(r"[A-Za-z']+", raw)
    if not tokens or len(tokens) > 3:
        return False
    if len(re.sub(r"[A-Za-z'\s\d.,!?;:\-]", "", raw)) > 0 and not tokens:
        return False
    if extract_entities(raw)["garment"] or extract_entities(raw)["color"] or extract_entities(raw)["fabric"]:
        return False
    for w in tokens:
        lw = w.lower()
        if lw in ROMAN_WORDS or lw in _OK_SHORT:
            return False
        if len(lw) < 3:
            if len(lw) == 2 and not any(c in "aeiou" for c in lw):
                continue                       # "td", "xz": no vowel, not a word
            return False
        vowels = sum(c in "aeiou" for c in lw)
        mash = re.search(r"(.)\1{3,}", lw) or any(k in lw for k in _KEYBOARD_MASH)
        if not (vowels == 0 or vowels / len(lw) < 0.15 or mash):
            return False
    return True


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


class Stopped(Exception):
    """The user pressed Stop."""


def _payload(messages, *, stream, fmt=None, temperature=0.4, num_predict=260):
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


class _Call:
    """One HTTP call to Ollama that can be cut from another thread. When the user presses Stop the socket is
    closed at once, even while Ollama is still reading the prompt, and Ollama stops generating."""

    def __init__(self, payload, stop):
        self.stop = stop or (lambda: False)
        self._done = threading.Event()
        self.conn = http.client.HTTPConnection(_OU.hostname or "127.0.0.1", _OU.port or 11434, timeout=300)
        try:
            self.conn.request("POST", "/api/chat", json.dumps(payload).encode("utf-8"),
                              {"Content-Type": "application/json"})
        except OSError as exc:
            self.conn.close()
            raise OllamaUnavailable("Ollama is not running (start the Ollama app or run: ollama serve)") from exc
        threading.Thread(target=self._watch, daemon=True).start()
        try:
            self.resp = self.conn.getresponse()
        except Exception as exc:
            self.close()
            if self.stop():
                raise Stopped() from exc
            raise OllamaUnavailable("Ollama did not answer") from exc
        if self.resp.status == 404:
            self.close()
            raise OllamaUnavailable(f"Model '{OLLAMA_MODEL}' is not installed. Run: ollama pull {OLLAMA_MODEL}")
        if self.resp.status >= 400:
            detail = self.resp.read()[:300]
            self.close()
            raise RuntimeError(f"Ollama HTTP {self.resp.status}: {detail!r}")

    def _watch(self):
        while not self._done.wait(0.2):
            if self.stop():
                self.abort()
                return

    def abort(self):
        try:
            self.conn.sock.shutdown(socket.SHUT_RDWR)
        except Exception:
            pass
        try:
            self.conn.close()
        except Exception:
            pass

    def close(self):
        self._done.set()
        try:
            self.conn.close()
        except Exception:
            pass


def _read_json(call):
    try:
        data = json.loads(call.resp.read() or b"{}")
    except Exception as exc:
        if call.stop():
            raise Stopped() from exc
        raise
    finally:
        call.close()
    if call.stop():
        raise Stopped()
    if data.get("error"):
        raise RuntimeError("Ollama error: " + str(data["error"])[:300])
    return data


def _json_call(messages, schema, num_predict=200, stop=None):
    data = _read_json(_Call(_payload(messages, stream=False, fmt=schema, temperature=0.1, num_predict=num_predict), stop))
    return json.loads(data.get("message", {}).get("content") or "{}")


def _text_call(messages, num_predict=300, stop=None):
    data = _read_json(_Call(_payload(messages, stream=False, temperature=0.2, num_predict=num_predict), stop))
    return data.get("message", {}).get("content") or ""


def _stream_tokens(messages, num_predict=260, stop=None):
    call = _Call(_payload(messages, stream=True, num_predict=num_predict), stop)
    f = _TokenFilter()
    try:
        while True:
            try:
                line = call.resp.readline()
            except Exception as exc:
                if call.stop():
                    raise Stopped() from exc
                raise
            if not line:
                break
            line = line.strip()
            if not line:
                continue
            chunk = json.loads(line)
            if chunk.get("error"):
                raise RuntimeError("Ollama error: " + str(chunk["error"])[:300])
            piece = f.feed(chunk.get("message", {}).get("content", ""))
            if piece:
                yield piece
            if chunk.get("done"):
                break
            if call.stop():
                raise Stopped()
        if call.stop():                       # socket was cut by Stop: it can look like a normal end of stream
            raise Stopped()
    finally:
        call.close()          # also runs if the consumer stops early: closing the socket cancels Ollama's work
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


_EID = re.compile(r"\beid\b|عید|ramzan|ramadan|iftar|رمضان", re.I)
_WEDDING = re.compile(r"wedding|shadi|shaadi|walima|baraat|barat|mehndi|mehendi|nikah|nikkah|dulhan|bridal|شادی|ولیمہ|مہندی|نکاح|برات", re.I)
_CASUAL = re.compile(r"\b(office|university|uni|college|casual|daily|everyday|work)\b|روزمرہ|آفس|یونیورسٹی", re.I)
_FORMAL = re.compile(r"presentation|present(ing)? (my|our|a)|\bmeeting\b|interview|seminar|conference|viva|defen[cs]e|\bformal\b|"
                     r"professional|corporate|business|\boffice\b|\bwork\b|workplace|client|پریزنٹیشن|میٹنگ|انٹرویو|آفس", re.I)
_FESTIVE = re.compile(r"lehen?ga|lehnga|lengha|gharara|sharara|farshi|bridal|\bgown|gota|sequin|bead|heavy embroider|"
                      r"party[- ]?wear|festive|jhumk|net dupatta|لہنگ|غرارہ|شرارہ|دلہن", re.I)
_LEHENGA = re.compile(r"lehen?ga|lehnga|lengha|bridal|لہنگ|دلہن", re.I)


def pk_season(month=None):
    m = month or datetime.now().month
    if m in (12, 1, 2):
        return "winter (cold)"
    if m in (3, 4):
        return "spring (mild)"
    if m in (5, 6, 7, 8, 9):
        return "summer (hot)"
    return "autumn (cool)"


def formal_guide(n=None):
    season = pk_season()
    cold = season.startswith("winter") or season.startswith("autumn")
    seasonal = ("WINTER: a long coat or overcoat over a sweater, sweatshirt or turtleneck with trousers, or a warm "
                "wool/khaddar shalwar kameez with a shawl. No sleeveless or summer-only items.") if cold else \
               ("SUMMER: light breathable lawn, cotton or linen only. No coats, sweaters or heavy fabric.")
    lead = (f"Give exactly {n} options, " if n else "Keep any suggestion ")
    return ("FORMAL OCCASION (professional setting). Current season in Pakistan: " + season + ". " + lead +
            "plain, modest and professional. Choose from: (1) shalwar kameez or kameez with trousers (shirt-trouser) in "
            "a plain or lightly printed fabric, suitable for both summer and winter; (2) western: plain shirt or blouse "
            "with trousers, or a plain or lightly embroidered co-ord set / co-ord dress, short or long but modest; "
            "(3) for a very formal event: tailored suiting, a blazer or waistcoat with trousers. " + seasonal +
            " Accessories: simple only (watch, small studs, loafers, flats or low heels). NEVER lehenga, gharara, "
            "sharara, farshi, gown, bridal or party wear, heavy embroidery, sequins, beadwork, gota or glittery "
            "dupatta.")


def _occasion(text, history):
    """'eid' | 'wedding' | 'formal' | 'casual' | None, from the latest message first, then the recent conversation."""
    for chunk in [text] + [h["content"] for h in reversed(history) if h["role"] == "user"][:4]:
        if _EID.search(chunk or ""):
            return "eid"
        if _WEDDING.search(chunk or ""):
            return "wedding"
        if _FORMAL.search(chunk or ""):
            return "formal"
        if _CASUAL.search(chunk or ""):
            return "casual"
    return None


_BUDGET_WORDS = re.compile(r"budget|bajet|بجٹ|\brs\b\.?|pkr|rupee|rupay|paisay|روپے", re.I)
_NUM = re.compile(r"([0-9][0-9,]*(?:\.[0-9]+)?)\s*(k|hazar|hazaar|thousand|lakh|lac|ہزار|لاکھ)?(?![0-9a-z])", re.I)


def parse_budget(text, history=None, last_bot_asked=False):
    """Budget in rupees from 'my budget is 30000', 'budget 30k', 'Rs 2 lakh'. A bare number counts when the bot just asked."""
    t = (text or "").translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789"))
    if not _BUDGET_WORDS.search(t):
        # no budget words: only a message that is just a number answers "what is your budget?"
        if not (last_bot_asked and re.fullmatch(r"\s*[0-9][0-9,\.]*\s*(k|hazar|hazaar|lakh|lac|ہزار|لاکھ)?\s*", t, re.I)):
            return None
    best = None
    for m in _NUM.finditer(t):
        unit = (m.group(2) or "").lower()
        mult = 1000 if unit in ("k", "hazar", "hazaar", "thousand", "ہزار") else 100000 if unit in ("lakh", "lac", "لاکھ") else 1
        try:
            v = int(float(m.group(1).replace(",", "")) * mult)
        except ValueError:
            continue
        if 1000 <= v <= 10_000_000 and (best is None or v > best):
            best = v
    return best


BUDGET_SPLITS = {
    "eid": [("Outfit (fabric or ready-made)", 40), ("Stitching", 15), ("Dupatta, lace and trims", 10), ("Footwear", 10),
            ("Jewellery, bangles and bag", 12), ("Makeup, hair and mehndi", 8), ("Spare for alterations", 5)],
    "wedding": [("Outfit", 45), ("Stitching and fitting", 12), ("Dupatta", 8), ("Footwear", 8), ("Jewellery", 12),
                ("Makeup and hair", 10), ("Spare for alterations", 5)],
    "general": [("Outfit (fabric or ready-made)", 55), ("Stitching", 20), ("Dupatta and accessories", 10),
                ("Footwear", 10), ("Spare for alterations", 5)],
}


def budget_breakdown(total, occasion):
    """[(item, rupees)] that adds up exactly to the budget; computed here because small models cannot do sums."""
    rows = BUDGET_SPLITS.get(occasion) or BUDGET_SPLITS["general"]
    amounts = [int(round(total * pct / 100 / 100.0)) * 100 for _, pct in rows]
    amounts[0] += total - sum(amounts)
    return [(name, amt) for (name, _), amt in zip(rows, amounts)]


def _last_bot(history):
    return next((h["content"] for h in reversed(history) if h["role"] == "assistant"), "")


def _budget_context(history):
    """True when the budget was just being discussed: the bot asked about it, or the user's last message was about it."""
    last_user = next((h["content"] for h in reversed(history) if h["role"] == "user"), "")
    return bool(re.search(r"budget|بجٹ|bajet", _last_bot(history) + " " + last_user, re.I))


_SAME_AS_BEFORE = re.compile(r"\bsame\b|wohi|wahi|وہی", re.I)


def _route_module(text, has_image, history=None):
    """Which hand-off card (if any) belongs under this reply. Returns (intent, module)."""
    text = text or ""
    history = history or []
    asked_budget = _budget_context(history)
    if _RECO_WORDS.search(text) and not _SAME_AS_BEFORE.search(text):
        return "outfit_search", INTENTS["outfit_search"]["module"]
    if parse_budget(text, history, asked_budget):
        return "budget", INTENTS["budget"]["module"]
    sc = score_intent(text, extract_entities(text), {})
    if sc.key == "brand" and not extract_entities(text)["brand"]:
        return "brand", None                          # no brand named yet: the bot asks which one first
    if sc.key in ("hijab", "vendor", "budget", "skin_tone", "body", "mood", "style_dna", "brand") \
            and sc.confidence >= 0.7:
        return sc.key, INTENTS[sc.key]["module"]
    if has_image:
        return "image_query", None
    return (sc.key if sc.key and sc.key not in ("sketch", "outfit_search") else "general"), None


def _module_directive(intent, text, history, has_photo):
    """Tells the model what the app itself does for this request, so it answers like part of the app."""
    occ = _occasion(text, history)
    if intent == "budget":
        total = parse_budget(text, history, _budget_context(history))
        if not total:
            return DIRECTIVES["ask_budget"]
        lines = "; ".join(f"{name}: Rs {amt:,}" for name, amt in budget_breakdown(total, occ))
        for_occ = {"eid": " for Eid", "wedding": " for a wedding", "casual": " for everyday wear"}.get(occ, "")
        return (f"The user shared a budget of Rs {total:,}{for_occ}. Do NOT recommend outfit styles. Show how to "
                f"divide the budget, one line per item, using EXACTLY these amounts: {lines}. Then add ONE short "
                f"money-saving tip. Do not change any number.")
    if intent == "skin_tone":
        return DIRECTIVES["skin_photo"] if has_photo else DIRECTIVES["skin_ask"]
    if intent == "brand":
        brand = extract_entities(text)["brand"]
        return DIRECTIVES["brand_open"].format(brand=brand.title()) if brand else DIRECTIVES["brand_ask"]
    if intent == "vendor":
        return DIRECTIVES["tailor"]
    if intent == "mood":
        return DIRECTIVES["mood"]
    if intent == "style_dna":
        return DIRECTIVES["style_dna"]
    return None


def _fix_content(reply, text, history, stop):
    """Eid / everyday / formal replies must not suggest festive or bridal wear unless the user asked for it."""
    occ = _occasion(text, history)
    if occ not in ("eid", "casual", "formal"):
        return reply
    bad = _FESTIVE if occ == "formal" else _LEHENGA
    if not bad.search(reply) or bad.search(text):
        return reply
    allowed = ("plain or lightly printed shalwar kameez or kameez with trousers, a blazer or waistcoat with trousers, "
               "a plain co-ord set or co-ord dress, a long coat over a sweater (winter) or light cotton/linen (summer)"
               if occ == "formal" else
               "shalwar kameez, kurta with trousers, sharara or gharara, anarkali, maxi or frock")
    try:
        fixed = clean_text(_text_call(
            [{"role": "system", "content": "You are a careful editor. The text below suggests festive, bridal or "
                                           "party wear (lehenga, gharara, sharara, gown, heavy embroidery, sequins, "
                                           "net or glittery dupatta) for an occasion where that is wrong. Replace every "
                                           "such suggestion with a suitable outfit: " + allowed + ". Keep the same "
                                           "language and script, the same layout and the same number of items. "
                                           "Output only the corrected text."},
             {"role": "user", "content": reply}], num_predict=900, stop=stop)).strip()
        return fixed if fixed and not bad.search(fixed) else reply
    except Stopped:
        raise
    except Exception as exc:
        print("[glambot] content fix skipped:", exc)
        return reply


def _decide_sketch(text, history, last_bot_had_sketch, stop=None):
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
        num_predict=20, stop=stop)
    return ans.get("action") == "sketch"


STOP_NOTE = {"en": "⏹ Terminated by user.", "roman": "⏹ User ne rok diya.", "ur": "⏹ صارف نے روک دیا۔"}
SKETCH_VERIFY = os.getenv("SKETCH_VERIFY", "1") != "0"      # re-draw once if the image shows a person


def _has_person(url, stop=None):
    """Asks Gemma (vision) whether the sketch shows a human; the user wants the garment only."""
    b64 = sketch_service.read_b64(url)
    if not b64:
        return False
    out = _json_call(
        [{"role": "user", "content": "Does this image show a human being: a person, a face, a head, hands, a "
                                     "model or a mannequin head? A drawing of only a garment with no body is false. "
                                     "Answer with JSON.", "images": [b64]}],
        {"type": "object", "properties": {"has_person": {"type": "boolean"}}, "required": ["has_person"]},
        num_predict=20, stop=stop)
    return bool(out.get("has_person"))


def _make_sketch(prompt, stop):
    url = sketch_service.generate_sketch(prompt)
    if not url or not SKETCH_VERIFY or stop():
        return url
    try:
        if _has_person(url, stop) and not stop():
            print("[glambot] sketch showed a person; drawing again, garment only")
            retry = sketch_service.generate_sketch(prompt, strict=True)
            if retry:
                sketch_service.remove(url)
                return retry
    except Stopped:
        return url
    except Exception as exc:
        print("[glambot] sketch check skipped:", exc)
    return url


# ---- language purity: Gemma 4B sometimes mixes Urdu script and Roman letters in one reply
def _script_ok(reply, lang):
    letters = [c for c in reply if c.isalpha()]
    if len(letters) < 12:
        return True
    urdu = sum(1 for c in letters if "\u0600" <= c <= "\u06FF")
    frac = urdu / len(letters)
    return frac >= 0.85 if lang == "ur" else frac <= 0.02


REWRITE_RULE = {
    "ur": "Rewrite the text below entirely in Urdu, using ONLY Urdu script. Write fashion words in Urdu script too "
          "(لہنگا، شلوار، قمیض، دوپٹہ، کڑھائی). Do not leave any English or Roman letters.",
    "roman": "Rewrite the text below entirely in Roman Urdu (Urdu written with English letters). "
             "Do not use any Urdu script.",
    "en": "Rewrite the text below entirely in English. Do not use any Urdu script.",
}


def _fix_language(reply, lang, stop):
    """Returns the reply in one clean language/script (rewrites it once if it was mixed)."""
    if not reply.strip() or _script_ok(reply, lang):
        return reply
    try:
        fixed = clean_text(_text_call(
            [{"role": "system", "content": "You are a careful editor. " + REWRITE_RULE[lang] +
              " Keep the meaning, the numbered-list layout and every detail. Output only the rewritten text."},
             {"role": "user", "content": reply}], num_predict=900, stop=stop)).strip()
        return fixed if fixed and _script_ok(fixed, lang) else (fixed or reply)
    except Stopped:
        raise
    except Exception as exc:
        print("[glambot] language fix skipped:", exc)
        return reply


def _plan(text, history, has_photo, has_ref, last_bot_had_sketch):
    """Decides what to do. Returns (action, modules, directive).
    action: 'sketch' | 'chat'.  modules: hand-off cards.  directive: extra instruction for a chat reply."""
    tryon = bool(_TRYON.search(text))
    recent_user = " ".join([h["content"] for h in history if h["role"] == "user"][-4:] + [text])
    have_subject = has_photo or has_ref or last_bot_had_sketch or _specifics(text)

    explicit = wants_sketch(text)
    if explicit:
        if not (has_photo or has_ref or _specifics(recent_user)):
            return "chat", [], DIRECTIVES["ask_design"]            # "design a dress" with no details
        return "sketch", ["dress_sketch"] + (["virtual_tryon"] if tryon else []), None

    if tryon:
        if not have_subject:
            return "chat", [], DIRECTIVES["ask_tryon"]               # "I want to try something on"
        ents = extract_entities(text)
        changing = (ents["color"] or ents["fabric"] or _DESIGN_CHANGE.search(text))
        if (has_photo or has_ref) and changing and not last_bot_had_sketch:
            # "try this in black with full bazu": draw the changed dress first, then offer Try-On
            return "sketch", ["dress_sketch", "virtual_tryon"], None
        return "chat", ["virtual_tryon"], DIRECTIVES["tryon_card"]
    return "maybe", [], None


def respond_stream(text, history, image_b64=None, ui_lang="en", last_bot_had_sketch=False, ref_image_b64=None,
                   should_stop=None):
    """
    Generator of events:
      {"type": "lang", "language": "en|ur|roman"}  which language the reply will use
      {"type": "status", "stage": "sketch"}        a sketch is being drawn
      {"type": "token", "text": "..."}             streamed reply text
      {"type": "replace", "text": "..."}           the finished reply was rewritten into one clean script
      {"type": "image", "url": "/media/..."}       finished sketch
      {"type": "final", reply, intent, module, image_url, language, sketch_prompt}
    should_stop(): returns True when the user pressed Stop (everything is cut immediately).
    """
    text = (text or "").strip()
    stop = should_stop or (lambda: False)
    history = [h for h in history if h.get("content")][-12:]
    lang = detect_reply_language(text, history, ui_lang)
    yield {"type": "lang", "language": lang}
    partial = ""
    try:
        for ev in _respond(text, history, image_b64, last_bot_had_sketch, ref_image_b64, stop, lang):
            if ev["type"] == "token":
                partial += ev["text"]
            elif ev["type"] == "replace":
                partial = ev["text"]
            yield ev
    except Stopped:
        note = STOP_NOTE[lang]
        yield {"type": "token", "text": "\n\n" + note}
        yield {"type": "final", "reply": (clean_text(partial).strip() + "\n\n" + note).strip(), "intent": "stopped",
               "module": None, "image_url": None, "language": lang}


_GREETING_ONLY = re.compile(
    r"^\s*(hi+|hii+|hello+|hellooo*|hey+|heya|yo|hola|salam|salaam|slm|aoa|a\.?o\.?a|assalam\w*(\s+o)?(\s+alaikum|\s+alaykum)?|"
    r"assalamualaikum|good\s+(morning|afternoon|evening)|hi\s+there|hello\s+there|hey\s+there|"
    r"glam\s*bot|السلام\s*علیکم|سلام|ہیلو|ہائے)(\s+(glam\s*bot|bot|there))?\s*[!.,?؟]*\s*$", re.I)
_SALAM = re.compile(r"salam|salaam|slm|aoa|assalam|السلام|سلام", re.I)


def _respond(text, history, image_b64, last_bot_had_sketch, ref_image_b64, stop, lang):
    lang_rule = LANG_RULE[lang]
    system = {"role": "system", "content": SYSTEM_PROMPT}

    if text and not image_b64 and looks_like_gibberish(text):
        msg = UNCLEAR_MSG[lang]
        yield {"type": "token", "text": msg}
        yield {"type": "final", "reply": msg, "intent": "unclear", "module": None, "image_url": None, "language": lang}
        return

    if text and not image_b64 and _GREETING_ONLY.match(text):
        glang = "roman" if (lang == "en" and _SALAM.search(text)) else lang
        msg = REPLIES["greeting"][glang]
        yield {"type": "token", "text": msg}
        yield {"type": "final", "reply": msg, "intent": "greeting", "module": None, "image_url": None, "language": glang}
        return

    action, modules, directive = _plan(text, history, bool(image_b64), bool(ref_image_b64), last_bot_had_sketch)
    try:
        if action == "maybe":
            action = "sketch" if _decide_sketch(text, history, last_bot_had_sketch, stop) else "chat"
            if action == "sketch":
                modules = ["dress_sketch"]
    except OllamaUnavailable as exc:
        print("[glambot]", exc)
        yield {"type": "token", "text": OFFLINE_MSG[lang]}
        yield {"type": "final", "reply": OFFLINE_MSG[lang], "intent": "error", "module": None,
               "image_url": None, "language": lang}
        return
    except Stopped:
        raise
    except Exception as exc:
        print("[glambot] sketch decision failed:", exc)
        action = "chat"

    if action == "sketch":
        yield from _sketch_flow(text, history, image_b64 or ref_image_b64, lang, lang_rule, system, modules, stop)
        return

    if modules:
        intent, module = "try_on", ",".join(modules)
    else:
        intent, module = _route_module(text, bool(image_b64), history)
    if directive is None:
        directive = _module_directive(intent, text, history, bool(image_b64))
    n_opts, too_many = DEFAULT_OPTIONS, False
    wants_options = False
    if directive is None and _RECO_WORDS.search(text) and not _SAME_AS_BEFORE.search(text):
        wants_options = True
        n_opts, too_many = requested_count(text)
        directive = DIRECTIVES["options"].format(n=n_opts)
        if too_many:
            directive += (f" The user asked for more than {MAX_OPTIONS}: give exactly {MAX_OPTIONS} and add one short "
                          f"sentence saying you can share at most {MAX_OPTIONS} at a time.")
        if _occasion(text, history) == "eid":
            directive += (" These are for Eid: use shalwar kameez, kurta sets, sharara or gharara, anarkali, maxi or "
                          "frock. Do NOT suggest lehenga or bridal wear.")
    if _occasion(text, history) == "formal" and not image_b64:
        directive = ((directive + " ") if directive else "") + formal_guide(n_opts if wants_options else None)
    base = ("Keep it short. Do not ask about details the user already gave. "
            "Do not invent colours, fabrics or embroidery the user did not mention. ")
    note = base + (directive + " " if directive else "")
    user_msg = {"role": "user",
                "content": (text or "Please look at this photo and give me styling advice.")
                + f"\n\n[{note}{lang_rule}]"}
    if image_b64:
        user_msg["images"] = [image_b64]

    reply = ""
    try:
        budget = 260 if n_opts <= 3 else min(900, 85 * n_opts)       # long lists need more room
        for piece in _stream_tokens([system] + history + [user_msg], num_predict=budget, stop=stop):
            reply += piece
            yield {"type": "token", "text": piece}
        fixed = _fix_language(clean_text(reply), lang, stop)
        fixed = _fix_content(fixed, text, history, stop)
        if fixed.strip() and fixed.strip() != clean_text(reply).strip():
            reply = fixed
            yield {"type": "replace", "text": fixed}
    except OllamaUnavailable as exc:
        print("[glambot]", exc)
        reply = OFFLINE_MSG[lang]
        yield {"type": "token", "text": reply}
        intent, module = "error", None
    except Stopped:
        raise
    except Exception as exc:
        print("[glambot] Ollama stream error:", exc)
        if not reply.strip():
            reply = OFFLINE_MSG[lang]
            yield {"type": "token", "text": reply}
            intent, module = "error", None
    yield {"type": "final", "reply": clean_text(reply).strip(), "intent": intent, "module": module,
           "image_url": None, "language": lang}


_PERSON_WORDS = re.compile(r"\b(woman|women|girl|lady|ladies|model|models|mannequin|person|people|female|wearing|"
                           r"worn by|portrait|face|body)\b,?\s*", re.I)


def _sketch_flow(text, history, ref_b64, lang, lang_rule, system, modules=None, stop=None):
    modules = modules or ["dress_sketch"]
    stop = stop or (lambda: False)
    yield {"type": "status", "stage": "sketch"}

    # 1. English image prompt from the whole conversation (+ the reference photo, if any).
    prompt, summary = None, None
    try:
        req = {"role": "user", "content": text or "Design an outfit inspired by this photo."}
        if ref_b64:
            req["images"] = [ref_b64]
        out = _json_call([{"role": "system", "content": SKETCH_PROMPT_SYSTEM}] + history[-8:] + [req],
                         {"type": "object",
                          "properties": {"prompt": {"type": "string"}, "summary": {"type": "string"}},
                          "required": ["prompt", "summary"]},
                         num_predict=200, stop=stop)
        prompt, summary = (out.get("prompt") or "").strip(), (out.get("summary") or "").strip()
    except Stopped:
        raise
    except Exception as exc:
        print("[glambot] sketch prompt error:", exc)
    if not prompt:
        e = extract_entities(" ".join([h["content"] for h in history if h["role"] == "user"][-3:] + [text]))
        prompt = " ".join(x for x in (e["color"], e["fabric"], e["garment"] or "Pakistani formal dress") if x)
        prompt += ", elegant embroidery, full length"
        summary = prompt
    prompt = _PERSON_WORDS.sub("", prompt).strip(" ,")      # garment only: no model, no face

    # 2. Generate the image in the background while the reply streams.
    result_q: "queue.Queue" = queue.Queue()
    threading.Thread(target=lambda: result_q.put(_make_sketch(prompt, stop)), daemon=True).start()

    # 3. Short description in the user's language.
    reply = ""
    task = SKETCH_REPLY_TASK.format(summary=summary, lang_rule=lang_rule)
    if "virtual_tryon" in modules:
        task = task[:-1] + " Also mention that a Virtual Try-On button is below.]"
    try:
        for piece in _stream_tokens([system] + history[-6:]
                                    + [{"role": "user", "content": (text or "Design an outfit") + "\n\n" + task}],
                                    num_predict=140, stop=stop):
            reply += piece
            yield {"type": "token", "text": piece}
        fixed = _fix_language(clean_text(reply), lang, stop)
        if fixed.strip() and fixed.strip() != clean_text(reply).strip():
            reply = fixed
            yield {"type": "replace", "text": fixed}
    except Stopped:
        raise
    except Exception as exc:
        print("[glambot] sketch reply error:", exc)

    image_url = None
    while True:                           # wait for the image (usually 5-40 s), but react to Stop quickly
        if stop():
            raise Stopped()
        try:
            image_url = result_q.get(timeout=0.3)
            break
        except queue.Empty:
            continue
    if image_url:
        yield {"type": "image", "url": image_url}
    else:
        reply += SKETCH_FAIL_MSG[lang]
        yield {"type": "token", "text": SKETCH_FAIL_MSG[lang]}

    yield {"type": "final", "reply": clean_text(reply).strip(), "intent": "sketch", "module": ",".join(modules),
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
