"""
Module 4 — Glam Bot: shared logic used by BOTH routing variants.

Keeping language detection, entity extraction, confidence scoring, bilingual
reply templates, consent text and quick-action chips in one place means the
rule-based and LLM variants behave identically wherever behaviour is specified
by the SRS (FE-4.1 – FE-4.8, FR13.1 – FR13.9), and the browser demo mirrors it.
"""

import re
from dataclasses import dataclass, field
from typing import Optional

# ----------------------------------------------------------------- constants
MAX_MESSAGE_CHARS = 500            # FR13.1
CONFIDENCE_THRESHOLD = 0.70        # FR13.3 — below this: ask ONE clarifying question
MAX_QUICK_ACTIONS = 4              # FR13.6
MAX_VOICE_SECONDS = 30             # HI-2.1
MAX_IMAGE_BYTES = 10 * 1024 * 1024 # FR4.1 (same photo rules as try-on)
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png"}

URDU_SCRIPT_RE = re.compile(r"[\u0600-\u06FF\u0750-\u077F]")
ROMAN_URDU_HINTS = {
    "mujhe", "chahiye", "chahie", "dikhao", "dikha", "kya", "hai", "hain", "mein", "main", "aap",
    "kaise", "banao", "sasta", "shadi", "rang", "kapray", "kapre", "darzi", "paisay", "rupay",
    "wala", "wali", "pehen", "pehn", "karo", "kijiye", "mera", "meri", "isi", "wohi", "wahi",
    "bajet", "naksha", "khaka", "kahan", "ke", "ka", "ki", "liye", "pe", "par", "ko",
}

# ------------------------------------------------------------- vocabularies
# Canonical garment/colour/fabric names, with Roman-Urdu and Urdu-script variants.
GARMENTS = {
    "lehenga": ["lehenga", "lehnga", "lengha", "لہنگا", "لہنگے"],
    "gharara": ["gharara", "ghrara", "غرارہ"],
    "sharara": ["sharara", "شرارہ"],
    "shalwar kameez": ["shalwar kameez", "shalwar", "salwar", "kameez", "قمیض", "شلوار"],
    "saree": ["saree", "sari", "ساڑھی"],
    "gown": ["gown", "گاؤن"],
    "kurta": ["kurta", "kurti", "کرتا", "کرتی"],
    "dupatta": ["dupatta", "duppata", "dopatta", "dupata", "دوپٹہ", "دوپٹے"],
    "bridal wear": ["bridal wear", "bridal", "dulhan", "دلہن"],
    "frock": ["frock", "فراک"],
    "maxi": ["maxi", "میکسی"],
    "abaya": ["abaya", "عبایا"],
    "peplum": ["peplum"],
    "palazzo": ["palazzo", "palazo", "plazo", "plaza pants", "پلازو"],
}
COLORS = {
    "red": ["red", "laal", "lal", "سرخ", "لال"], "blue": ["blue", "neela", "نیلا", "نیلی"],
    "green": ["green", "hara", "سبز", "ہرا"], "black": ["black", "kala", "کالا", "کالی"],
    "white": ["white", "safed", "سفید"], "pink": ["pink", "gulabi", "گلابی"],
    "gold": ["gold", "golden", "sunehri", "سنہری"], "maroon": ["maroon", "میرون"],
    "yellow": ["yellow", "peela", "پیلا", "پیلی"], "purple": ["purple", "jamni", "جامنی"],
    "orange": ["orange", "نارنجی"], "silver": ["silver", "chandi", "چاندی"],
    "navy": ["navy"], "peach": ["peach"], "turquoise": ["turquoise", "firozi", "فیروزی"],
}
FABRICS = {
    "lawn": ["lawn", "لان"], "chiffon": ["chiffon", "شیفون"], "silk": ["silk", "resham", "ریشم"],
    "organza": ["organza", "آرگنزا"], "cotton": ["cotton", "کاٹن"], "velvet": ["velvet", "مخمل"],
    "net": ["net"], "georgette": ["georgette", "جارجٹ"], "linen": ["linen", "لنن"],
    "chikankari": ["chikankari", "چکن کاری"],
}
BRANDS = ["khaadi", "sana safinaz", "zara shahjahan", "bonanza", "sapphire", "edenrobe",
          "gul ahmed", "maria b", "nishat", "alkaram"]
