"""
Module 4 — Glam Bot FastAPI router.
Mount this into the shared app with: app.include_router(chat_router)
Every route lives under /api/chat — no other module should register routes
under that prefix, so there's no path collision risk with teammates' routers.

Conversations are grouped into threads (like ChatGPT's chat history): each
user can have many saved threads, switch between them, and start a new one
without losing older conversations.
"""

import os
import uuid
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, UploadFile, File, Form, HTTPException
from sqlalchemy import create_engine, select, delete, text
from sqlalchemy.orm import sessionmaker

from chat_models import ChatMessage, ChatThread , ChatBranch
import intent_router_llm

# --- shared pieces the whole team uses — import, don't redefine ---
# from auth import get_current_user   # verifies the Firebase ID token, returns uid
# Using a placeholder here so this file runs standalone for testing;
# swap in the real shared dependency when merging into the team backend.
def get_current_user(user_id: str = Form(...)) -> str:
    return user_id

router = APIRouter(prefix="/api/chat", tags=["glam_bot"])

# Neon connection string comes from a shared .env — same variable name
# everyone's router should use, so nobody accidentally points at a different DB.
engine = create_engine(os.environ["DATABASE_URL"])
SessionLocal = sessionmaker(bind=engine)



with engine.begin() as conn:
    conn.execute(text("""
        CREATE TABLE IF NOT EXISTS chat_branches (
            id VARCHAR PRIMARY KEY,
            user_id VARCHAR NOT NULL,
            thread_id VARCHAR NOT NULL,
            parent_branch_id VARCHAR,
            edited_message_id VARCHAR,
            version_number INTEGER NOT NULL DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """))

    conn.execute(text("""
        ALTER TABLE chat_messages
        ADD COLUMN IF NOT EXISTS branch_id VARCHAR
    """))

    conn.execute(text("""
        ALTER TABLE chat_threads
        ADD COLUMN IF NOT EXISTS active_branch_id VARCHAR
    """))

        # Create a default branch for older conversations
    conn.execute(text("""
        INSERT INTO chat_branches (
            id, user_id, thread_id, version_number
        )
        SELECT
            gen_random_uuid()::text,
            t.user_id,
            t.id,
            1
        FROM chat_threads t
        WHERE NOT EXISTS (
            SELECT 1
            FROM chat_branches b
            WHERE b.thread_id = t.id
        )
    """))

    # Set the first branch as active for older conversations
    conn.execute(text("""
        UPDATE chat_threads t
        SET active_branch_id = (
            SELECT b.id
            FROM chat_branches b
            WHERE b.thread_id = t.id
            ORDER BY b.created_at ASC
            LIMIT 1
        )
        WHERE t.active_branch_id IS NULL
    """))

    # Link existing messages to their conversation's active branch
    conn.execute(text("""
        UPDATE chat_messages m
        SET branch_id = t.active_branch_id
        FROM chat_threads t
        WHERE m.thread_id = t.id
          AND m.branch_id IS NULL
          AND t.active_branch_id IS NOT NULL
    """))

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


GREETING = "Hi, I'm Glam Bot! Ask me about outfits, sketches, tailors, hijab styling, or your budget."


def build_context(db, user_id: str, thread_id: str, branch_id: str = None) -> dict:
    query = select(ChatMessage).where(
        ChatMessage.user_id == user_id,
        ChatMessage.thread_id == thread_id
    )

    if branch_id:
        query = query.where(ChatMessage.branch_id == branch_id)

    recent = db.execute(
        query.order_by(ChatMessage.created_at.desc()).limit(5)
    ).scalars().all()

    context = {
        "last_intent": None,
        "last_garment": None,
        "last_color": None,
        "last_fabric": None
    }

    for message in reversed(recent):
        if message.intent:
            context["last_intent"] = message.intent

    return context



