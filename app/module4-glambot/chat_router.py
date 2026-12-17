"""
Module 4 — Glam Bot FastAPI router.  Mount with: app.include_router(chat_router)
Every route lives under /api/chat.

Conversations are threads (like ChatGPT history). Editing a message creates a new branch
(version) of the thread, so earlier versions are never lost.

Endpoints
  GET    /threads/{user_id}                       list saved chats
  POST   /threads                                 new chat
  DELETE /threads/{user_id}/{thread_id}           delete a chat
  GET    /history/{user_id}/{thread_id}           messages of the active version
  POST   /message/stream     (text, image?)       send + stream the reply (NDJSON)
  POST   /edit/stream        (message_id, new_text) edit a prompt + stream the new reply
  POST   /transcribe         (audio)              free local Whisper speech-to-text (Urdu/English)
  POST   /message, /edit                          same as above, non-streaming JSON
  GET    /versions/{user_id}/{thread_id}, POST /versions/switch
"""

import base64
import io
import json
import os
import queue
import re
import tempfile
import threading
import time
import uuid
from datetime import datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, UploadFile, File, Form, HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import StreamingResponse
from sqlalchemy import create_engine, select, delete, exists, text as sql_text
from sqlalchemy.orm import sessionmaker

from chat_models import Base, ChatMessage, ChatThread, ChatBranch
import intent_router_llm
import voice_service


# Placeholder auth so this file runs standalone; swap in the team's shared Firebase dependency when merging.
def get_current_user(user_id: str = Form(...)) -> str:
    return user_id


router = APIRouter(prefix="/api/chat", tags=["glam_bot"])

from sqlalchemy.engine import make_url

# Neon gives "postgresql://..."; force the psycopg2 driver (SQLAlchemy 2.1+ would otherwise pick psycopg3).
_RAW_DB_URL = os.environ["DATABASE_URL"]
if _RAW_DB_URL.startswith(("postgresql://", "postgres://")):
    _RAW_DB_URL = "postgresql+psycopg2://" + _RAW_DB_URL.split("://", 1)[1]
_db_url = make_url(_RAW_DB_URL)
# pool_pre_ping + short recycle keep Neon (which suspends idle databases) from dropping connections
engine = create_engine(_RAW_DB_URL, pool_pre_ping=True, pool_recycle=240,
                       connect_args={"connect_timeout": 20})
SessionLocal = sessionmaker(bind=engine)
print(f"[glambot] database: {_db_url.host} / {_db_url.database}")

from media_config import MEDIA_DIR, UPLOAD_DIR, VOICE_DIR
VOICE_URL_RE = re.compile(r"^/media/voice/[0-9a-f]{32}\.[a-z0-9]{2,5}$")

MAX_IMAGE_BYTES = 10 * 1024 * 1024
MAX_AUDIO_BYTES = 15 * 1024 * 1024
MAX_TEXT = 2000

# ------------------------------------------------------------------ one-time schema setup / migration
Base.metadata.create_all(engine)
with engine.begin() as conn:
    conn.execute(sql_text("ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS branch_id VARCHAR"))
    conn.execute(sql_text("ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS image_url VARCHAR"))
    conn.execute(sql_text("ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS sketch_prompt TEXT"))
    conn.execute(sql_text("ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS audio_url VARCHAR"))
    conn.execute(sql_text("ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS audio_meta TEXT"))
    conn.execute(sql_text("ALTER TABLE chat_threads ADD COLUMN IF NOT EXISTS active_branch_id VARCHAR"))
    # Older conversations: give each a default branch and link its messages to it
    conn.execute(sql_text("""
        INSERT INTO chat_branches (id, user_id, thread_id, version_number, created_at)
        SELECT gen_random_uuid()::text, t.user_id, t.id, 1, CURRENT_TIMESTAMP
        FROM chat_threads t
        WHERE NOT EXISTS (SELECT 1 FROM chat_branches b WHERE b.thread_id = t.id)
    """))
    conn.execute(sql_text("""
        UPDATE chat_threads t SET active_branch_id = (
            SELECT b.id FROM chat_branches b WHERE b.thread_id = t.id ORDER BY b.created_at ASC LIMIT 1)
        WHERE t.active_branch_id IS NULL
    """))
    conn.execute(sql_text("""
        UPDATE chat_messages m SET branch_id = t.active_branch_id
        FROM chat_threads t
        WHERE m.thread_id = t.id AND m.branch_id IS NULL AND t.active_branch_id IS NOT NULL
    """))


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