FABRIC_PROMPT = {
    "en": "Which fabric would you like — chiffon, silk, organza, or lawn?",
    "roman": "Kaun sa fabric chahiye — chiffon, silk, organza ya lawn?",
    "ur": "آپ کو کون سا کپڑا چاہیے — شیفون، ریشم، آرگنزا یا لان؟",
}

# ------------------------------------------------------------------ intents
# (keyword, weight). Weight = how strongly the keyword alone indicates the intent.
# Latin keywords are matched on word boundaries, Urdu-script keywords as substrings.
INTENTS = {
    "try_on": {"module": "virtual_tryon", "label": "Module 3 (Virtual Try-On)", "kws": [
        ("try on", .8), ("try-on", .8), ("virtual try", .85), ("look on me", .8), ("show me in", .6),
        ("wear", .4), ("pehen kar", .8), ("try karo", .8), ("mujh par", .6), ("ٹرائی آن", .85), ("پہن کر", .8), ("مجھ پر", .6)]},
    "sketch": {"module": "dress_sketch", "label": "Module 6 (Dress Sketch Generator)", "kws": [
        ("sketch", .9), ("design", .6), ("dream outfit", .85), ("custom dress", .85), ("draw", .7),
        ("blueprint", .8), ("embroidery", .4), ("design banao", .85), ("naksha", .8), ("khaka", .8),
        ("ڈیزائن", .7), ("خاکہ", .85), ("اسکیچ", .9)]},
    "hijab": {"module": "hijab_styling", "label": "Module 7 (Hijab & Modest Styling)", "kws": [
        ("hijab", .9), ("modest", .8), ("draping", .8), ("drape", .7), ("scarf", .6), ("abaya", .5),
        ("حجاب", .9), ("اسکارف", .6), ("عبایا", .5), ("ڈریپ", .7)]},
    "vendor": {"module": "tailor_discovery", "label": "Module 8 (Tailor Discovery)", "kws": [
        ("tailor", .85), ("vendor", .8), ("boutique", .8), ("shop near", .75), ("near me", .6),
        ("stitch", .4), ("darzi", .9), ("درزی", .9), ("ٹیلر", .85), ("بوتیک", .8), ("قریب", .5)]},
    "budget": {"module": "budget_optimizer", "label": "Module 5 (Budget Optimizer)", "kws": [
        ("budget", .9), ("spend", .6), ("price range", .7), ("afford", .7), ("rupees", .6), ("pkr", .7),
        ("bajet", .9), ("paisay", .6), ("rupay", .6), ("sasta", .6), ("بجٹ", .9), ("روپے", .6), ("سستا", .6), ("قیمت", .5)]},
    "skin_tone": {"module": "skin_tone", "label": "Module 5 (Skin Tone & Colour Palette)", "kws": [
        ("skin tone", .92), ("undertone", .8), ("colors suit", .85), ("colours suit", .85), ("which color", .6),
        ("skin ka rang", .85), ("rang suit", .75), ("جلد کا رنگ", .9), ("اسکن ٹون", .92)]},
    "body": {"module": "body_measurement", "label": "Module 2 (Body Measurements)", "kws": [
        ("measurement", .85), ("body shape", .88), ("my size", .6), ("measure me", .88), ("naap", .85),
        ("ناپ", .85), ("باڈی شیپ", .88)]},
    "mood": {"module": "mood_outfit", "label": "Module 5 (Mood-to-Outfit)", "kws": [
        ("mood", .85), ("feeling", .5), ("i feel", .5), ("mood ke mutabiq", .9), ("موڈ", .85)]},
    "style_dna": {"module": "style_dna", "label": "Module 5 (Style DNA)", "kws": [
        ("style quiz", .92), ("style dna", .95), ("my style", .55), ("style persona", .9), ("اسٹائل کوئز", .92)]},
    "brand": {"module": "brand_storefront", "label": "Module 9 (Designer Storefront)",
              "kws": [(b, .85) for b in BRANDS] + [("brand", .7), ("storefront", .9), ("designer collection", .85),
                                                     ("verified designer", .9), ("برانڈ", .8)]},
    "outfit_search": {"module": "recommendation", "label": "Module 5 (Recommendation Engine)", "kws": [
        ("show me", .5), ("looking for", .55), ("suggest", .6), ("recommend", .6), ("outfit", .6), ("dress for", .6),
        ("wedding", .5), ("eid", .5), ("party", .5), ("mehndi", .5), ("dikhao", .6), ("chahiye", .55), ("shadi", .5),
        ("چاہیے", .55), ("دکھائیں", .6), ("دکھاؤ", .6), ("شادی", .5), ("عید", .5), ("آؤٹ فٹ", .7)]},
    "greeting": {"module": None, "label": "—", "kws": [
        ("hi", .95), ("hello", .95), ("hey", .95), ("salam", .95), ("assalam", .95), ("assalam o alaikum", .98),
        ("السلام علیکم", .98), ("سلام", .9), ("ہیلو", .95)]},
}
FOLLOWUP_RE = re.compile(r"\b(same|that one|it too|also|isi|wohi|wahi|us mein|us me)\b|وہی|اسی", re.I)