@router.get("/threads/{user_id}")
async def list_threads(user_id: str, db=Depends(get_db)):
    """Returns every saved conversation for this user, most recently active first —
    this is what populates the 'New Chat' / conversation-picker UI."""
    threads = db.execute(
        select(ChatThread).where(ChatThread.user_id == user_id)
        .order_by(ChatThread.updated_at.desc())
    ).scalars().all()
    return [
        {
            "id": t.id,
            "title": t.title,
            "createdAt": t.created_at.isoformat(),
            "updatedAt": t.updated_at.isoformat()
        }
        for t in threads
    ]

@router.delete("/threads/{user_id}/{thread_id}")
async def delete_thread(user_id: str, thread_id: str, db=Depends(get_db)):
    thread = db.execute(
        select(ChatThread).where(
            ChatThread.id == thread_id,
            ChatThread.user_id == user_id
        )
    ).scalar_one_or_none()

    if not thread:
        raise HTTPException(status_code=404, detail="Conversation not found")

    # Delete messages belonging to this user's conversation first
    db.execute(
        delete(ChatMessage).where(
            ChatMessage.thread_id == thread_id,
            ChatMessage.user_id == user_id
        )
    )

    db.delete(thread)
    db.commit()

    return {"message": "Conversation deleted successfully", "id": thread_id}


@router.post("/threads")
async def create_thread(user_id: str = Depends(get_current_user), db=Depends(get_db)):
    """Starts a fresh conversation and seeds it with the greeting message,
    so the new thread isn't empty when the user opens it."""
    thread = ChatThread(
        id=str(uuid.uuid4()),
        user_id=user_id,
        title="New Chat",
        active_branch_id=None
    )
    branch = ChatBranch(
        id=str(uuid.uuid4()),
        user_id=user_id,
        thread_id=thread.id,
        version_number=1
    )
    thread.active_branch_id = branch.id
    db.add(thread)
    db.add(branch)
    db.add(ChatMessage(user_id=user_id, thread_id=thread.id, branch_id=branch.id, role="bot", content=GREETING, intent="greeting"))
    db.commit()
    return {"id": thread.id, "title": thread.title, "greeting": GREETING}

@router.post("/message")
async def send_message(
    text: str = Form(...),
    thread_id: str = Form(...),
    variant: str = Form("rule"),
    user_id: str = Depends(get_current_user),
    db=Depends(get_db),
):
    thread = db.execute(
        select(ChatThread).where(
            ChatThread.id == thread_id,
            ChatThread.user_id == user_id
        )
    ).scalar_one_or_none()

    if not thread:
        raise HTTPException(status_code=404, detail="Conversation not found")

    branch_id = thread.active_branch_id

    if not branch_id:
        raise HTTPException(
            status_code=400,
            detail="No active conversation version"
        )

    context = build_context(db, user_id, thread_id, branch_id)

    # Save the user's message and capture its database ID
    user_message = ChatMessage(
        user_id=user_id,
        thread_id=thread_id,
        branch_id=branch_id,
        role="user",
        content=text
    )
    db.add(user_message)
    db.flush()

    user_message_id = str(user_message.id)

    # Update the conversation title
    if thread.title == "New Chat":
        thread.title = text[:32] + ("…" if len(text) > 32 else "")

    thread.updated_at = datetime.utcnow()

    # Generate the bot response
    result = intent_router_llm.process_message(text, context)


    # Save the bot response for BOTH engines
    bot_message = ChatMessage(
        user_id=user_id,
        thread_id=thread_id,
        branch_id=branch_id,
        role="bot",
        content=result.reply,
        intent=result.intent,
        routed_module=result.module,
        engine=result.engine,
    )
    db.add(bot_message)
    db.flush()

    bot_message_id = str(bot_message.id)

    db.commit()

    return {
        "user_message_id": user_message_id,
        "bot_message_id": bot_message_id,
        "reply": result.reply,
        "intent": result.intent,
        "routed_module": result.module,
        "engine": result.engine,
    }

