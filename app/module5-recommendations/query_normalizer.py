"""
Module 5 — query normaliser (FE-5.1 / FR5.1 / FR5.3).

CLIP is trained on English text, so an Urdu-script or Roman-Urdu query such as «مجھے سبز لان کا دوپٹہ عید کے لیے چاہیے»
or "eid ke liye hara lawn dupatta" would embed poorly. This module turns any Urdu / Roman-Urdu / English query into
(1) a clean English phrase for the embedding model and (2) structured attributes (colours, occasion, mood, season,
fabric, category, budget) used for filtering, scoring and the "Why this match?" explanation.
Glossary is shared in spirit with Module 4's chat_common.py.
"""

import re

GLOSSARY = {
    # colours
    "سبز": "green", "hara": "green", "ہرا": "green", "سرخ": "red", "laal": "red", "lal": "red", "لال": "red",
    "نیلا": "blue", "neela": "blue", "نیلی": "blue", "کالا": "black", "kala": "black", "سفید": "white", "safed": "white",
    "گلابی": "pink", "gulabi": "pink", "سنہری": "gold", "sunehri": "gold", "پیلا": "yellow", "peela": "yellow",
    "جامنی": "purple", "jamni": "purple", "نارنجی": "orange", "فیروزی": "turquoise", "firozi": "turquoise", "میرون": "maroon",
    "چاندی": "silver", "chandi": "silver",
    # garments
    "لہنگا": "lehenga", "lehnga": "lehenga", "lengha": "lehenga", "غرارہ": "gharara", "شرارہ": "sharara", "ساڑھی": "saree", "sari": "saree",
    "دوپٹہ": "dupatta", "duppata": "dupatta", "dopatta": "dupatta", "قمیض": "kameez", "شلوار": "shalwar", "کرتا": "kurta", "کرتی": "kurta",
    "فراک": "frock", "گاؤن": "gown", "عبایا": "abaya", "جوڑا": "suit", "jora": "suit",
    # fabrics
    "لان": "lawn", "ریشم": "silk", "resham": "silk", "شیفون": "chiffon", "مخمل": "velvet", "کاٹن": "cotton", "آرگنزا": "organza",
    "جارجٹ": "georgette", "لنن": "linen",
    # occasions / seasons / moods
    "شادی": "wedding", "shadi": "wedding", "عید": "eid", "پارٹی": "party", "دفتر": "office", "mehndi": "wedding", "مہندی": "wedding",
    "بارات": "wedding", "ولیمہ": "wedding", "سردی": "winter", "سردیوں": "winter", "garmi": "summer", "گرمی": "summer", "گرمیوں": "summer",
    "خوش": "happy", "khush": "happy", "نفیس": "elegant", "عام": "casual", "بولڈ": "bold",
    # filler words that carry no fashion meaning
    "کے": "", "لیے": "", "کا": "", "کی": "", "چاہیے": "", "مجھے": "", "ke": "", "liye": "", "ka": "", "ki": "", "mujhe": "", "chahiye": "", "wala": "",
}
VOCAB = {
    "colors": ["red", "blue", "green", "black", "white", "pink", "gold", "maroon", "yellow", "purple", "orange", "silver", "navy", "peach", "turquoise", "multi"],
    "occasion": ["wedding", "eid", "party", "office", "casual"],
    "mood": ["happy", "elegant", "casual", "bold", "romantic", "confident"],
    "season": ["summer", "winter", "spring", "fall"],
    "fabric": ["lawn", "chiffon", "silk", "organza", "cotton", "velvet", "net", "georgette", "linen", "chikankari"],
    "category": ["bridal", "lehenga", "gharara", "sharara", "saree", "gown", "kurta", "dupatta", "frock", "maxi", "abaya", "peplum", "kameez", "shalwar"],
}
BRAND_NAMES = ["khaadi", "maria b", "sapphire", "sana safinaz", "laam", "gul ahmed", "alkaram", "nishat", "edenrobe", "limelight", "bonanza"]
ALIASES = {"autumn": "fall", "bridal": "wedding", "formal": "office", "festive": "eid", "daily": "casual", "everyday": "casual"}


def _tokens(text: str) -> list:
    text = text.translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹", "0123456789"))
    return re.findall(r"[\u0600-\u06FF]+|[A-Za-z']+|\d[\d,]*", text.lower())


def normalize(query: str) -> dict:
    """-> {"english": str, "attrs": {colors, occasion, mood, season, fabric, category, budget_max}}"""
    toks = []
    for t in _tokens(query):
        t = GLOSSARY.get(t, t)
        if t:
            toks.append(ALIASES.get(t, t))
    attrs = {k: [] for k in VOCAB}
    attrs["brand"] = []
    budget = None
    for t in toks:
        if re.fullmatch(r"\d[\d,]*", t):
            n = int(t.replace(",", ""))
            if n >= 500:
                budget = n
            continue
        for key, vocab in VOCAB.items():
            if t in vocab and t not in attrs[key]:
                attrs[key].append(t)
    attrs["budget_max"] = budget
    english_l = " ".join(t for t in toks if not re.fullmatch(r"\d[\d,]*", t))
    attrs["brand"] = [b for b in BRAND_NAMES if re.search(r"(?<![a-z])" + re.escape(b) + r"(?![a-z])", english_l)]
    english = " ".join(t for t in toks if not re.fullmatch(r"\d[\d,]*", t))
    return {"english": english, "attrs": attrs}