def detect_language(text: str) -> str:
    """'en' | 'roman_ur' | 'ur' | 'mixed' — drives the reply language (FE-4.6)."""
    script = len(URDU_SCRIPT_RE.findall(text))
    latin_words = re.findall(r"[A-Za-z']+", text)
    if script and latin_words:
        return "mixed"
    if script:
        return "ur"
    if sum(1 for w in latin_words if w.lower() in ROMAN_URDU_HINTS) >= 1:
        return "roman_ur"
    return "en"


def reply_language(lang: str) -> str:
    """Reply in the language the user is using: Urdu script, Roman Urdu or English (FE-4.6)."""
    if lang in ("ur", "mixed"):
        return "ur"
    return "roman" if lang == "roman_ur" else "en"


def _match(kw: str, lower: str) -> bool:
    if URDU_SCRIPT_RE.search(kw):
        return kw in lower
    return re.search(r"(?<![a-z])" + re.escape(kw).replace(r"\ ", r"\s+") + r"s?(?![a-z])", lower) is not None


def _canon_find(table: dict, lower: str) -> Optional[str]:
    """Earliest-occurring variant wins ('orange lehenga with blue dupatta' -> orange)."""
    best, best_i = None, 10**9
    for canon, variants in table.items():
        for v in variants:
            if URDU_SCRIPT_RE.search(v):
                i = lower.find(v)
            else:
                m = re.search(r"(?<![a-z])" + re.escape(v).replace(r"\ ", r"\s+") + r"s?(?![a-z])", lower)
                i = m.start() if m else -1
            if i >= 0 and i < best_i:
                best, best_i = canon, i
    return best


def extract_entities(text: str) -> dict:
    lower = text.lower()
    digits = text.translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789"))
    budget = re.search(r"(\d{1,3}(?:,\d{3})+|\d{3,6})", digits)
    brand = next((b for b in BRANDS if _match(b, lower)), None)
    return {
        "garment": _canon_find(GARMENTS, lower), "color": _canon_find(COLORS, lower),
        "fabric": _canon_find(FABRICS, lower), "brand": brand,
        "budget": int(budget.group(1).replace(",", "")) if budget else None,
    }


@dataclass
class IntentScore:
    key: Optional[str]
    confidence: float
    runner_up: Optional[str] = None
    reason: str = ""


def score_intent(text: str, entities: dict, context: dict) -> IntentScore:
    """FE-4.3 — keyword evidence combined with a noisy-OR, plus entity and memory signals."""
    lower = text.lower()
    scores = {}
    for key, spec in INTENTS.items():
        miss = 1.0
        for kw, w in spec["kws"]:
            if _match(kw, lower):
                miss *= (1 - w)
        if miss < 1.0:
            scores[key] = 1 - miss
    # a greeting word inside a real request ("hi, find me a tailor") should not win
    if "greeting" in scores and len(scores) > 1:
        del scores["greeting"]
    has_entity = any(entities[k] for k in ("garment", "color", "fabric"))
    if "outfit_search" in scores and has_entity:      # "show me a red lehenga" is clearly a catalogue request
        scores["outfit_search"] = min(.99, scores["outfit_search"] + .25)
    for k in ("try_on", "sketch"):
        if k in scores and entities["garment"]:
            scores[k] = min(.99, scores[k] + .1)
    ranked = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
    if ranked:
        key, conf = ranked[0]
        runner = ranked[1] if len(ranked) > 1 else None
        if runner and runner[1] >= conf - .15:          # ambiguous between two intents
            conf -= .10
        return IntentScore(key, round(min(conf, .99), 2), runner[0] if runner else None, "keywords")
    last = context.get("last_intent")
    if last and FOLLOWUP_RE.search(lower):
        return IntentScore(last, .90, None, "session_context")
    if last and (entities["fabric"] or entities["color"]) and len(text.split()) <= 4:
        return IntentScore(last, .85, None, "session_context")
    if entities["garment"] or entities["color"] or entities["fabric"]:
        return IntentScore("outfit_search", .72, None, "entities")
    return IntentScore(None, 0.0, None, "no_match")