_last_housekeeping = 0.0
GREETING = "Hi, I'm Glam Bot! Ask me about outfits, sketches, tailors, or hijab styling."


# ------------------------------------------------------------------ helpers
def _get_thread(db, user_id, thread_id):
    thread = db.execute(select(ChatThread).where(ChatThread.id == thread_id,
                                                 ChatThread.user_id == user_id)).scalar_one_or_none()
    if not thread:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if not thread.active_branch_id:
        raise HTTPException(status_code=400, detail="No active conversation version")
    return thread


def _branch_rows(db, user_id, thread_id, branch_id, limit=200):
    return db.execute(
        select(ChatMessage).where(ChatMessage.user_id == user_id, ChatMessage.thread_id == thread_id,
                                  ChatMessage.branch_id == branch_id)
        .order_by(ChatMessage.created_at.asc()).limit(limit)
    ).scalars().all()


def _recent_photo_url(rows, window=8):
    for r in reversed(rows[-window:]):
        if r.role == "user" and r.image_url:
            return r.image_url
    return None


def _llm_history(rows):
    """Conversation for the LLM (oldest first) + whether the last bot reply was a sketch."""
    hist, last_sketch = [], False
    for r in rows:
        if r.role == "bot" and r.intent == "greeting":
            continue
        content = r.content or ""
        if r.role == "user" and not content and r.audio_meta:
            content = _meta_transcript(r.audio_meta)          # voice note sent without extra text
        if r.role == "user" and r.image_url:
            content = "[sent a photo] " + content
        hist.append({"role": "assistant" if r.role == "bot" else "user", "content": content})
        if r.role == "bot":
            last_sketch = bool(r.image_url) and r.intent == "sketch"
    return hist[-12:], last_sketch


async def _save_upload(image: Optional[UploadFile]):
    """Resizes the photo to max 1280 px JPEG, saves it, returns (url_path, base64_for_llm)."""
    if image is None or not image.filename:
        return None, None
    raw = await image.read()
    if not raw:
        return None, None
    if len(raw) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Photo must not exceed 10 MB")
    try:
        from PIL import Image, ImageOps
        img = ImageOps.exif_transpose(Image.open(io.BytesIO(raw))).convert("RGB")
        img.thumbnail((1280, 1280))
        buf = io.BytesIO()
        img.save(buf, "JPEG", quality=85)
        data = buf.getvalue()
        small = img.copy()
        small.thumbnail((896, 896))                      # Gemma looks at 896 px images; smaller = faster
        sbuf = io.BytesIO()
        small.save(sbuf, "JPEG", quality=82)
        llm_data = sbuf.getvalue()
    except Exception:
        raise HTTPException(status_code=400, detail="Unsupported image file")
    name = f"{uuid.uuid4().hex}.jpg"
    with open(os.path.join(UPLOAD_DIR, name), "wb") as f:
        f.write(data)
    return f"/media/uploads/{name}", base64.b64encode(llm_data).decode()


def _b64_from_url(url, max_px=896):
    if not url or not url.startswith("/media/"):
        return None
    path = os.path.join(MEDIA_DIR, url[len("/media/"):].replace("/", os.sep))
    try:
        from PIL import Image
        img = Image.open(path).convert("RGB")
        img.thumbnail((max_px, max_px))
        buf = io.BytesIO()
        img.save(buf, "JPEG", quality=82)
        return base64.b64encode(buf.getvalue()).decode()
    except Exception:
        return None


