"""
Module 5 — Fashion Recommendation & Personalisation FastAPI router.
Mount with: app.include_router(recommendation_router). All routes live under /api/recommendations.

  POST /search                   FE-5.1/5.2  Urdu/English search + filters (colour, occasion, budget) -> ranked, match %
  GET  /feed/{user_id}           FR3.4       "For You" feed (guests / no profile -> general curated looks)
  POST /skin-tone                FE-5.3      face photo -> Fitzpatrick tone, name, palette (needs face_photo consent)
  GET  /color/{color}            FE-5.4/FR5.8 outfits in a recommended colour
  GET  /mood                     FE-5.5      mood + occasion + season -> complete look, 3 vendors, ranked list
  GET  /style-dna/quiz, POST /style-dna   FE-5.6  exactly 5 questions -> persona
  POST /budget                   FE-5.7      LP spend plan in PKR
  GET  /vendors-for/{catalog_id} FE-5.8      top vendors by proximity, specialisation, trust
  POST|GET /wishlist             registered users only
  GET/POST /consent, DELETE /skin-tone/{user_id}   FR14.6 privacy controls
  GET  /benchmarks               FE-5.9 release-gate report
Voice search: the app records audio, sends it to Module 4's /api/chat/voice (Whisper) and passes the transcript to /search.
"""

import os
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import create_engine, delete, select
from sqlalchemy.orm import sessionmaker

import budget_optimizer_service
import mood_outfit_service
import recommendation_service as rec
import skin_tone_service
import style_dna_service
import vendor_match_service
from catalog_seed import CATALOG, CATALOG_BY_ID
import partner_registry
import vendor_discovery_service
from fastapi import Response
from recommendation_models import Consent, LookbookItem, PartnerBrand, PartnerVendor, StyleProfile

# from auth import get_current_user  # Firebase ID-token check — swap in when merging
def get_current_user(user_id: str = Form(...)) -> str:
    return user_id


router = APIRouter(prefix="/api/recommendations", tags=["recommendations"])
engine = create_engine(os.environ["DATABASE_URL"])
SessionLocal = sessionmaker(bind=engine)

# Loaded once at startup from the vector DB (Pinecone/Weaviate/Milvus); empty = attribute-only ranking still works.
CATALOG_EMBEDDINGS: dict = {}
MAX_PHOTO_BYTES = 10 * 1024 * 1024


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _profile(db, user_id: str, create: bool = False) -> Optional[StyleProfile]:
    p = db.get(StyleProfile, user_id)
    if not p and create:
        p = StyleProfile(user_id=user_id)
        db.add(p)
        db.commit()
    return p


def _profile_dict(db, user_id: str) -> dict:
    """What the ranking code needs: palette, persona, preference, and signals from the wishlist."""
    p = _profile(db, user_id)
    liked = db.execute(select(LookbookItem).where(LookbookItem.user_id == user_id)).scalars().all()
    items = [CATALOG_BY_ID[i.catalog_id] for i in liked if i.catalog_id in CATALOG_BY_ID]
    return {
        "persona": p.persona if p else None, "persona_tags": (p.persona_tags if p else None) or [],
        "recommended_colors": (p.recommended_colors if p else None) or [], "avoid_colors": (p.avoid_colors if p else None) or [],
        "style_preference": p.style_preference if p else "both",
        "liked_colors": sorted({c for it in items for c in it["colors"]}), "liked_categories": sorted({it["category"] for it in items}),
    }


def _has_consent(db, user_id: str, scope: str) -> bool:
    row = db.execute(select(Consent).where(Consent.user_id == user_id, Consent.scope == scope)
                     .order_by(Consent.id.desc())).scalars().first()
    return bool(row and row.granted and row.withdrawn_at is None)


def _serialize(items) -> list:
    return [{**CATALOG_BY_ID[s.catalog_id], "match_percent": s.match_percent, "reasons": s.reasons} for s in items]


# ------------------------------------------------------------------ consent
@router.get("/consent/{user_id}")
async def get_consent(user_id: str, db=Depends(get_db)):
    return {"face_photo": _has_consent(db, user_id, "face_photo"), "voice": _has_consent(db, user_id, "voice")}


