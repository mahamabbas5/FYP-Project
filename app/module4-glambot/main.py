from dotenv import load_dotenv
load_dotenv()

import os
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from chat_router import router as chat_router, cleanup_orphan_voice
import intent_router_llm
import voice_service

HERE = os.path.dirname(os.path.abspath(__file__))
from media_config import MEDIA_DIR
print(f"[glambot] media folder: {MEDIA_DIR}")



@asynccontextmanager
async def lifespan(app):
    # Load Whisper first to avoid simultaneous model loading.
    threading.Thread(target=voice_service.warm_up, daemon=True).start()

    # Start cleanup in the background.
    threading.Thread(target=cleanup_orphan_voice, daemon=True).start()

    yield


app = FastAPI(title="FitCheck · Module 4 · Glam Bot", lifespan=lifespan)

# Allow the frontend from Live Server (5500), this server (8001) or any other localhost port.
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(chat_router)

# Uploaded photos and generated sketches
app.mount("/media", StaticFiles(directory=MEDIA_DIR), name="media")


# Optional: open http://127.0.0.1:8001 to use the chat without Live Server
@app.get("/", include_in_schema=False)
def demo_page():
    return FileResponse(os.path.join(HERE, "module4_glambot_demo.html"))


@app.get("/glambot.css", include_in_schema=False)
def demo_css():
    return FileResponse(os.path.join(HERE, "glambot.css"), media_type="text/css")


@app.get("/glambot_module.js", include_in_schema=False)
def demo_js():
    return FileResponse(os.path.join(HERE, "glambot_module.js"), media_type="application/javascript")
