"""
Module 5 — vendor match (FE-5.8, FR5.10).
Ranks tailors / boutiques for an outfit by PROXIMITY (real great-circle distance from the user), SPECIALISATION and TRUST
score. Module 8 owns the live vendor data (GIS, trust scores); `match_vendors` accepts its vendor dicts and falls back to the
seed list below until Module 8 is mounted. Target: NDCG@5 >= 0.80 (FE-5.9).

vendor = {"id","name","area","city","lat","lng","trust"|None,"specializations":[...],"label","source", ...}

SEED_VENDORS are REAL, publicly listed ladies' tailors / stitching centres in the SRS pilot cities (LI-8), taken from public
OLX Pakistan service listings. Their coordinates are AREA-LEVEL (neighbourhood centroid, roughly +-2 km) — replace with exact
OpenStreetMap / Google Places coordinates through Module 8 (SI-8). `trust` is None because a FitCheck trust score (0-100) can
only be earned from delivery / alteration / review data (FE-8.5); unrated vendors are scored with a neutral 60 and shown as "Unrated".
Karachi has no seed entry yet; Islamabad has one — extend through Module 8's onboarding (LI-2).
"""

import math
from typing import Optional

W_PROXIMITY, W_SPECIALIZATION, W_TRUST = 0.40, 0.35, 0.25
MAX_KM = 25.0                # beyond this a vendor gets zero proximity credit
UNRATED_TRUST = 60

CITY_CENTRES = {"Islamabad": (33.6844, 73.0479), "Rawalpindi": (33.5651, 73.0169), "Lahore": (31.5204, 74.3587),
                "Karachi": (24.8607, 67.0011), "Faisalabad": (31.4504, 73.1350)}

LADIES = ["shalwar kameez", "kurta", "dupatta", "maxi", "frock"]
SEED_VENDORS = [
    {"id": 1, "name": "Bismillah Tailors", "label": "Ladies & men's tailoring", "area": "Range Road", "city": "Rawalpindi", "lat": 33.6050, "lng": 73.0700, "trust": None, "specializations": LADIES, "source": "OLX Pakistan listing"},
    {"id": 2, "name": "Muqadas Salai Center", "label": "Stitching centre", "area": "Chaklala", "city": "Rawalpindi", "lat": 33.6090, "lng": 73.0980, "trust": None, "specializations": LADIES, "source": "OLX Pakistan listing"},
    {"id": 3, "name": "Expert Ladies Tailor", "label": "All kinds of ladies dresses", "area": "Peshawar Road", "city": "Rawalpindi", "lat": 33.6000, "lng": 73.0200, "trust": None, "specializations": LADIES + ["gharara", "sharara"], "source": "OLX Pakistan listing"},
    {"id": 4, "name": "Ladies Tailor Service", "label": "Ladies stitching", "area": "Westridge", "city": "Rawalpindi", "lat": 33.6100, "lng": 73.0400, "trust": None, "specializations": LADIES, "source": "OLX Pakistan listing"},
    {"id": 5, "name": "Ladies Dress Alteration Master", "label": "Alterations", "area": "Bahria Town", "city": "Islamabad", "lat": 33.5200, "lng": 73.1100, "trust": None, "specializations": ["alteration"] + LADIES, "source": "OLX Pakistan listing"},
    {"id": 6, "name": "Stitch Couture Ichhra", "label": "Ladies tailoring & stitching", "area": "Ichhra", "city": "Lahore", "lat": 31.5330, "lng": 74.3180, "trust": None, "specializations": LADIES + ["gharara", "sharara"], "source": "OLX Pakistan listing"},
    {"id": 7, "name": "Usman Tailor", "label": "Tailoring", "area": "Singhpura", "city": "Lahore", "lat": 31.5560, "lng": 74.3900, "trust": None, "specializations": LADIES, "source": "OLX Pakistan listing"},
    {"id": 8, "name": "Ladies Tailor (Prem Nagar)", "label": "Simple suits from Rs 650", "area": "Prem Nagar", "city": "Lahore", "lat": 31.5330, "lng": 74.3450, "trust": None, "specializations": LADIES, "source": "OLX Pakistan listing", "price_from": 650},
    {"id": 9, "name": "Expert Ladies Tailor (Queens Road)", "label": "Ladies stitching", "area": "Queens Road", "city": "Lahore", "lat": 31.5560, "lng": 74.3300, "trust": None, "specializations": LADIES, "source": "OLX Pakistan listing"},
    {"id": 10, "name": "City Style Ladies Tailor", "label": "Ladies tailoring", "area": "Jinnah Colony", "city": "Faisalabad", "lat": 31.4150, "lng": 73.0850, "trust": None, "specializations": LADIES, "source": "OLX Pakistan listing"},
]
RELATED = {"gharara": {"sharara", "lehenga"}, "sharara": {"gharara", "lehenga"}, "lehenga": {"gharara", "sharara"}, "saree": {"gown"}, "gown": {"frock", "saree"},
           "frock": {"gown", "maxi"}, "maxi": {"frock", "kurta"}, "kurta": {"shalwar kameez", "maxi"}, "shalwar kameez": {"kurta"},
           "bridal wear": {"gharara", "sharara", "lehenga"}, "formal wear": {"gharara", "sharara", "gown"}, "dupatta": {"shalwar kameez"}}