@router.post("/consent")
async def set_consent(scope: str = Form(...), granted: bool = Form(...), user_id: str = Depends(get_current_user), db=Depends(get_db)):
    if scope not in ("face_photo", "voice"):
        raise HTTPException(422, "scope must be 'face_photo' or 'voice'.")
    now = datetime.utcnow()
    if granted:
        db.add(Consent(user_id=user_id, scope=scope, granted=True, granted_at=now))
    else:
        for c in db.execute(select(Consent).where(Consent.user_id == user_id, Consent.scope == scope)).scalars():
            c.withdrawn_at = now
    db.commit()
    return {"scope": scope, "granted": granted}


# ------------------------------------------------------------------ FE-5.1 / 5.2 / 5.4
@router.post("/search")
async def search(query: str = Form(...), color: Optional[str] = Form(None), occasion: Optional[str] = Form(None),
                 min_price: Optional[int] = Form(None), max_price: Optional[int] = Form(None), brand: Optional[str] = Form(None),
                 user_id: str = Depends(get_current_user), db=Depends(get_db)):
    if not query.strip():
        raise HTTPException(422, "Describe what you are looking for.")
    profile = _profile_dict(db, user_id) if user_id != "guest" else None
    results = rec.search_catalog(query, CATALOG, embeddings=CATALOG_EMBEDDINGS or None, user_profile=profile,
                                 filters={"color": color, "occasion": occasion, "min_price": min_price, "max_price": max_price, "brand": brand}, top_k=50)
    return {"count": len(results), "results": _serialize(results)}          # sorted by descending match (FR5.5)


@router.get("/feed/{user_id}")
async def for_you_feed(user_id: str, db=Depends(get_db)):
    profile = _profile_dict(db, user_id) if user_id != "guest" else None
    feed = rec.for_you_feed(CATALOG, profile, top_k=10)
    return {"personalized": feed["personalized"], "items": _serialize(feed["items"])}


@router.get("/color/{color}")
async def outfits_in_color(color: str, user_id: str = "guest", db=Depends(get_db)):
    profile = _profile_dict(db, user_id) if user_id != "guest" else None
    return {"color": color, "results": _serialize(rec.colors_for(color, CATALOG, profile, top_k=12))}


# ------------------------------------------------------------------ FE-5.3 skin tone
@router.post("/skin-tone")
async def analyze_skin_tone(image: UploadFile = File(...), user_id: str = Depends(get_current_user), db=Depends(get_db)):
    if user_id == "guest":
        raise HTTPException(401, "Please sign up to analyse your skin tone.")
    if not _has_consent(db, user_id, "face_photo"):                         # SEC-2 — denied without explicit opt-in
        raise HTTPException(403, "Face-photo consent required before analysis.")
    if image.content_type not in ("image/jpeg", "image/png"):
        raise HTTPException(415, "Photo must be JPEG or PNG.")
    data = await image.read()
    if len(data) > MAX_PHOTO_BYTES:
        raise HTTPException(413, "Photo must not exceed 10 MB.")
    try:
        result = skin_tone_service.classify_skin_tone(data)
    except ValueError as e:
        raise HTTPException(422, str(e))
    finally:
        del data                                                            # SEC-1 — raw photo is never persisted

    p = _profile(db, user_id, create=True)                                  # FR7.10 — only derived values are stored
    p.skin_tone_label, p.skin_tone_name, p.fitzpatrick_type = result.label, result.name, result.fitzpatrick
    p.undertone, p.skin_tone_confidence, p.skin_tone_method = result.undertone, result.confidence, result.method
    p.recommended_colors, p.avoid_colors, p.manual_override, p.updated_at = result.recommended_colors, result.avoid_colors, False, datetime.utcnow()
    db.commit()
    return skin_tone_service.to_dict(result)


@router.delete("/skin-tone/{user_id}")
async def delete_skin_tone(user_id: str, db=Depends(get_db)):
    """FR14.6 — delete derived skin-tone data."""
    p = _profile(db, user_id)
    if p:
        p.skin_tone_label = p.skin_tone_name = p.fitzpatrick_type = p.undertone = p.skin_tone_method = None
        p.skin_tone_confidence, p.recommended_colors, p.avoid_colors = None, None, None
        db.commit()
    return {"deleted": True}