# ---------------------------------------------------------- reply templates
UR_NAMES = {
    "lehenga": "لہنگا", "gharara": "غرارہ", "sharara": "شرارہ", "shalwar kameez": "شلوار قمیض", "saree": "ساڑھی",
    "gown": "گاؤن", "kurta": "کرتا", "dupatta": "دوپٹہ", "bridal wear": "دلہن کا جوڑا", "frock": "فراک", "maxi": "میکسی", "palazzo": "پلازو",
    "abaya": "عبایا", "peplum": "پیپلم", "red": "سرخ", "blue": "نیلا", "green": "سبز", "black": "کالا", "white": "سفید",
    "pink": "گلابی", "gold": "سنہری", "maroon": "میرون", "yellow": "پیلا", "purple": "جامنی", "orange": "نارنجی",
    "silver": "چاندی", "navy": "نیوی", "peach": "پیچ", "turquoise": "فیروزی", "lawn": "لان", "chiffon": "شیفون",
    "silk": "ریشم", "organza": "آرگنزا", "cotton": "کاٹن", "velvet": "مخمل", "net": "نیٹ", "georgette": "جارجٹ",
    "linen": "لنن", "chikankari": "چکن کاری",
}


def _fmt(garment, color, fabric, lang):
    if lang == "ur":
        garment, color, fabric = (UR_NAMES.get(x, x) if x else x for x in (garment, color, fabric))
    g = f" {garment}" if garment else ""
    if lang == "en":
        return (f" for a{g}" if garment else "") + (f" in {color}" if color else "") + (f" ({fabric})" if fabric else "")
    return (f"{g}" if garment else "") + (f" {color}" if color else "") + (f" {fabric}" if fabric else "")

