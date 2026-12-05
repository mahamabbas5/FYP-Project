"""
Module 5 — nationwide tailor / boutique discovery (FE-5.8, SI-8, LI-2, FR10.1 – FR10.6).

Instead of a hand-typed list, vendors are DISCOVERED for any point in Pakistan from three sources and merged:
  1. FitCheck partner vendors   (admin-onboarded, verified, own trust score)            -> partner_vendors argument
  2. Google Places API (New)    ratings, review counts, phone, address, hours, photos    -> needs GOOGLE_PLACES_API_KEY
  3. OpenStreetMap (Overpass)   free, no key: shops tagged tailor / boutique / fabric    -> always available
Area search uses Nominatim (OpenStreetMap geocoder) so a user can type "F-7 Islamabad" or "Gulberg Lahore".
Results are cached (default 10 min) to respect the free services' usage policies. Set NOMINATIM_USER_AGENT to an address
that identifies your app (required by the Nominatim policy); for production traffic run your own Overpass/Nominatim or use
the Google key. Google Places data must not be stored beyond the terms (place_id may be kept) — this module only caches briefly.

Canonical vendor shape (the UI renders exactly this):
  id, name, type ("Tailor"|"Boutique"|"Fabric shop"), address, area, city, lat, lng, distance_km, phone, whatsapp, website,
  hours (text), open_now (bool|None), rating (0-5|None), reviews (int|None), photo (URL|None), maps_url, source, partner (bool),
  trust (0-100|None), specializations [garment categories]
"""

import math
import os
import re
import time
from typing import Optional

import requests

from vendor_match_service import LADIES, haversine_km

OVERPASS_URL = os.environ.get("OVERPASS_URL", "https://overpass-api.de/api/interpreter")
NOMINATIM_URL = os.environ.get("NOMINATIM_URL", "https://nominatim.openstreetmap.org")
UA = {"User-Agent": os.environ.get("NOMINATIM_USER_AGENT", "FitCheck-FYP/1.0 (set NOMINATIM_USER_AGENT)")}
GOOGLE_KEY = os.environ.get("GOOGLE_PLACES_API_KEY")
CACHE_TTL = int(os.environ.get("VENDOR_CACHE_SECONDS", "600"))
PHOTO_ROUTE = "/api/recommendations/vendors/photo"
_cache: dict = {}


def _cached(key, fn):
    hit = _cache.get(key)
    if hit and hit[0] > time.time():
        return hit[1]
    val = fn()
    _cache[key] = (time.time() + CACHE_TTL, val)
    return val


# ------------------------------------------------------------------ geocoding (area picker)
def geocode(query: str, limit: int = 6) -> list:
    """'F-7 Islamabad' -> [{label, lat, lng}] restricted to Pakistan."""
    def run():
        r = requests.get(f"{NOMINATIM_URL}/search", headers=UA, timeout=10, params={
            "q": query, "format": "jsonv2", "limit": limit, "countrycodes": "pk", "addressdetails": 1, "accept-language": "en"})
        r.raise_for_status()
        return [{"label": x["display_name"], "lat": float(x["lat"]), "lng": float(x["lon"])} for x in r.json()]
    return _cached(("geo", query.lower().strip()), run)


# ------------------------------------------------------------------ OpenStreetMap
_OSM_TYPES = {"tailor": "Tailor", "boutique": "Boutique", "fabric": "Fabric shop", "clothes": "Boutique"}


def _osm_query(lat, lng, radius_m):
    around = f"(around:{radius_m},{lat},{lng})"
    parts = "".join(f'{k}["{tag}"="{val}"]{around};' for k in ("node", "way") for tag, val in
                    (("shop", "tailor"), ("craft", "tailor"), ("shop", "boutique"), ("shop", "fabric")))
    return f"[out:json][timeout:25];({parts});out center tags 150;"


