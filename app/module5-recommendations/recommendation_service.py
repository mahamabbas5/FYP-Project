"""
Module 5 — NLP design engine (FE-5.1), personalised recommendation (FE-5.2), colour recommendation (FE-5.4)
and the "For You" feed (FR3.4).

Hybrid ranking:
    final = 0.60 * attribute match   (colour / occasion / mood / season / fabric / category from the normalised query)
          + 0.25 * CLIP similarity   (semantic — only when the catalogue embeddings are loaded)
          + 0.15 * personalisation   (skin-tone palette, Style DNA persona, wishlist history, Eastern/Western preference)
Without CLIP embeddings (dev machines, CI) the attribute and personalisation parts are re-weighted to 0.85 / 0.15 so
every endpoint still works. Results are always sorted by descending match score (FR5.5, FR9.4).
"""

from dataclasses import dataclass, field
from typing import Optional

import numpy as np

from query_normalizer import normalize

# ------------------------------------------------------------------ colours
# Skin-tone palette names (skin_tone_service.PALETTES) -> the colour families the catalogue uses.
COLOR_FAMILY = {
    "navy": "navy", "burgundy": "maroon", "forest_green": "green", "silver": "silver", "dusty_pink": "pink",
    "sage_green": "green", "lavender": "purple", "gold": "gold", "maroon": "maroon", "mustard": "yellow", "olive": "green",
    "rust": "orange", "teal": "turquoise", "coral": "peach", "turquoise": "turquoise", "camel": "gold", "emerald": "green",
    "royal_blue": "blue", "fuchsia": "pink", "white": "white", "red": "red", "cobalt_blue": "blue", "orange": "orange",
    "pale_pink": "pink", "ash_grey": "silver", "neon_yellow": "yellow", "black": "black", "brown": "maroon", "dark_brown": "black",
}
family = lambda c: COLOR_FAMILY.get(c, c)

# ------------------------------------------------------------------ CLIP (optional, lazy)
_clip = {"model": None, "tok": None, "pre": None, "tried": False}


def _get_clip():
    if not _clip["tried"]:
        _clip["tried"] = True
        try:
            import open_clip
            import torch  # noqa: F401
            m, _, pre = open_clip.create_model_and_transforms("ViT-B-32", pretrained="openai")
            m.eval()
            _clip.update(model=m, tok=open_clip.get_tokenizer("ViT-B-32"), pre=pre)
        except Exception:      # open_clip / torch not installed or weights unavailable
            pass
    return _clip if _clip["model"] is not None else None


def embed_text(text: str) -> Optional[np.ndarray]:
    c = _get_clip()
    if not c:
        return None
    import torch
    with torch.no_grad():
        f = c["model"].encode_text(c["tok"]([text]))
        f /= f.norm(dim=-1, keepdim=True)
    return f[0].numpy()


def embed_image(pil_image) -> Optional[np.ndarray]:
    c = _get_clip()
    if not c:
        return None
    import torch
    with torch.no_grad():
        f = c["model"].encode_image(c["pre"](pil_image).unsqueeze(0))
        f /= f.norm(dim=-1, keepdim=True)
    return f[0].numpy()


def build_catalog_index(catalog_items: list) -> dict:
    """Run once, offline / on catalogue update. Richer text embeds better than a bare category label."""
    index = {}
    for it in catalog_items:
        desc = (f"{it['brand']} {it['name']}, a {'/'.join(it['colors'])} {it['category']} in {it['fabric']}, "
                f"for {'/'.join(it.get('occasion', []))}, {' '.join(it.get('tags', []))}")
        v = embed_text(desc)
        if v is not None:
            index[it["id"]] = v
    return index


# ------------------------------------------------------------------ scoring
@dataclass
class ScoredItem:
    catalog_id: int
    match: float                      # 0-1
    match_percent: int                # "AI MATCH 98%"
    similarity: Optional[float] = None
    personalization_boost: float = 0.0
    reasons: list = field(default_factory=list)


def personalization(item: dict, profile: Optional[dict]) -> tuple:
    """-> (0..1 score, reasons). Signals: skin-tone palette, Style DNA persona, wishlist, Eastern/Western preference."""
    if not profile:
        return 0.0, []
    s, reasons = 0.0, []
    rec = {family(c) for c in profile.get("recommended_colors") or []}
    avoid = {family(c) for c in profile.get("avoid_colors") or []}
    if rec & set(item["colors"]):
        s += 0.35
        reasons.append("flatters your skin tone")
    if avoid & set(item["colors"]) and not rec & set(item["colors"]):
        s -= 0.15
    if profile.get("persona_tags") and set(profile["persona_tags"]) & set(item["mood"]):
        s += 0.30
        reasons.append(f"fits your Style DNA ({profile.get('persona') or 'persona'})")
    if set(profile.get("liked_colors") or []) & set(item["colors"]) or item["category"] in (profile.get("liked_categories") or []):
        s += 0.20
        reasons.append("similar to looks you saved")
    pref = profile.get("style_preference")
    if pref in ("eastern", "western") and item["style"] == pref:
        s += 0.15
    return max(0.0, min(1.0, s)), reasons