# ------------------------------------------------------------------ FE-5.5 mood
@router.get("/mood")
async def mood_to_outfit(mood: str, occasion: Optional[str] = None, season: Optional[str] = None,
                         style: Optional[str] = None, user_id: str = "guest", lat: Optional[float] = None, lng: Optional[float] = None,
                         city: str = "Islamabad", db=Depends(get_db)):
    profile = _profile_dict(db, user_id) if user_id != "guest" else None
    pref = style or (profile or {}).get("style_preference")
    try:
        return mood_outfit_service.curate_look(CATALOG, mood, occasion, season, pref, profile,
                                               user_loc=(lat, lng) if lat is not None and lng is not None else None, city=city)
    except ValueError as e:
        raise HTTPException(422, str(e))


# ------------------------------------------------------------------ FE-5.6 Style DNA
@router.get("/style-dna/quiz")
async def quiz():
    return {"length": style_dna_service.QUIZ_LENGTH, "questions": style_dna_service.QUIZ}


@router.post("/style-dna")
async def submit_style_dna(choices: list[int] = Form(...), user_id: str = Depends(get_current_user), db=Depends(get_db)):
    try:
        result = style_dna_service.score_answers(choices)
    except ValueError as e:
        raise HTTPException(422, str(e))
    p = _profile(db, user_id, create=True)
    p.persona, p.persona_desc, p.persona_tags = result.name, result.description, result.top_tags
    p.updated_at = datetime.utcnow()
    db.commit()
    return {**result.__dict__, "feed_updated": True}


@router.post("/preference")
async def set_style_preference(style_preference: str = Form(...), user_id: str = Depends(get_current_user), db=Depends(get_db)):
    if style_preference not in ("eastern", "western", "both"):
        raise HTTPException(422, "style_preference must be eastern, western or both.")
    _profile(db, user_id, create=True).style_preference = style_preference
    db.commit()
    return {"style_preference": style_preference}


# ------------------------------------------------------------------ FE-5.7 budget
@router.post("/budget")
async def optimize_budget(total: float = Form(...), occasion: str = Form(...), user_id: str = Depends(get_current_user), db=Depends(get_db)):
    try:
        plan = budget_optimizer_service.optimize_budget(total, occasion)
    except ValueError as e:
        raise HTTPException(422, str(e))
    if user_id != "guest":
        _profile(db, user_id, create=True).last_budget_plan = {"total": plan.total, "occasion": plan.occasion, "amounts": plan.amounts}
        db.commit()
    return plan.__dict__


# ------------------------------------------------------------------ FE-5.8 vendor match
@router.get("/vendors-for/{catalog_id}")
async def vendors_for_item(catalog_id: int, top_n: int = 3, lat: Optional[float] = None, lng: Optional[float] = None, city: str = "Islamabad",
                           radius_km: float = 10, db=Depends(get_db)):
    """Top tailors for ONE outfit: discovered around the user (device location, or the city centre) and ranked by proximity,
    specialisation and trust/rating (FE-5.8)."""
    item = CATALOG_BY_ID.get(catalog_id)
    if not item:
        raise HTTPException(404, "Unknown catalogue item.")
    here = (lat, lng) if lat is not None and lng is not None else vendor_match_service.CITY_CENTRES.get(city, vendor_match_service.CITY_CENTRES["Islamabad"])
    found = vendor_discovery_service.nearby(here[0], here[1], radius_km, "best", _partner_vendors(db))["vendors"] or None
    return {"vendors": vendor_match_service.match_vendors(item, found, top_n, tuple(here), city)}


# ------------------------------------------------------------------ brands + nationwide vendor discovery
def _partner_vendors(db, city: Optional[str] = None) -> list:
    rows = db.execute(select(PartnerVendor).where(PartnerVendor.active == True)).scalars().all()      # noqa: E712
    return [{"id": f"p:{v.id}", "name": v.name, "type": v.type or "Tailor", "address": v.address, "area": v.area, "city": v.city, "lat": v.lat, "lng": v.lng,
             "phone": v.phone, "whatsapp": v.whatsapp, "website": v.website, "hours": v.hours, "open_now": None, "rating": None, "reviews": None,
             "photo": v.photo, "maps_url": f"https://www.google.com/maps/search/?api=1&query={v.lat},{v.lng}", "source": "FitCheck partner", "partner": True,
             "trust": v.trust, "specializations": v.specializations or []} for v in rows]