@router.get("/versions/{user_id}/{thread_id}")
async def get_versions(
    user_id: str,
    thread_id: str,
    db=Depends(get_db)
):
    thread = db.execute(
        select(ChatThread).where(
            ChatThread.id == thread_id,
            ChatThread.user_id == user_id
        )
    ).scalar_one_or_none()

    if not thread:
        raise HTTPException(status_code=404, detail="Conversation not found")

    branches = db.execute(
        select(ChatBranch).where(
            ChatBranch.thread_id == thread_id,
            ChatBranch.user_id == user_id
        ).order_by(ChatBranch.version_number.asc())
    ).scalars().all()

    return {
        "active_branch_id": thread.active_branch_id,
        "versions": [
            {
                "id": branch.id,
                "version_number": branch.version_number,
                "edited_message_id": branch.edited_message_id,
                "parent_branch_id": branch.parent_branch_id,
                "created_at": branch.created_at.isoformat()
            }
            for branch in branches
        ]
    }

@router.post("/versions/switch")
async def switch_version(
    thread_id: str = Form(...),
    branch_id: str = Form(...),
    user_id: str = Depends(get_current_user),
    db=Depends(get_db)
):
    thread = db.execute(
        select(ChatThread).where(
            ChatThread.id == thread_id,
            ChatThread.user_id == user_id
        )
    ).scalar_one_or_none()

    if not thread:
        raise HTTPException(status_code=404, detail="Conversation not found")

    branch = db.execute(
        select(ChatBranch).where(
            ChatBranch.id == branch_id,
            ChatBranch.thread_id == thread_id,
            ChatBranch.user_id == user_id
        )
    ).scalar_one_or_none()

    if not branch:
        raise HTTPException(status_code=404, detail="Version not found")

    thread.active_branch_id = branch.id
    thread.updated_at = datetime.utcnow()
    db.commit()

    return {
        "message": "Version switched successfully",
        "active_branch_id": branch.id,
        "version_number": branch.version_number
    }

@router.post("/voice")
async def send_voice(
    thread_id: str = Form(...),
    variant: str = Form("rule"),
    user_id: str = Depends(get_current_user),
    audio: UploadFile = File(...),
    db=Depends(get_db),
):
    """Transcribe uploaded audio using OpenAI, then reuse the text pipeline."""

    import os
    from openai import OpenAI

    api_key = os.getenv("OPENAI_API_KEY")

    if not api_key or api_key == "your-openai-key":
        raise HTTPException(
            status_code=500,
            detail="A valid OPENAI_API_KEY is required in the .env file."
        )

    client = OpenAI(api_key=api_key)

    audio_bytes = await audio.read()

    import io
    audio_file = io.BytesIO(audio_bytes)
    audio_file.name = audio.filename or "recording.ogg"

    transcription = client.audio.transcriptions.create(
        model="gpt-4o-mini-transcribe",
        file=audio_file,
    )

    text = transcription.text

    context = build_context(db, user_id, thread_id)

    db.add(ChatMessage(
        user_id=user_id,
        thread_id=thread_id,
        role="user",
        content=text
    ))
    db.commit()

    result = (
        intent_router_llm if variant == "llm"
        else intent_router_rulebased
    ).process_message(text, context)

    db.add(ChatMessage(
        user_id=user_id,
        thread_id=thread_id,
        role="bot",
        content=result.reply,
        intent=result.intent,
        routed_module=result.module,
        engine=result.engine,
    ))
    db.commit()

    return {
        "transcribed_text": text,
        "reply": result.reply,
        "intent": result.intent,
        "routed_module": result.module
    }