def _osm_vendor(el: dict) -> Optional[dict]:
    tags = el.get("tags", {})
    lat = el.get("lat") or (el.get("center") or {}).get("lat")
    lng = el.get("lon") or (el.get("center") or {}).get("lon")
    if lat is None:
        return None
    kind = _OSM_TYPES.get(tags.get("shop")) or ("Tailor" if tags.get("craft") == "tailor" else "Boutique")
    street = " ".join(x for x in (tags.get("addr:housenumber"), tags.get("addr:street")) if x)
    address = ", ".join(x for x in (street, tags.get("addr:suburb") or tags.get("addr:neighbourhood"), tags.get("addr:city")) if x)
    phone = tags.get("phone") or tags.get("contact:phone") or tags.get("mobile") or tags.get("contact:mobile")
    img = tags.get("image") if str(tags.get("image", "")).startswith("http") else None
    return {"id": f"osm:{el['type']}/{el['id']}", "name": tags.get("name") or tags.get("name:en") or tags.get("operator") or f"{kind} (unnamed)",
            "type": kind, "address": address or None, "area": tags.get("addr:suburb"), "city": tags.get("addr:city"), "lat": lat, "lng": lng,
            "phone": phone, "whatsapp": tags.get("contact:whatsapp"), "website": tags.get("website") or tags.get("contact:website"),
            "hours": tags.get("opening_hours"), "open_now": None, "rating": None, "reviews": None, "photo": img,
            "maps_url": f"https://www.openstreetmap.org/{el['type']}/{el['id']}", "source": "OpenStreetMap contributors", "partner": False, "trust": None,
            "specializations": LADIES if kind != "Boutique" else LADIES + ["gharara", "sharara", "bridal wear", "formal wear", "saree", "gown"]}


def search_osm(lat: float, lng: float, radius_km: float) -> list:
    def run():
        r = requests.post(OVERPASS_URL, data={"data": _osm_query(lat, lng, int(radius_km * 1000))}, headers=UA, timeout=30)
        r.raise_for_status()
        return [v for v in map(_osm_vendor, r.json().get("elements", [])) if v]
    return _cached(("osm", round(lat, 3), round(lng, 3), radius_km), run)


# ------------------------------------------------------------------ Google Places (New)
_G_FIELDS = ("places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.nationalPhoneNumber,"
             "places.internationalPhoneNumber,places.websiteUri,places.regularOpeningHours,places.currentOpeningHours,places.photos,places.googleMapsUri,"
             "places.businessStatus,places.primaryTypeDisplayName")
_G_QUERIES = ("ladies tailor", "boutique", "stitching center")


def search_google(lat: float, lng: float, radius_km: float) -> list:
    if not GOOGLE_KEY:
        return []
    def run():
        out = []
        for q in _G_QUERIES:
            r = requests.post("https://places.googleapis.com/v1/places:searchText", timeout=15,
                              headers={"X-Goog-Api-Key": GOOGLE_KEY, "X-Goog-FieldMask": _G_FIELDS, "Content-Type": "application/json"},
                              json={"textQuery": q, "maxResultCount": 20, "locationBias": {"circle": {"center": {"latitude": lat, "longitude": lng}, "radius": min(50000, radius_km * 1000)}}})
            if r.status_code != 200:
                continue
            for p in r.json().get("places", []):
                if p.get("businessStatus") not in (None, "OPERATIONAL"):
                    continue
                hrs = (p.get("regularOpeningHours") or {}).get("weekdayDescriptions") or []
                photo = (p.get("photos") or [{}])[0].get("name")
                kind = "Boutique" if "boutique" in q else "Tailor"
                out.append({"id": "g:" + p["id"], "name": (p.get("displayName") or {}).get("text", ""), "type": kind, "address": p.get("formattedAddress"), "area": None, "city": None,
                            "lat": p["location"]["latitude"], "lng": p["location"]["longitude"], "phone": p.get("nationalPhoneNumber"), "whatsapp": None,
                            "website": p.get("websiteUri"), "hours": "\n".join(hrs) or None, "open_now": (p.get("currentOpeningHours") or {}).get("openNow"),
                            "rating": p.get("rating"), "reviews": p.get("userRatingCount"), "photo": f"{PHOTO_ROUTE}?name={photo}" if photo else None,
                            "maps_url": p.get("googleMapsUri"), "source": "Google Maps", "partner": False, "trust": None,
                            "specializations": LADIES if kind == "Tailor" else LADIES + ["gharara", "sharara", "bridal wear", "formal wear", "saree", "gown"]})
        return out
    return _cached(("g", round(lat, 3), round(lng, 3), radius_km), run)


