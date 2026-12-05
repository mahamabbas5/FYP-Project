"""
Module 5 — database models. All tables are m5_-prefixed so they cannot collide with another module's tables in the
shared Neon database.

  m5_style_profiles  — derived Style DNA only: skin tone, undertone, palette, persona, preference, last budget plan
  m5_lookbook_items  — wishlist hearts (registered users only, FR5.6 / FR9.6 / FR12.6)
  m5_consents        — opt-in for face-photo and voice processing (FE-1.6, SEC-2)

SEC-1 / FE-7: only DERIVED values are stored (tone name, palette, persona). The face photo itself is never written.
"""

from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Float, Integer, JSON, String, Text, UniqueConstraint
from sqlalchemy.orm import declarative_base

Base = declarative_base()


class StyleProfile(Base):
    __tablename__ = "m5_style_profiles"

    user_id = Column(String, primary_key=True)
    persona = Column(String, nullable=True)
    persona_desc = Column(String, nullable=True)
    persona_tags = Column(JSON, nullable=True)
    skin_tone_label = Column(String, nullable=True)        # fair_rosy ... deep_espresso
    skin_tone_name = Column(String, nullable=True)         # "Warm Sand" (mockup M7 / M14)
    fitzpatrick_type = Column(String, nullable=True)
    undertone = Column(String, nullable=True)
    skin_tone_confidence = Column(Float, nullable=True)
    skin_tone_method = Column(String, nullable=True)       # "cnn" | "ita_fallback"
    recommended_colors = Column(JSON, nullable=True)
    avoid_colors = Column(JSON, nullable=True)
    style_preference = Column(String, default="both")      # "eastern" | "western" | "both"
    last_budget_plan = Column(JSON, nullable=True)
    manual_override = Column(Boolean, default=False)       # FR14.3 — a manual edit replaces the AI value until the next analysis
    updated_at = Column(DateTime, default=datetime.utcnow)


class LookbookItem(Base):
    __tablename__ = "m5_lookbook_items"
    __table_args__ = (UniqueConstraint("user_id", "catalog_id", name="uq_m5_wishlist"),)

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(String, nullable=False, index=True)
    catalog_id = Column(Integer, nullable=False)
    saved_at = Column(DateTime, default=datetime.utcnow)


class Consent(Base):
    __tablename__ = "m5_consents"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(String, nullable=False, index=True)
    scope = Column(String, nullable=False)                 # "face_photo" | "voice"
    granted = Column(Boolean, nullable=False, default=False)
    granted_at = Column(DateTime, nullable=True)
    withdrawn_at = Column(DateTime, nullable=True)

class PartnerBrand(Base):
    """Administrator decision per brand: 'partner' (collaborating, verified) or 'listed' (public data only). FR15.10."""
    __tablename__ = "m5_partner_brands"

    name = Column(String, primary_key=True)
    status = Column(String, nullable=False, default="listed")
    updated_at = Column(DateTime, default=datetime.utcnow)


class PartnerVendor(Base):
    """Tailors / boutiques that agreed to partner with FitCheck. They are merged with discovered vendors and always shown verified."""
    __tablename__ = "m5_partner_vendors"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String, nullable=False)
    type = Column(String, default="Tailor")
    address = Column(String)
    area = Column(String)
    city = Column(String, index=True)
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    phone = Column(String)
    whatsapp = Column(String)
    website = Column(String)
    hours = Column(Text)
    photo = Column(String)                      # URL of the shop image the vendor supplied
    trust = Column(Float)                       # FitCheck trust score 0-100 (FE-8.5), computed by Module 8
    specializations = Column(JSON)
    active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)


# alembic revision --autogenerate -m "m5 style profile, wishlist, consents" && alembic upgrade head
