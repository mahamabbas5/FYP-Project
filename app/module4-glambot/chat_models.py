"""
Module 4 — Glam Bot database model.
Owns exactly one table: chat_messages. No other module reads or writes this
table, so changes here (adding a column, changing an index) can't break
Module 3/5/7/8's code even though everyone shares the same Neon database.
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, String, Text, DateTime, JSON , Integer
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import declarative_base

Base = declarative_base()


class ChatMessage(Base):
    __tablename__ = "chat_messages"  # prefix with module name if your team prefers: "m4_chat_messages"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    branch_id = Column(String, nullable=True, index=True)
    user_id = Column(String, nullable=False, index=True)
    thread_id = Column(String, nullable=False, index=True)  # groups messages into separate saved conversations
    role = Column(String, nullable=False)       # "user" | "bot"
    content = Column(Text, nullable=False)
    intent = Column(String, nullable=True)
    routed_module = Column(String, nullable=True)
    engine = Column(String, nullable=True)       # "rule_based" | "llm_powered"
    image_url = Column(String, nullable=True)
    audio_url = Column(String, nullable=True)    # saved voice note (WAV) shown as a playable bubble
    audio_meta = Column(Text, nullable=True)     # JSON: {"seconds": 18.2, "peaks": [..]} for the waveform
    sketch_prompt = Column(Text, nullable=True)  # English prompt used to draw the sketch (hand-off to Module 6)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)


class ChatThread(Base):
    __tablename__ = "chat_threads"

    id = Column(String, primary_key=True)
    user_id = Column(String, nullable=False, index=True)
    title = Column(String, nullable=False, default="New Chat")
    active_branch_id = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, index=True)

class ChatBranch(Base):
    __tablename__ = "chat_branches"

    id = Column(String, primary_key=True)
    user_id = Column(String, nullable=False, index=True)
    thread_id = Column(String, nullable=False, index=True)
    parent_branch_id = Column(String, nullable=True)
    edited_message_id = Column(String, nullable=True)
    version_number = Column(Integer, nullable=False, default=1)
    created_at = Column(DateTime, default=datetime.utcnow)






# --- Migration note for the team ---
# Run this module's migration independently of everyone else's:
#   alembic revision --autogenerate -m "add chat_messages table"
#   alembic upgrade head
# Because this only touches a new table, it cannot conflict with another
# member's migration unless two people add a table with the same name —
# agree on a naming prefix (e.g. m4_, m8_) up front to avoid that collision.