def _transcript_for(audio_url):
    """The server-side transcript of a voice note (saved next to the audio when it was transcribed)."""
    try:
        p = os.path.join(MEDIA_DIR, audio_url[len("/media/"):].replace("/", os.sep))
        with open(os.path.splitext(p)[0] + ".txt", encoding="utf-8") as f:
            return f.read().strip()
    except OSError:
        return ""


def _meta_transcript(audio_meta):
    try:
        return (json.loads(audio_meta or "{}").get("transcript") or "").strip()
    except Exception:
        return ""


def _clean_audio(audio_url, audio_meta):
    """Accept only voice notes this server saved; keep only seconds + waveform peaks from the metadata."""
    audio_url = (audio_url or "").strip()
    if not audio_url or not VOICE_URL_RE.match(audio_url) \
            or not os.path.exists(os.path.join(MEDIA_DIR, audio_url[len("/media/"):])):
        return None, None
    meta = None
    try:
        raw = json.loads(audio_meta or "{}")
        meta = json.dumps({"seconds": round(float(raw.get("seconds", 0)), 1),
                           "peaks": [int(max(0, min(100, x))) for x in (raw.get("peaks") or [])[:64]],
                           "transcript": _transcript_for(audio_url)})     # never taken from the browser
    except Exception:
        meta = None
    return audio_url, meta


def _remove_media(url):
    if url and url.startswith("/media/"):
        path = os.path.join(MEDIA_DIR, url[len("/media/"):].replace("/", os.sep))
        for p in (path, os.path.splitext(path)[0] + ".txt" if url.startswith("/media/voice/") else None):
            if p:
                try:
                    os.remove(p)
                except OSError:
                    pass


def cleanup_orphan_voice(max_age_hours=6):
    """Voice files that were recorded but never sent (removed from the attachment bar) are deleted."""
    try:
        with engine.connect() as c:
            used = {r[0] for r in c.execute(sql_text("SELECT audio_url FROM chat_messages WHERE audio_url IS NOT NULL"))}
        cutoff = time.time() - max_age_hours * 3600
        for name in os.listdir(VOICE_DIR):
            if name.endswith(".txt"):
                continue
            path = os.path.join(VOICE_DIR, name)
            if f"/media/voice/{name}" not in used and os.path.getmtime(path) < cutoff:
                _remove_media(f"/media/voice/{name}")
    except Exception as exc:
        print("[glambot] voice cleanup skipped:", exc)


def _ndjson(obj):
    return json.dumps(obj, ensure_ascii=False) + "\n"


def _save_bot(user_id, thread_id, branch_id, final):
    """Saves the bot reply with its own DB session and returns the 'done' event (or None)."""
    db = SessionLocal()
    try:
        bot = ChatMessage(user_id=user_id, thread_id=thread_id, branch_id=branch_id, role="bot",
                          content=final.get("reply") or "…", intent=final.get("intent"),
                          routed_module=final.get("module"), engine="llm_powered",
                          image_url=final.get("image_url"), sketch_prompt=final.get("sketch_prompt"))
        db.add(bot)
        thread = db.get(ChatThread, thread_id)
        if thread:
            thread.updated_at = datetime.utcnow()
        db.commit()
        return {"type": "done", "bot_message_id": str(bot.id), "reply": bot.content,
                "intent": final.get("intent"), "routed_module": final.get("module"),
                "image_url": final.get("image_url"), "language": final.get("language"),
                "sketch_prompt": final.get("sketch_prompt"),
                "title": thread.title if thread else None, "branch_id": branch_id}
    except Exception as exc:
        db.rollback()
        print("[glambot] could not save bot reply:", exc)
        return None
    finally:
        db.close()