def photo_bytes(name: str, max_w: int = 600):
    """Proxy a Google place photo so the API key never reaches the browser. Returns (bytes, content_type)."""
    if not GOOGLE_KEY or not re.fullmatch(r"places/[\w-]+/photos/[\w-]+", name):
        raise ValueError("photo unavailable")
    r = requests.get(f"https://places.googleapis.com/v1/{name}/media", params={"maxWidthPx": max_w, "key": GOOGLE_KEY}, timeout=15)
    r.raise_for_status()
    return r.content, r.headers.get("Content-Type", "image/jpeg")


# ------------------------------------------------------------------ merge + rank
def _norm(name: str) -> str:
    return re.sub(r"[^a-z0-9]", "", name.lower())


def merge(vendors: list) -> list:
    """Same business from two sources (same name within ~100 m): keep the richest record and fill gaps from the other."""
    out = []
    for v in sorted(vendors, key=lambda x: (x.get("rating") is None, not x.get("partner"))):
        twin = next((o for o in out if _norm(o["name"]) == _norm(v["name"]) and haversine_km(o["lat"], o["lng"], v["lat"], v["lng"]) < 0.1), None)
        if twin:
            for k, val in v.items():
                if twin.get(k) in (None, "", []) and val not in (None, "", []):
                    twin[k] = val
            twin["source"] = f'{twin["source"]} + {v["source"]}' if v["source"] not in twin["source"] else twin["source"]
        else:
            out.append(dict(v))
    return out


def completeness(v: dict) -> float:
    return sum(bool(v.get(k)) for k in ("phone", "address", "hours", "website", "photo")) / 5


def rank_score(v: dict, radius_km: float) -> float:
    """best = 40% closeness + 30% rating (Bayesian-smoothed so 5.0 from 2 reviews does not beat 4.7 from 300) + 15% data completeness + 15% partner."""
    prox = max(0.0, 1 - v["distance_km"] / max(radius_km, 1))
    if v.get("rating"):
        n = v.get("reviews") or 0
        rating = ((v["rating"] * n + 3.8 * 10) / (n + 10)) / 5
    elif v.get("trust") is not None:
        rating = v["trust"] / 100
    else:
        rating = 0.5
    return 0.40 * prox + 0.30 * rating + 0.15 * completeness(v) + 0.15 * (1.0 if v.get("partner") else 0.0)


def nearby(lat: float, lng: float, radius_km: float = 5, sort: str = "best", partner_vendors: Optional[list] = None, use_google: bool = True) -> dict:
    """Everything around (lat, lng) within radius_km, anywhere in Pakistan."""
    radius_km = max(0.5, min(float(radius_km), 50))
    errors, found = [], []
    for name, fn in (("google", lambda: search_google(lat, lng, radius_km) if use_google else []), ("osm", lambda: search_osm(lat, lng, radius_km))):
        try:
            found += fn()
        except Exception as e:                      # one source being down must not hide the others
            errors.append(f"{name}: {e.__class__.__name__}")
    found += [dict(v, partner=True, source=v.get("source", "FitCheck partner")) for v in (partner_vendors or [])]
    vendors = merge(found)
    for v in vendors:
        v["distance_km"] = round(haversine_km(lat, lng, v["lat"], v["lng"]), 2)
    vendors = [v for v in vendors if v["distance_km"] <= radius_km]
    for v in vendors:
        v["score"] = round(rank_score(v, radius_km), 4)
    key = {"distance": lambda v: v["distance_km"], "rating": lambda v: (-(v.get("rating") or v.get("trust", 0) / 20 or 0), v["distance_km"])}.get(sort, lambda v: -v["score"])
    vendors.sort(key=key)
    return {"center": {"lat": lat, "lng": lng}, "radius_km": radius_km, "count": len(vendors), "vendors": vendors, "errors": errors,
            "has_ratings": any(v.get("rating") for v in vendors), "sources": {"google": bool(GOOGLE_KEY), "osm": True}}
