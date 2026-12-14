"""
Where photos, voice notes and sketches are stored.

IMPORTANT: this folder is deliberately OUTSIDE the project folder. VS Code Live Server reloads the browser
whenever a file inside the project changes, and OneDrive would sync every photo. Saving media inside the
project used to reload the page in the middle of a reply.

Default: C:\\Users\\<you>\\GlamBotMedia  (Windows)   or   ~/GlamBotMedia  (Mac/Linux)
Override with GLAMBOT_MEDIA_DIR in .env.
"""
import os
from pathlib import Path

MEDIA_DIR = os.getenv("GLAMBOT_MEDIA_DIR") or str(Path.home() / "GlamBotMedia")
UPLOAD_DIR = os.path.join(MEDIA_DIR, "uploads")
VOICE_DIR = os.path.join(MEDIA_DIR, "voice")
SKETCH_DIR = os.path.join(MEDIA_DIR, "sketches")
for _d in (UPLOAD_DIR, VOICE_DIR, SKETCH_DIR):
    os.makedirs(_d, exist_ok=True)
