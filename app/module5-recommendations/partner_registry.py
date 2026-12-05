"""
Module 5 — brand & vendor PARTNER registry (data-driven, nothing hard-coded in the UI).

Two tiers, as in the project plan:
  * "partner"  — brands / tailors that agreed to collaborate: verified badge, product feed or priority placement, trust score.
  * "listed"   — publicly listed brands / businesses shown from open data so users still see the whole market.
Status is edited by an administrator (Module 15 -> FR15.10 "add, edit, verify, deactivate"), never in code:
    POST /api/recommendations/admin/partner-brand   {brand, status}
    POST /api/recommendations/admin/partner-vendor  {...vendor fields...}
The registry below is only the DEFAULT SEED (public brand names + official websites). Every brand starts as "listed" —
set the real collaborators to "partner" through the admin endpoint or by editing PARTNER_STATUS_OVERRIDES.
Verify each website before launch.
"""

from typing import Optional

# name, official site (used for the logo via the site's favicon and for "Visit site"), short description
SEED_BRANDS = [
    ("Khaadi", "khaadi.com", "Lawn, unstitched, pret and festive wear"),
    ("Sapphire", "pk.sapphireonline.pk", "Pret, unstitched, western and accessories"),
    ("Maria B", "mariab.pk", "Lawn, pret, formal and bridal couture"),
    ("Sana Safinaz", "sanasafinaz.com", "Luxury lawn, formals and bridal"),
    ("Gul Ahmed", "gulahmedshop.com", "Lawn, chiffon, khaddar and ideas pret"),
    ("Alkaram Studio", "alkaramstudio.com", "Lawn, formal and ready to wear"),
    ("Nishat Linen", "nishatlinen.com", "Unstitched, pret and home"),
    ("Edenrobe", "edenrobe.com", "Pret, unstitched and western"),
    ("Limelight", "limelight.pk", "Pret, western and modest wear"),
    ("Bonanza Satrangi", "bonanzasatrangi.com", "Unstitched and festive wear"),
    ("Zara Shahjahan", "zarashahjahan.com", "Luxury lawn and formals"),
    ("J.", "junaidjamshed.com", "Pret, unstitched, fragrance"),
    ("Beechtree", "beechtree.pk", "Lawn, pret and festive wear"),
    ("Cross Stitch", "crossstitch.pk", "Unstitched and pret"),
    ("Asim Jofa", "asimjofa.com", "Luxury lawn and formals"),
    ("Laam", "laam.com", "Marketplace of independent boutiques (formal, bridal)"),
]
# Administrator decisions; "partner" shows the Partner badge and boosts ranking. Left empty on purpose — it is YOUR partner list.
PARTNER_STATUS_OVERRIDES: dict = {}


def list_brands(catalog: list, db_overrides: Optional[dict] = None) -> list:
    """Registry merged with admin overrides and product counts from the live catalogue; partners first."""
    overrides = {**PARTNER_STATUS_OVERRIDES, **(db_overrides or {})}
    counts = {}
    for it in catalog:
        counts[it["brand"]] = counts.get(it["brand"], 0) + 1
    seen, rows = set(), []
    for name, site, desc in SEED_BRANDS:
        rows.append({"name": name, "site": site, "description": desc, "status": overrides.get(name, "listed"), "products": counts.get(name, 0)})
        seen.add(name)
    for name, n in counts.items():                       # brands that appear in the catalogue feed but not in the seed
        if name not in seen:
            rows.append({"name": name, "site": None, "description": "", "status": overrides.get(name, "listed"), "products": n})
    rows.sort(key=lambda r: (r["status"] != "partner", -r["products"], r["name"]))
    return rows