class _Job:
    """One reply being generated. It runs in its own thread, so switching chats, refreshing the page or
    closing the browser does not interrupt it. Only the Stop button (or a server restart) does."""
    def __init__(self, user_id, thread_id, branch_id):
        self.user_id, self.thread_id, self.branch_id = user_id, thread_id, branch_id
        self.q = queue.Queue()
        self.cancel = threading.Event()
        self.done = threading.Event()
        self.lang = "en"
        self.partial = ""
        self._lock = threading.Lock()
        self._finished = False

    def claim(self):
        """Only one of (worker, Stop endpoint) gets to save the final reply."""
        with self._lock:
            if self._finished:
                return False
            self._finished = True
            return True

    def finish(self, final):
        done = _save_bot(self.user_id, self.thread_id, self.branch_id, final)
        with _JOBS_LOCK:
            if _JOBS.get((self.user_id, self.thread_id)) is self:
                _JOBS.pop((self.user_id, self.thread_id), None)
        if done:
            self.q.put(_ndjson(done))
        self.q.put(None)
        self.done.set()


_JOBS = {}
_JOBS_LOCK = threading.Lock()


def _run_job(job, key, text, image_b64, ui_lang, history, last_sketch, ref_b64):
    final = None
    try:
        for ev in intent_router_llm.respond_stream(text, history, image_b64, ui_lang, last_sketch, ref_b64,
                                                   should_stop=job.cancel.is_set):
            if job._finished:                       # Stop already finished this reply; drop late output
                return
            if ev["type"] == "final":
                final = ev
                continue
            if ev["type"] == "lang":
                job.lang = ev["language"]
            elif ev["type"] == "token":
                job.partial += ev["text"]
            elif ev["type"] == "replace":
                job.partial = ev["text"]
            job.q.put(_ndjson(ev))
    except Exception:
        import traceback; traceback.print_exc()
        job.q.put(_ndjson({"type": "error", "message": "Something went wrong while generating the reply."}))
    if job.claim():
        job.finish(final or {"reply": job.partial.strip(), "intent": "general"})


def _reply_events(*, user_id, thread_id, branch_id, text, image_b64, ui_lang, history, last_sketch, first_event,
                  ref_b64=None):
    """Starts the reply job and streams its events (NDJSON) to the browser."""
    key = (user_id, thread_id)
    job = _Job(user_id, thread_id, branch_id)
    with _JOBS_LOCK:
        _JOBS[key] = job
    threading.Thread(target=_run_job, daemon=True,
                     args=(job, key, text, image_b64, ui_lang, history, last_sketch, ref_b64)).start()
    yield _ndjson(first_event)
    while True:
        item = job.q.get()
        if item is None:
            break
        yield item


