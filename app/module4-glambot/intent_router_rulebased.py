"""
Module 4 — Glam Bot, Variant A: Rule-Based Router
No external API calls — pure keyword matching + templates.
Deterministic, free, fast, and doesn't depend on any third-party service
being up. Weaker at loosely-worded or heavily mixed Urdu/English input.
"""

import re
from dataclasses import dataclass
from typing import Optional

GARMENTS = ["lehenga", "gharara", "shalwar kameez", "saree", "gown", "kurta", "dupatta", "bridal wear",
            "frock", "maxi", "abaya", "peplum", "sharara", "kameez"]
COLORS = ["red", "blue", "green", "black", "white", "pink", "gold", "maroon", "yellow", "purple"]
FABRICS = ["lawn", "chiffon", "silk", "organza", "cotton", "velvet", "net", "georgette", "linen", "chikankari"]
FABRIC_PROMPT = "Which fabric would you like — chiffon, silk, organza, or lawn?"

INTENTS = [
    {"key": "try_on", "module": "virtual_tryon", "kws": ["try on", "try-on", "wear", "show me in", "look on me"]},
    {"key": "sketch", "module": "dress_sketch", "kws": ["sketch", "design", "dream outfit", "custom dress", "draw", "embroidery", "combo"]},
    {"key": "hijab", "module": "hijab_styling", "kws": ["hijab", "modest", "draping", "scarf"]},
    {"key": "vendor", "module": "tailor_discovery", "kws": ["tailor", "vendor", "boutique", "shop near", "find a"]},
    {"key": "budget", "module": "budget_optimizer", "kws": ["budget", "spend", "price range", "afford", "rupees", "pkr"]},
    {"key": "outfit_search", "module": "recommendation", "kws": ["show me", "looking for", "suggest", "recommend", "wedding", "eid", "party"]},
    {"key": "greeting", "module": None, "kws": ["hi", "hello", "salam", "assalam", "hey"]},
]


@dataclass
class RouterResult:
    reply: str
    intent: str
    module: Optional[str]
    engine: str = "rule_based"


def _find_whole_word(words: list, lower: str) -> Optional[str]:
    for w in words:
        if re.search(r"\b" + re.escape(w) + r"s?\b", lower):
            return w
    return None


def extract_entities(text: str) -> dict:
    lower = text.lower()
    garment = _find_whole_word(GARMENTS, lower)
    color = _find_whole_word(COLORS, lower)
    fabric = _find_whole_word(FABRICS, lower)
    budget_match = re.search(r"(\d{3,6})", lower)
    return {"garment": garment, "color": color, "fabric": fabric, "budget": budget_match.group(1) if budget_match else None}


def detect_intent(text: str, last_intent_key: Optional[str] = None) -> Optional[dict]:
    lower = text.lower()
    for intent in INTENTS:
        if any(kw in lower for kw in intent["kws"]):
            return intent
    if re.search(r"\b(same|it|that one)\b", lower) and last_intent_key:
        return next((i for i in INTENTS if i["key"] == last_intent_key), None)
    return None


def process_message(text: str, context: dict) -> RouterResult:
    """context = {'last_intent': str|None, 'last_garment': str|None, 'last_color': str|None, 'last_fabric': str|None}"""
    entities = extract_entities(text)
    
        # Dress creation / generation requests
        # Route explicit dress-making requests to Module 6
    creation_pattern = (
        r"\b(make|create|generate|draw|customize)\b"
        r".*\b(dress|frock|gown|shirt|outfit|suit|kurta|"
        r"lehenga|skirt|blouse)\b"
        r"|"
        r"\b(design|sketch)\b"
        r".*\b(dress|froc?k|froc|gown|shirt|outfit|suit|kurta|"
        r"lehenga|skirt|blouse)\b"
    )

    if re.search(creation_pattern, text.lower()):
        return RouterResult(
            reply="Let's create your dress design. Routing your request to Module 6.",
            intent="sketch",
            module="dress_sketch",
        )

    
    resumed_via_fabric = False

    # Handle a fabric-only answer before detecting a new intent.
    # Example: user was asked to choose fabric and replies "chiffon".
    if (
        entities["fabric"]
        and context.get("last_intent") in ("outfit_search", "sketch", "try_on")
    ):
        intent = next(
            (i for i in INTENTS if i["key"] == context["last_intent"]),
            None
        )
        resumed_via_fabric = intent is not None
    else:
        intent = detect_intent(text, context.get("last_intent"))

    if not intent:
        if entities["garment"] or entities["color"] or entities["fabric"]:
            intent = next(
                (i for i in INTENTS if i["key"] == "outfit_search"),
                None
            )
    
    if intent and intent["key"] == "greeting":
        return RouterResult(
            reply="Hi, I'm Glam Bot! Ask me about outfits, sketches, tailors, hijab styling, or your budget.",
            intent="greeting", module=None,
        )
    if not intent:
        word_count = len(text.strip().split())
        if word_count <= 3:
            return RouterResult(
                reply="Hi, I'm Glam Bot! Ask me about outfits, sketches, tailors, hijab styling, or your budget.",
                intent="greeting", module=None,
            )
        return RouterResult(
            reply="I didn't catch a specific request there — could you tell me if you'd like to try it on, "
                  "get a sketch, find a tailor, or set a budget?",
            intent="unclear", module=None,
        )

    garment = entities["garment"] or (
        context.get("last_garment")
        if (re.search(r"\b(same|it|that one)\b", text.lower()) or resumed_via_fabric)
        else None
    )
    color = entities["color"] or (context.get("last_color") if resumed_via_fabric else None)
    fabric = entities["fabric"] or context.get("last_fabric")

    context["last_intent"] = intent["key"]
    if garment:
        context["last_garment"] = garment
    if color:
        context["last_color"] = color
    if entities["fabric"]:
        context["last_fabric"] = entities["fabric"]

    templates = {
        "try_on": f"Routing to virtual try-on{' for a ' + garment if garment else ''}{' in ' + color if color else ''}{' (' + fabric + ')' if fabric else ''}. Upload or select a photo to continue.",
        "sketch": f"Generating a sketch prompt{' for a ' + garment if garment else ''}{' in ' + color if color else ''}{', using ' + fabric if fabric else ''}.",
        "hijab": "Pulling hijab draping styles matched to your skin tone and today's occasion.",
        "vendor": "Searching nearby tailors, ranked by distance and trust score.",
        "budget": (f"Got it — optimizing a spend plan around PKR {entities['budget']}."
                   if entities["budget"] else "Sure — what's your total budget in PKR?"),
        "outfit_search": f"Here are curated looks{' — ' + garment if garment else ''}{' in ' + color if color else ''}{', ' + fabric if fabric else ''} matching your request.",
    }
    reply = templates.get(intent["key"], "I can help with try-on, sketches, hijab styling, tailors, or budget.")

    # a garment-related request with no fabric mentioned yet (this turn or
    # remembered from earlier) is worth asking about, since it changes the
    # sketch/order — but don't ask on every follow-up once it's known.
    if intent["key"] in ("sketch", "outfit_search", "try_on") and garment and not fabric:
        reply += " " + FABRIC_PROMPT

    return RouterResult(reply=reply, intent=intent["key"], module=intent["module"])