REPLIES = {
    "greeting": {"en": "Hi, I'm Glam Bot! Ask me about outfits, sketches, tailors, hijab styling, or your budget.",
                 "roman": "Assalam o alaikum! Main Glam Bot hoon — outfits, sketch, darzi, hijab ya budget ke baare mein poochiye.",
                 "ur": "السلام علیکم! میں گلیم بوٹ ہوں — آؤٹ فٹ، اسکیچ، درزی، حجاب یا بجٹ کے بارے میں پوچھیں۔"},
    "clarify": {"en": "Just to be sure — would you like to try something on, get a sketch, find a tailor, or set a budget?",
                "roman": "Zara wazahat kar dein — try-on, sketch, darzi ya budget mein se kya chahiye?",
                "ur": "ذرا وضاحت کر دیں — ٹرائی آن، اسکیچ، درزی یا بجٹ میں سے کیا چاہیے؟"},
    "try_on": {"en": "Routing to virtual try-on{d}. Upload or take a full-body photo to continue.",
               "roman": "Virtual try-on kholta hoon{d}. Full-body photo upload ya capture kijiye.",
               "ur": "ورچوئل ٹرائی آن کھول رہی ہوں{d}۔ پوری باڈی کی تصویر لیں یا اپ لوڈ کریں۔"},
    "sketch": {"en": "Turning that into a tailor-ready sketch prompt{d}.",
               "roman": "Aap ki baat ko tailor-ready sketch prompt mein badal raha hoon{d}.",
               "ur": "آپ کی بات کو درزی کے لیے اسکیچ میں بدل رہی ہوں{d}۔"},
    "hijab": {"en": "Pulling hijab draping styles that suit your face shape, skin tone and the occasion.",
              "roman": "Aap ke chehre, rang aur mauqe ke mutabiq hijab draping styles la raha hoon.",
              "ur": "آپ کے چہرے، رنگ اور موقع کے مطابق حجاب ڈریپنگ اسٹائلز لا رہی ہوں۔"},
    "vendor": {"en": "Searching nearby tailors, ranked by distance and trust score.",
               "roman": "Qareeb ke darzi dhoond raha hoon — doori aur trust score ke hisaab se.",
               "ur": "قریبی درزی تلاش کر رہی ہوں — فاصلے اور ٹرسٹ اسکور کے مطابق۔"},
    "budget_with": {"en": "Got it — building a spend plan around PKR {b:,} across garment, stitching, accessories and shoes.",
                    "roman": "Theek hai — PKR {b:,} ka plan garment, stitching, accessories aur shoes mein banata hoon.",
                    "ur": "ٹھیک ہے — PKR {b:,} کا پلان کپڑے، سلائی، ایکسیسریز اور جوتوں میں بنا رہی ہوں۔"},
    "budget_ask": {"en": "Sure — what's your total budget in PKR?",
                   "roman": "Zaroor — aap ka kul budget PKR mein kitna hai?",
                   "ur": "ضرور — آپ کا کل بجٹ روپوں میں کتنا ہے؟"},
    "skin_tone": {"en": "Let's find your tone — take a face photo in daylight and I'll build your colour palette.",
                  "roman": "Chaliye aap ka skin tone dekhte hain — din ki roshni mein chehre ki photo lein.",
                  "ur": "آپ کا اسکن ٹون دیکھتے ہیں — دن کی روشنی میں چہرے کی تصویر لیں۔"},
    "body": {"en": "Opening body analysis — enter your height or take a full-body photo for measurements.",
             "roman": "Body analysis khol raha hoon — apna qad likhein ya full-body photo lein.",
             "ur": "باڈی اینالیسس کھول رہی ہوں — اپنا قد لکھیں یا پوری باڈی کی تصویر لیں۔"},
    "mood": {"en": "Tell me your mood, occasion and season and I'll curate a complete look.",
             "roman": "Apna mood, mauqa aur season batayein, main poora look bana deta hoon.",
             "ur": "اپنا موڈ، موقع اور موسم بتائیں، میں مکمل لُک تیار کر دوں گی۔"},
    "style_dna": {"en": "Starting your 5-question Style DNA quiz.",
                  "roman": "Aap ka 5 sawalon ka Style DNA quiz shuru karta hoon.",
                  "ur": "آپ کا 5 سوالوں کا اسٹائل ڈی این اے کوئز شروع کر رہی ہوں۔"},
    "brand": {"en": "Opening the verified storefront{b}.",
              "roman": "Verified storefront khol raha hoon{b}.",
              "ur": "تصدیق شدہ اسٹور فرنٹ کھول رہی ہوں{b}۔"},
    "outfit_search": {"en": "Here are curated looks{d} matching your request.",
                      "roman": "Ye rahe aap ki request ke mutabiq curated looks{d}.",
                      "ur": "یہ رہے آپ کی درخواست کے مطابق منتخب لُکس{d}۔"},
    "image_query": {"en": "Got your photo — sending it to virtual try-on{d}.",
                    "roman": "Photo mil gayi — virtual try-on mein bhej raha hoon{d}.",
                    "ur": "تصویر مل گئی — ورچوئل ٹرائی آن میں بھیج رہی ہوں{d}۔"},
}


def build_reply(intent: str, entities: dict, lang_key: str, fabric_known: bool = False) -> str:
    d = _fmt(entities["garment"], entities["color"], entities["fabric"], lang_key)
    if intent == "budget":
        key = "budget_with" if entities["budget"] else "budget_ask"
        return REPLIES[key][lang_key].format(b=entities["budget"] or 0)
    if intent == "brand":
        b = f" — {entities['brand'].title()}" if entities["brand"] else ""
        return REPLIES["brand"][lang_key].format(b=b)
    tpl = REPLIES.get(intent, REPLIES["clarify"])[lang_key]
    reply = tpl.format(d=d) if "{d}" in tpl else tpl
    if intent in ("sketch", "outfit_search", "try_on") and entities["garment"] and not entities["fabric"] and not fabric_known:
        reply += " " + FABRIC_PROMPT[lang_key]
    return reply