def haversine_km(lat1, lng1, lat2, lng2) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lng2 - lng1) / 2) ** 2
    return 2 * 6371.0 * math.asin(math.sqrt(a))


def distance_km(vendor: dict, user_loc: Optional[tuple] = None, city: str = "Islamabad") -> float:
    """FR10.4 — device location when permitted; otherwise the profile city's centre."""
    here = user_loc or CITY_CENTRES.get(city, CITY_CENTRES["Islamabad"])
    if vendor.get("lat") is not None:
        return haversine_km(here[0], here[1], vendor["lat"], vendor["lng"])
    return vendor.get("distance_km", MAX_KM)            # Module 8 may supply a pre-computed distance


def vendor_score(v: dict, item: dict, dist: float) -> float:
    prox = max(0.0, 1 - dist / MAX_KM)
    specs = set(v["specializations"])
    cat = item["category"]
    spec = 1.0 if cat in specs else 0.55 if specs & RELATED.get(cat, set()) else 0.15
    if "bridal" in item.get("tags", []) and "bridal" in specs:
        spec = 1.0
    trust = v["trust"] if v.get("trust") is not None else UNRATED_TRUST
    return W_PROXIMITY * prox + W_SPECIALIZATION * spec + W_TRUST * (trust / 100)


def match_vendors(item: dict, vendors: Optional[list] = None, top_n: int = 3, user_loc: Optional[tuple] = None, city: str = "Islamabad") -> list:
    vendors = vendors or SEED_VENDORS
    scored = []
    for v in vendors:
        d = distance_km(v, user_loc, city)
        s = vendor_score(v, item, d)
        scored.append({**v, "distance_km": round(d, 1), "score": round(s, 3), "score_percent": int(round(s * 100))})
    near = [v for v in scored if v["distance_km"] <= MAX_KM]             # "nearby" only — a vendor 260 km away is not a match
    pool = near if near else sorted(scored, key=lambda x: x["distance_km"])[:top_n]      # nothing nearby: show the closest ones, flagged
    for v in pool:
        v["far"] = v["distance_km"] > MAX_KM
    return sorted(pool, key=lambda x: x["score"], reverse=True)[:top_n]


# Quick-pick neighbourhoods for the area selector (geocoded live, so no coordinates are hard-coded). Users can also type ANY area.
POPULAR_AREAS = {
    "Islamabad": ["F-6 Super Market", "F-7 Jinnah Super", "F-8", "G-9", "G-11", "I-8", "Blue Area", "Bahria Town", "DHA Phase 2", "Saidpur"],
    "Rawalpindi": ["Saddar", "Raja Bazaar", "Commercial Market", "Satellite Town", "Chaklala Scheme", "Bahria Town", "Westridge", "Peshawar Road"],
    "Lahore": ["Gulberg", "Liberty Market", "DHA Phase 5", "Johar Town", "Model Town", "Anarkali", "Ichhra", "Packages Mall", "Shahdara"],
    "Karachi": ["Clifton", "DHA Phase 6", "Gulshan-e-Iqbal", "Saddar", "North Nazimabad", "Tariq Road", "Bahadurabad", "Gulistan-e-Johar"],
    "Faisalabad": ["D Ground", "Jinnah Colony", "Susan Road", "Peoples Colony", "Satiana Road", "Millat Chowk"],
}