@router.post("/edit")
async def edit_message(
    message_id: str = Form(...),
    new_text: str = Form(...),
    thread_id: str = Form(...),
    user_id: str = Depends(get_current_user),
    db=Depends(get_db),
):
    thread = db.execute(
        select(ChatThread).where(
            ChatThread.id == thread_id,
            ChatThread.user_id == user_id
        )
    ).scalar_one_or_none()

    if not thread:
        raise HTTPException(status_code=404, detail="Conversation not found")

    original = db.execute(
        select(ChatMessage).where(
            ChatMessage.id == message_id,
            ChatMessage.thread_id == thread_id,
            ChatMessage.user_id == user_id,
            ChatMessage.branch_id == thread.active_branch_id,
            ChatMessage.role == "user"
        )
    ).scalar_one_or_none()

    if not original:
        raise HTTPException(status_code=404, detail="Original prompt not found")

    if not new_text.strip():
        raise HTTPException(status_code=400, detail="Edited message cannot be empty")

    old_branch = thread.active_branch_id

    # Find the next version number
    versions = db.execute(
        select(ChatBranch).where(
            ChatBranch.thread_id == thread_id
        )
    ).scalars().all()

    next_version = max((b.version_number for b in versions), default=1) + 1

    new_branch = ChatBranch(
        id=str(uuid.uuid4()),
        user_id=user_id,
        thread_id=thread_id,
        parent_branch_id=old_branch,
        edited_message_id=message_id,
        version_number=next_version
    )
    db.add(new_branch)
    db.flush()

    # Copy all messages before the edited prompt into the new branch
    earlier_messages = db.execute(
        select(ChatMessage).where(
            ChatMessage.thread_id == thread_id,
            ChatMessage.user_id == user_id,
            ChatMessage.branch_id == old_branch,
            ChatMessage.created_at < original.created_at
        ).order_by(ChatMessage.created_at.asc())
    ).scalars().all()

    for message in earlier_messages:
        db.add(ChatMessage(
            user_id=user_id,
            thread_id=thread_id,
            branch_id=new_branch.id,
            role=message.role,
            content=message.content,
            intent=message.intent,
            routed_module=message.routed_module,
            engine=message.engine,
            image_url=message.image_url,
            created_at=message.created_at
        ))

    # Save the replacement prompt in the new branch
    edited = ChatMessage(
        user_id=user_id,
        thread_id=thread_id,
        branch_id=new_branch.id,
        role="user",
        content=new_text.strip()
    )
    db.add(edited)

    # Switch this thread to the new branch
    thread.active_branch_id = new_branch.id
    thread.updated_at = datetime.utcnow()

    db.commit()

    # Generate a fresh reply for the edited prompt
    context = build_context(db, user_id, thread_id, new_branch.id)

    if thread.active_branch_id != new_branch.id:
        raise HTTPException(status_code=500, detail="Branch switch failed")

    result = intent_router_rulebased.process_message(new_text.strip(), context)

    bot_message = ChatMessage(
        user_id=user_id,
        thread_id=thread_id,
        branch_id=new_branch.id,
        role="bot",
        content=result.reply,
        intent=result.intent,
        routed_module=result.module,
        engine=result.engine
    )
    db.add(bot_message)
    db.commit()

    return {
        "branch_id": new_branch.id,
        "version_number": new_branch.version_number,
        "edited_message_id": str(edited.id),
        "reply": result.reply,
        "intent": result.intent,
        "routed_module": result.module,
        "engine": result.engine
    }

@router.get("/history/{user_id}/{thread_id}")
async def get_history(
    user_id: str,
    thread_id: str,
    limit: int = 200,
    db=Depends(get_db)
):
    thread = db.execute(
        select(ChatThread).where(
            ChatThread.id == thread_id,
            ChatThread.user_id == user_id
        )
    ).scalar_one_or_none()

    if not thread:
        raise HTTPException(status_code=404, detail="Conversation not found")

    rows = db.execute(
        select(ChatMessage).where(
            ChatMessage.user_id == user_id,
            ChatMessage.thread_id == thread_id,
            ChatMessage.branch_id == thread.active_branch_id
        )
        .order_by(ChatMessage.created_at.asc())
        .limit(limit)
    ).scalars().all()

    return [
        {
            "id": str(r.id),
            "role": r.role,
            "content": r.content,
            "intent": r.intent,
            "module": r.routed_module,
            "engine": r.engine,
            "created_at": r.created_at.isoformat()
        }
        for r in rows
    ]