# -------------------------------------------------------- quick action chips
CHIPS = {
    "skin": {"en": "Analyze my skin tone", "roman": "Mera skin tone dekhein", "ur": "میرا اسکن ٹون دیکھیں", "text": "analyze my skin tone"},
    "tailor": {"en": "Find local tailors", "roman": "Qareebi darzi dhoondein", "ur": "قریبی درزی تلاش کریں", "text": "find local tailors"},
    "tryon": {"en": "Try something on", "roman": "Try-on karein", "ur": "ٹرائی آن کریں", "text": "try on a lehenga"},
    "budget": {"en": "Plan my budget", "roman": "Budget banayein", "ur": "بجٹ بنائیں", "text": "plan my budget"},
    "sketch": {"en": "Design a dress", "roman": "Dress design karein", "ur": "ڈریس ڈیزائن کریں", "text": "sketch my dream outfit"},
    "hijab": {"en": "Hijab styles", "roman": "Hijab styles", "ur": "حجاب اسٹائلز", "text": "hijab draping styles"},
    "mood": {"en": "Mood-based look", "roman": "Mood ke mutabiq look", "ur": "موڈ کے مطابق لُک", "text": "mood based outfit"},
    "brands": {"en": "Browse brands", "roman": "Brands dekhein", "ur": "برانڈز دیکھیں", "text": "show Khaadi storefront"},
    "blue": {"en": "Same in blue", "roman": "Wohi blue mein", "ur": "وہی نیلے میں", "text": "show me the same in blue"},
    "quiz": {"en": "Style DNA quiz", "roman": "Style DNA quiz", "ur": "اسٹائل کوئز", "text": "style dna quiz"},
}
CHIPS_BY_INTENT = {
    None: ["skin", "tailor", "tryon", "budget"], "greeting": ["skin", "tailor", "tryon", "budget"],
    "clarify": ["tryon", "sketch", "tailor", "budget"],
    "outfit_search": ["blue", "tryon", "tailor", "budget"], "try_on": ["blue", "skin", "tailor", "budget"],
    "sketch": ["blue", "tailor", "budget", "tryon"], "hijab": ["skin", "tryon", "brands", "tailor"],
    "vendor": ["sketch", "budget", "tryon", "mood"], "budget": ["tailor", "brands", "mood", "tryon"],
    "skin_tone": ["mood", "brands", "tryon", "quiz"], "body": ["tryon", "skin", "tailor", "budget"],
    "mood": ["skin", "tailor", "budget", "tryon"], "style_dna": ["mood", "skin", "brands", "tryon"],
    "brand": ["tryon", "budget", "hijab", "tailor"],
}


def quick_actions(intent: Optional[str], lang_key: str) -> list:
    keys = CHIPS_BY_INTENT.get(intent, CHIPS_BY_INTENT[None])[:MAX_QUICK_ACTIONS]
    return [{"label": CHIPS[k][lang_key], "text": CHIPS[k]["text"]} for k in keys]


# --------------------------------------------------------------- consent text
# USE-6: at most 100 words, available in English and Urdu.
CONSENT_TEXT = {
    "voice": {
        "en": "To understand your Urdu or English request, FitCheck sends your voice recording (up to 30 seconds) "
              "to our server for transcription. The recording is deleted as soon as it is converted to text and is "
              "never saved. You can withdraw this consent at any time in Profile > Privacy.",
        "ur": "آپ کی اردو یا انگلش درخواست سمجھنے کے لیے فٹ چیک آپ کی آواز (زیادہ سے زیادہ 30 سیکنڈ) ٹرانسکرپشن کے لیے "
              "سرور کو بھیجتا ہے۔ ٹیکسٹ بنتے ہی ریکارڈنگ حذف ہو جاتی ہے اور محفوظ نہیں کی جاتی۔ آپ کسی بھی وقت پروفائل > پرائیویسی میں رضامندی واپس لے سکتی ہیں۔",
    },
    "image": {
        "en": "To style your photo, FitCheck sends it securely to our server for analysis. It is processed temporarily "
              "and deleted when your session ends unless you choose to save it. Saved photos are encrypted. "
              "You can withdraw consent or delete saved media in Profile > Privacy.",
        "ur": "آپ کی تصویر کو اسٹائل کرنے کے لیے فٹ چیک اسے محفوظ طریقے سے سرور کو بھیجتا ہے۔ تصویر عارضی طور پر پروسیس ہوتی ہے "
              "اور سیشن ختم ہوتے ہی حذف ہو جاتی ہے، جب تک آپ اسے محفوظ نہ کریں۔ محفوظ تصاویر انکرپٹ ہوتی ہیں۔ پروفائل > پرائیویسی میں رضامندی واپس لی جا سکتی ہے۔",
    },
}
assert all(len(t.split()) <= 100 for v in CONSENT_TEXT.values() for t in v.values()), "USE-6: consent text > 100 words"