def _streaming(gen):
    return StreamingResponse(gen, media_type="application/x-ndjson",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


def _collect(gen):
    """Turns the event stream into one JSON object (for the non-streaming endpoints)."""
    out = {"reply": ""}
    for line in gen:
        ev = json.loads(line)
        if ev["type"] == "meta":
            out.update({k: v for k, v in ev.items() if k != "type"})
        elif ev["type"] == "done":
            out.update({k: v for k, v in ev.items() if k != "type"})
    out["engine"] = "llm_powered"
    return out


# ------------------------------------------------------------------ threads
@router.get("/threads/{user_id}")
async def list_threads(user_id: str, db=Depends(get_db)):
    """Saved chats, newest first. Chats where the user never wrote anything are hidden,
    and ones older than 10 minutes are deleted (they were opened but never used)."""
    has_user_msg = exists().where(ChatMessage.thread_id == ChatThread.id, ChatMessage.role == "user")
    global _last_housekeeping
    if time.time() - _last_housekeeping > 600:          # tidy up at most every 10 minutes (saves a database trip)
        _last_housekeeping = time.time()
        empty = db.execute(select(ChatThread.id).where(
            ChatThread.user_id == user_id, ~has_user_msg,
            ChatThread.created_at < datetime.utcnow() - timedelta(minutes=10))).scalars().all()
        if empty:
            db.execute(delete(ChatMessage).where(ChatMessage.thread_id.in_(empty)))
            db.execute(delete(ChatBranch).where(ChatBranch.thread_id.in_(empty)))
            db.execute(delete(ChatThread).where(ChatThread.id.in_(empty)))
            db.commit()
    threads = db.execute(select(ChatThread).where(ChatThread.user_id == user_id, has_user_msg)
                         .order_by(ChatThread.updated_at.desc())).scalars().all()
    return [{"id": t.id, "title": t.title, "createdAt": t.created_at.isoformat(),
             "updatedAt": t.updated_at.isoformat()} for t in threads]


@router.post("/threads")
async def create_thread(user_id: str = Depends(get_current_user), db=Depends(get_db)):
    thread = ChatThread(id=str(uuid.uuid4()), user_id=user_id, title="New Chat")
    branch = ChatBranch(id=str(uuid.uuid4()), user_id=user_id, thread_id=thread.id, version_number=1)
    thread.active_branch_id = branch.id
    db.add_all([thread, branch,
                ChatMessage(user_id=user_id, thread_id=thread.id, branch_id=branch.id, role="bot",
                            content=GREETING, intent="greeting")])
    db.commit()
    return {"id": thread.id, "title": thread.title, "greeting": GREETING}


@router.delete("/threads/{user_id}/{thread_id}")
async def delete_thread(user_id: str, thread_id: str, db=Depends(get_db)):
    thread = db.execute(select(ChatThread).where(ChatThread.id == thread_id,
                                                 ChatThread.user_id == user_id)).scalar_one_or_none()
    if not thread:
        raise HTTPException(status_code=404, detail="Conversation not found")
    rows = db.execute(select(ChatMessage.image_url, ChatMessage.audio_url).where(
        ChatMessage.thread_id == thread_id, ChatMessage.user_id == user_id)).all()
    db.execute(delete(ChatMessage).where(ChatMessage.thread_id == thread_id, ChatMessage.user_id == user_id))
    db.execute(delete(ChatBranch).where(ChatBranch.thread_id == thread_id, ChatBranch.user_id == user_id))
    db.delete(thread)
    db.commit()
    for img_url, aud_url in rows:            # remove the chat's photos, sketches and voice notes from disk
        _remove_media(img_url)
        _remove_media(aud_url)
    return {"message": "Conversation deleted successfully", "id": thread_id}


@router.get("/history/{user_id}/{thread_id}")
async def get_history(user_id: str, thread_id: str, limit: int = 200, db=Depends(get_db)):
    active = select(ChatThread.active_branch_id).where(
        ChatThread.id == thread_id, ChatThread.user_id == user_id).scalar_subquery()
    rows = db.execute(
        select(ChatMessage).where(ChatMessage.user_id == user_id, ChatMessage.thread_id == thread_id,
                                  ChatMessage.branch_id == active)
        .order_by(ChatMessage.created_at.asc()).limit(limit)).scalars().all()
    if not rows:
        _get_thread(db, user_id, thread_id)            # 404 if the chat does not exist
    return [{"id": str(r.id), "role": r.role, "content": r.content, "intent": r.intent,
             "module": r.routed_module, "engine": r.engine, "image_url": r.image_url,
             "sketch_prompt": r.sketch_prompt, "audio_url": r.audio_url,
             "audio_meta": json.loads(r.audio_meta) if r.audio_meta else None,
             "created_at": r.created_at.isoformat()} for r in rows]


# ------------------------------------------------------------------ send a message
async def _prepare_message(text, thread_id, language, user_id, image, audio_url="", audio_meta=""):
    text = (text or "").strip()[:MAX_TEXT]
    image_url, image_b64 = await _save_upload(image)
    audio_url, audio_meta = _clean_audio(audio_url, audio_meta)
    if not text and not image_url and not audio_url:
        raise HTTPException(status_code=400, detail="Message is empty")
    db = SessionLocal()
    try:
        thread = _get_thread(db, user_id, thread_id)
        branch_id = thread.active_branch_id
        rows = _branch_rows(db, user_id, thread_id, branch_id)
        key = (user_id, thread_id)
        if key in _JOBS:
            raise HTTPException(status_code=409, detail="Glam Bot is still replying in this chat. Press Stop first.")
        history, last_sketch = _llm_history(rows)
        ref_url = _recent_photo_url(rows)
        llm_text = text or _meta_transcript(audio_meta)
        um = ChatMessage(user_id=user_id, thread_id=thread_id, branch_id=branch_id, role="user",
                         content=text, image_url=image_url, audio_url=audio_url, audio_meta=audio_meta)
        db.add(um)
        if thread.title == "New Chat":
            label = text or _meta_transcript(audio_meta)
            thread.title = (label[:32] + ("…" if len(label) > 32 else "")) if label else ("Voice note" if audio_url else "Photo")
        thread.updated_at = datetime.utcnow()
        db.commit()
        meta = {"type": "meta", "user_message_id": str(um.id), "user_image_url": image_url,
                "user_audio_url": audio_url, "title": thread.title, "branch_id": branch_id}
    finally:
        db.close()
    return dict(user_id=user_id, thread_id=thread_id, branch_id=branch_id, text=llm_text, image_b64=image_b64,
                ui_lang=language, history=history, last_sketch=last_sketch, first_event=meta,
                ref_b64=None if image_b64 else _b64_from_url(ref_url))


@router.post("/message/stream")
async def send_message_stream(text: str = Form(""), thread_id: str = Form(...), language: str = Form("en"),
                              user_id: str = Depends(get_current_user), image: UploadFile = File(None),
                              audio_url: str = Form(""), audio_meta: str = Form("")):
    args = await _prepare_message(text, thread_id, language, user_id, image, audio_url, audio_meta)
    return _streaming(_reply_events(**args))


@router.post("/message")
async def send_message(text: str = Form(""), thread_id: str = Form(...), language: str = Form("en"),
                       user_id: str = Depends(get_current_user), image: UploadFile = File(None),
                       audio_url: str = Form(""), audio_meta: str = Form("")):
    args = await _prepare_message(text, thread_id, language, user_id, image, audio_url, audio_meta)
    return await run_in_threadpool(_collect, _reply_events(**args))


# ------------------------------------------------------------------ edit a prompt (creates a new version)
async def _prepare_edit(message_id, new_text, thread_id, language, user_id):
    new_text = (new_text or "").strip()[:MAX_TEXT]
    try:
        msg_uuid = uuid.UUID(message_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid message id")
    db = SessionLocal()
    try:
        thread = _get_thread(db, user_id, thread_id)
        old_branch = thread.active_branch_id
        original = db.execute(select(ChatMessage).where(
            ChatMessage.id == msg_uuid, ChatMessage.thread_id == thread_id, ChatMessage.user_id == user_id,
            ChatMessage.branch_id == old_branch, ChatMessage.role == "user")).scalar_one_or_none()
        if not original:
            raise HTTPException(status_code=404, detail="Original prompt not found")
        if (user_id, thread_id) in _JOBS:
            raise HTTPException(status_code=409, detail="Glam Bot is still replying in this chat. Press Stop first.")
        if not new_text and not original.image_url and not original.audio_url:
            raise HTTPException(status_code=400, detail="Edited message cannot be empty")

        versions = db.execute(select(ChatBranch).where(ChatBranch.thread_id == thread_id)).scalars().all()
        new_branch = ChatBranch(id=str(uuid.uuid4()), user_id=user_id, thread_id=thread_id,
                                parent_branch_id=old_branch, edited_message_id=message_id,
                                version_number=max((b.version_number for b in versions), default=1) + 1)
        db.add(new_branch)

        earlier = db.execute(select(ChatMessage).where(
            ChatMessage.thread_id == thread_id, ChatMessage.user_id == user_id,
            ChatMessage.branch_id == old_branch, ChatMessage.created_at < original.created_at)
            .order_by(ChatMessage.created_at.asc())).scalars().all()
        for m in earlier:
            db.add(ChatMessage(user_id=user_id, thread_id=thread_id, branch_id=new_branch.id, role=m.role,
                               content=m.content, intent=m.intent, routed_module=m.routed_module,
                               engine=m.engine, image_url=m.image_url, sketch_prompt=m.sketch_prompt,
                               audio_url=m.audio_url, audio_meta=m.audio_meta, created_at=m.created_at))
        edited = ChatMessage(user_id=user_id, thread_id=thread_id, branch_id=new_branch.id, role="user",
                             content=new_text, image_url=original.image_url,       # keep photo / voice note
                             audio_url=original.audio_url, audio_meta=original.audio_meta)
        db.add(edited)
        history, last_sketch = _llm_history(earlier)
        voice_transcript = _meta_transcript(original.audio_meta)
        ref_url = original.image_url or _recent_photo_url(earlier)
        thread.active_branch_id = new_branch.id
        thread.updated_at = datetime.utcnow()
        db.commit()

        meta = {"type": "meta", "user_message_id": str(edited.id), "user_image_url": original.image_url,
                "user_audio_url": original.audio_url,
                "branch_id": new_branch.id, "version_number": new_branch.version_number,
                "edited_message_id": str(edited.id), "title": thread.title}
        image_b64 = _b64_from_url(original.image_url)
    finally:
        db.close()
    return dict(user_id=user_id, thread_id=thread_id, branch_id=meta["branch_id"],
                text=new_text or voice_transcript,
                image_b64=image_b64, ui_lang=language, history=history, last_sketch=last_sketch, first_event=meta,
                ref_b64=None if image_b64 else _b64_from_url(ref_url))


@router.post("/edit/stream")
async def edit_message_stream(message_id: str = Form(...), new_text: str = Form(""), thread_id: str = Form(...),
                              language: str = Form("en"), user_id: str = Depends(get_current_user)):
    args = await _prepare_edit(message_id, new_text, thread_id, language, user_id)
    return _streaming(_reply_events(**args))


@router.post("/edit")
async def edit_message(message_id: str = Form(...), new_text: str = Form(""), thread_id: str = Form(...),
                       language: str = Form("en"), user_id: str = Depends(get_current_user)):
    args = await _prepare_edit(message_id, new_text, thread_id, language, user_id)
    return await run_in_threadpool(_collect, _reply_events(**args))


# ------------------------------------------------------------------ versions
@router.get("/versions/{user_id}/{thread_id}")
async def get_versions(user_id: str, thread_id: str, db=Depends(get_db)):
    thread = _get_thread(db, user_id, thread_id)
    branches = db.execute(select(ChatBranch).where(ChatBranch.thread_id == thread_id,
                                                   ChatBranch.user_id == user_id)
                          .order_by(ChatBranch.version_number.asc())).scalars().all()
    return {"active_branch_id": thread.active_branch_id,
            "versions": [{"id": b.id, "version_number": b.version_number,
                          "edited_message_id": b.edited_message_id, "parent_branch_id": b.parent_branch_id,
                          "created_at": b.created_at.isoformat()} for b in branches]}


@router.post("/versions/switch")
async def switch_version(thread_id: str = Form(...), branch_id: str = Form(...),
                         user_id: str = Depends(get_current_user), db=Depends(get_db)):
    thread = _get_thread(db, user_id, thread_id)
    branch = db.execute(select(ChatBranch).where(ChatBranch.id == branch_id, ChatBranch.thread_id == thread_id,
                                                 ChatBranch.user_id == user_id)).scalar_one_or_none()
    if not branch:
        raise HTTPException(status_code=404, detail="Version not found")
    thread.active_branch_id = branch.id
    thread.updated_at = datetime.utcnow()
    db.commit()
    return {"message": "Version switched successfully", "active_branch_id": branch.id,
            "version_number": branch.version_number}


# ------------------------------------------------------------------ running reply: status and Stop
@router.get("/status/{user_id}/{thread_id}")
async def reply_status(user_id: str, thread_id: str):
    """True while Glam Bot is still writing the reply of this chat (the page polls this after a refresh)."""
    return {"running": (user_id, thread_id) in _JOBS}


@router.post("/stop")
async def stop_reply(thread_id: str = Form(...), user_id: str = Depends(get_current_user)):
    """Stop button: ends the running reply at once; the bot saves what it had written plus 'Terminated by user'."""
    job = _JOBS.get((user_id, thread_id))
    if not job:
        return {"stopped": False, "running": False}
    job.cancel.set()                                     # the worker cuts its Ollama connection within ~0.2 s
    await run_in_threadpool(job.done.wait, 2.5)
    if not job.done.is_set() and job.claim():            # worker stuck in something slow: finish the reply now
        note = intent_router_llm.STOP_NOTE.get(job.lang, intent_router_llm.STOP_NOTE["en"])
        await run_in_threadpool(job.finish, {"reply": (job.partial.strip() + "\n\n" + note).strip(),
                                            "intent": "stopped", "module": None, "image_url": None})
    return {"stopped": True, "running": not job.done.is_set()}


# ------------------------------------------------------------------ health check
@router.get("/health")
async def health():
    """Open http://127.0.0.1:8001/api/chat/health to see what is working."""
    def db_check():
        try:
            with engine.connect() as c:
                return {"ok": True, "host": _db_url.host, "database": _db_url.database,
                        "threads": c.execute(sql_text("SELECT count(*) FROM chat_threads")).scalar(),
                        "messages": c.execute(sql_text("SELECT count(*) FROM chat_messages")).scalar()}
        except Exception as exc:
            return {"ok": False, "host": _db_url.host, "database": _db_url.database, "error": str(exc)[:400]}
    return {"database": await run_in_threadpool(db_check),
            "ollama": await run_in_threadpool(intent_router_llm.ollama_status),
            "voice": voice_service.status(),
            "sketch_module": (
                "Module 6"
                if os.getenv("SKETCH_MODULE_URL")
                else (
                    "Hugging Face (FLUX.1-schnell)"
                    if os.getenv("HF_TOKEN")
                    else "Hugging Face (token missing)"
                )
            )
            }


# ------------------------------------------------------------------ voice (free, local Whisper)
@router.post("/transcribe")
async def transcribe_voice(audio: UploadFile = File(...), language: str = Form("en"),
                           user_id: str = Depends(get_current_user)):
    data = await audio.read()
    if not data:
        raise HTTPException(status_code=400, detail="Empty recording")
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="Recording too long")
    ext = ".wav" if data[:4] == b"RIFF" else (os.path.splitext(audio.filename or "")[1].lower() or ".webm")
    if not re.fullmatch(r"\.[a-z0-9]{2,5}", ext):
        ext = ".webm"
    name = f"{uuid.uuid4().hex}{ext}"
    path = os.path.join(VOICE_DIR, name)
    with open(path, "wb") as f:
        f.write(data)
    try:
        result = await run_in_threadpool(voice_service.transcribe, path, language)
    except voice_service.VoiceUnavailable as exc:
        _remove_media(f"/media/voice/{name}")
        raise HTTPException(status_code=503, detail=str(exc))
    except ValueError as exc:
        _remove_media(f"/media/voice/{name}")
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        _remove_media(f"/media/voice/{name}")
        import traceback; traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Voice error: {exc}")
    try:
        with open(os.path.splitext(path)[0] + ".txt", "w", encoding="utf-8") as f:
            f.write(result.get("text", ""))
    except OSError:
        pass
    result["audio_url"] = f"/media/voice/{name}"
    result["audio_meta"] = {"seconds": result.get("duration", 0), "peaks": result.pop("peaks", [])}
    return result
