"""
Module 5 — Mood-to-outfit engine (FE-5.5, FR9.1 – FR9.6).
Mood (Happy / Elegant / Casual / Bold) + optional occasion and season (default = current season) -> a complete look:
top, bottom (or a full outfit), accessories and three vendor matches, plus a ranked "AI Recommended" list whose best
entry is labelled "Top Match". Eastern/Western preference is honoured (FR9.3).
"""

from datetime import date
from typing import Optional

from recommendation_service import family, personalization
from vendor_match_service import match_vendors

MOODS = ["happy", "elegant", "casual", "bold"]
OCCASIONS = ["wedding", "eid", "party", "office", "casual"]
SEASONS = ["spring", "summer", "fall", "winter"]
FULL_OUTFITS = {"lehenga", "gharara", "sharara", "saree", "gown", "frock", "maxi", "abaya", "bridal wear", "formal wear"}
BOTTOMS = {"kurta": "straight trousers or cigarette pants", "shalwar kameez": "matching shalwar / trousers", "peplum": "palazzo or straight trousers", "dupatta": "a plain kameez set"}
ACCESSORIES = {
    "happy": ["jhumka earrings", "a bright potli clutch", "colourful bangles", "block heels"],
    "elegant": ["gold jhumkas", "an embroidered clutch", "a matching dupatta pin", "kolhapuri heels"],
    "casual": ["small studs", "a tote bag", "flat sandals", "a thin bracelet"],
    "bold": ["statement earrings", "a metallic clutch", "stacked bangles", "platform heels"],
}


def current_season(today: Optional[date] = None) -> str:
    """Pakistan: Mar-Apr spring, May-Aug summer, Sep-Oct fall, Nov-Feb winter (FR9.2 default)."""
    m = (today or date.today()).month
    return "spring" if m in (3, 4) else "summer" if 5 <= m <= 8 else "fall" if m in (9, 10) else "winter"


def _score(item: dict, mood: str, occasion: Optional[str], season: str, pref: Optional[str], profile: Optional[dict]) -> tuple:
    got, tot, why = 0.0, 0.0, []
    tot += 3.0
    if mood in item["mood"]:
        got += 3.0
        why.append(f"matches your {mood} mood")
    if occasion:
        tot += 2.0
        if occasion in item["occasion"]:
            got += 2.0
            why.append("fits the occasion")
    tot += 1.5
    if season in item["season"]:
        got += 1.5
        why.append("suits the season")
    if pref in ("eastern", "western"):
        tot += 1.5
        if item["style"] == pref:
            got += 1.5
    pers, preasons = personalization(item, profile)
    base = got / tot
    return min(1.0, 0.85 * base + 0.15 * pers), why + preasons


def curate_look(catalog: list, mood: str, occasion: Optional[str] = None, season: Optional[str] = None,
                style_preference: Optional[str] = None, profile: Optional[dict] = None, vendors: Optional[list] = None, top_k: int = 6, user_loc: Optional[tuple] = None, city: str = "Islamabad") -> dict:
    if mood not in MOODS:
        raise ValueError(f"mood must be one of {MOODS}")
    season = season or current_season()
    ranked = []
    for it in catalog:
        s, why = _score(it, mood, occasion, season, style_preference, profile)
        ranked.append({"catalog_id": it["id"], "match": round(s, 4), "match_percent": int(round(s * 100)), "reasons": why or ["broadly matches your mood"]})
    ranked.sort(key=lambda r: r["match"], reverse=True)            # FR9.4 — descending
    ranked = ranked[:top_k]
    ranked[0]["label"] = "Top Match"
    main = next(c for c in catalog if c["id"] == ranked[0]["catalog_id"])

    full = main["category"] in FULL_OUTFITS
    look = {"top": None if full else main["name"], "bottom": None if full else BOTTOMS.get(main["category"], "matching bottoms"),
            "full_outfit": main["name"] if full else None, "accessories": ACCESSORIES[mood][:3]}
    return {"mood": mood, "occasion": occasion, "season": season, "style_preference": style_preference or "both",
            "main_item_id": main["id"], "look": look, "vendors": match_vendors(main, vendors, 3, user_loc, city), "ranked": ranked}