def attribute_score(item: dict, attrs: dict) -> tuple:
    """Weighted share of the query's stated attributes that the item satisfies."""
    spec = [("colors", item["colors"], 2.5, "matches your colour"), ("occasion", item["occasion"], 2.0, "fits the occasion"),
            ("mood", item["mood"], 1.5, "matches the mood"), ("season", item["season"], 1.0, "suits the season"),
            ("fabric", [item["fabric"]], 1.5, "in your fabric"), ("category", [item["category"], *item["category"].split()], 2.5, "the garment you asked for"),
            ("brand", [item.get("brand", "").lower()], 2.5, "from the brand you named")]
    got = tot = 0.0
    reasons = []
    for key, have, w, why in spec:
        want = attrs.get(key) or []
        if not want:
            continue
        tot += w
        if any(x in have for x in want):
            got += w
            reasons.append(why)
    return (got / tot if tot else None), reasons


def passes_filters(item: dict, filters: Optional[dict]) -> bool:
    """FR5.4 — colour, occasion and budget (PKR) filters."""
    if not filters:
        return True
    if filters.get("color") and filters["color"] not in item["colors"]:
        return False
    if filters.get("occasion") and filters["occasion"] not in item["occasion"]:
        return False
    if filters.get("min_price") is not None and item["price"] < filters["min_price"]:
        return False
    if filters.get("max_price") is not None and item["price"] > filters["max_price"]:
        return False
    if filters.get("style") and item["style"] != filters["style"]:
        return False
    if filters.get("brand") and item.get("brand") != filters["brand"]:
        return False
    return True


def search_catalog(query: str, catalog: list, embeddings: Optional[dict] = None, user_profile: Optional[dict] = None,
                   filters: Optional[dict] = None, top_k: int = 8) -> list:
    """FE-5.1 + FE-5.2. `query` may be Urdu script, Roman Urdu, English or a mix."""
    norm = normalize(query)
    attrs = norm["attrs"]
    filters = dict(filters or {})
    if attrs["budget_max"] and filters.get("max_price") is None:
        filters["max_price"] = attrs["budget_max"]

    qvec = embed_text(norm["english"]) if embeddings else None
    pool = [it for it in catalog if passes_filters(it, filters)]
    sims = {}
    if qvec is not None:
        raw = {it["id"]: float(np.dot(qvec, embeddings[it["id"]])) for it in pool if it["id"] in embeddings}
        if raw:
            lo, hi = min(raw.values()), max(raw.values())
            sims = {k: (v - lo) / (hi - lo + 1e-9) for k, v in raw.items()}      # min-max over candidates -> 0..1
            raw_sims = raw

    out = []
    for it in pool:
        attr, a_reasons = attribute_score(it, attrs)
        pers, p_reasons = personalization(it, user_profile)
        if attr is None:                      # query had no recognisable attributes -> lean on semantics + personalisation
            attr = 0.5
        if sims:
            final = 0.60 * attr + 0.25 * sims.get(it["id"], 0) + 0.15 * pers
        else:
            final = 0.85 * attr + 0.15 * pers
        out.append(ScoredItem(
            catalog_id=it["id"], match=round(final, 4), match_percent=int(round(final * 100)),
            similarity=round(raw_sims[it["id"]], 4) if sims and it["id"] in raw_sims else None,
            personalization_boost=round(0.15 * pers, 4), reasons=(a_reasons + p_reasons) or ["broadly matches your search"],
        ))
    out.sort(key=lambda s: s.match, reverse=True)           # FR5.5 — descending match score
    return out[:top_k]


def colors_for(color: str, catalog: list, user_profile: Optional[dict] = None, top_k: int = 8) -> list:
    """FR5.8 — catalogue outfits in a colour picked from the user's recommended palette."""
    fam = family(color)
    return search_catalog(fam, catalog, user_profile=user_profile, filters={"color": fam}, top_k=top_k)


def for_you_feed(catalog: list, user_profile: Optional[dict], top_k: int = 8) -> dict:
    """FR3.4 — ranked by Style DNA + past interactions; users without a profile see general curated outfits."""
    has_profile = bool(user_profile and (user_profile.get("persona") or user_profile.get("recommended_colors")
                                          or user_profile.get("liked_categories")))
    scored = []
    for it in catalog:
        pers, reasons = personalization(it, user_profile)
        base = 0.55 + 0.45 * pers if has_profile else 0.70 - (it["id"] % 7) * 0.01      # general curation: stable, no personal signal
        scored.append(ScoredItem(it["id"], round(base, 4), int(round(base * 100)), personalization_boost=round(pers, 4),
                                 reasons=reasons or ["curated by FitCheck AI"]))
    scored.sort(key=lambda s: s.match, reverse=True)
    return {"personalized": has_profile, "items": scored[:top_k]}