@router.get("/brands")
async def list_brands(db=Depends(get_db)):
    overrides = {b.name: b.status for b in db.execute(select(PartnerBrand)).scalars()}
    return {"brands": partner_registry.list_brands(CATALOG, overrides)}


@router.get("/vendors/geocode")
async def geocode_area(q: str):
    """Area picker: 'F-7 Islamabad' / 'Gulberg Lahore' -> coordinates (Pakistan only)."""
    try:
        return {"results": vendor_discovery_service.geocode(q)}
    except Exception as e:
        raise HTTPException(502, f"Geocoder unavailable: {e.__class__.__name__}")


@router.get("/vendors/nearby")
async def vendors_nearby(lat: float, lng: float, radius_km: float = 5, sort: str = "best", db=Depends(get_db)):
    """Tailors and boutiques around any point in Pakistan, ranked by closeness, rating, completeness and partner status."""
    if sort not in ("best", "rating", "distance"):
        raise HTTPException(422, "sort must be best, rating or distance.")
    return vendor_discovery_service.nearby(lat, lng, radius_km, sort, _partner_vendors(db))


@router.get("/vendors/photo")
async def vendor_photo(name: str):
    try:
        data, ctype = vendor_discovery_service.photo_bytes(name)
    except Exception:
        raise HTTPException(404, "Photo not available.")
    return Response(content=data, media_type=ctype, headers={"Cache-Control": "public, max-age=86400"})


# from auth import require_admin  # Module 1 role check — administrator only (SEC-7)
def require_admin():
    return True


@router.post("/admin/partner-brand")
async def set_partner_brand(brand: str = Form(...), status: str = Form(...), _=Depends(require_admin), db=Depends(get_db)):
    if status not in ("partner", "listed"):
        raise HTTPException(422, "status must be 'partner' or 'listed'.")
    row = db.get(PartnerBrand, brand) or PartnerBrand(name=brand)
    row.status, row.updated_at = status, datetime.utcnow()
    db.add(row)
    db.commit()
    return {"brand": brand, "status": status}


@router.post("/admin/partner-vendor")
async def add_partner_vendor(name: str = Form(...), lat: float = Form(...), lng: float = Form(...), city: str = Form(...), address: Optional[str] = Form(None),
                             area: Optional[str] = Form(None), phone: Optional[str] = Form(None), whatsapp: Optional[str] = Form(None), website: Optional[str] = Form(None),
                             hours: Optional[str] = Form(None), photo: Optional[str] = Form(None), type: str = Form("Tailor"),
                             _=Depends(require_admin), db=Depends(get_db)):
    v = PartnerVendor(name=name, lat=lat, lng=lng, city=city, address=address, area=area, phone=phone, whatsapp=whatsapp, website=website, hours=hours, photo=photo, type=type)
    db.add(v)
    db.commit()
    return {"id": v.id}


# ------------------------------------------------------------------ wishlist
@router.post("/wishlist/{catalog_id}")
async def toggle_wishlist(catalog_id: int, user_id: str = Depends(get_current_user), db=Depends(get_db)):
    if user_id == "guest":
        raise HTTPException(401, "Please sign up to save looks.")             # guests must register to save
    row = db.execute(select(LookbookItem).where(LookbookItem.user_id == user_id, LookbookItem.catalog_id == catalog_id)).scalar_one_or_none()
    if row:
        db.delete(row)
        db.commit()
        return {"saved": False}
    db.add(LookbookItem(user_id=user_id, catalog_id=catalog_id))
    db.commit()
    return {"saved": True}


@router.get("/wishlist/{user_id}")
async def get_wishlist(user_id: str, db=Depends(get_db)):
    rows = db.execute(select(LookbookItem).where(LookbookItem.user_id == user_id).order_by(LookbookItem.saved_at.desc())).scalars().all()
    return {"items": [CATALOG_BY_ID[r.catalog_id] for r in rows if r.catalog_id in CATALOG_BY_ID]}


@router.get("/profile/{user_id}")
async def get_profile(user_id: str, db=Depends(get_db)):
    p = _profile(db, user_id)
    if not p:
        return {}
    return {c.name: getattr(p, c.name) for c in p.__table__.columns}


# ------------------------------------------------------------------ BO-12
@router.get("/benchmarks")
async def benchmarks():
    import recommendation_evaluation as ev
    return ev.run_release_gate()
