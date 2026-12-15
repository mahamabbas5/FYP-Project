# Glam Bot v2 (Module 4): setup

Everything is free and runs on your own PC. There are no paid APIs or subscriptions. `glambot.css` and `module4_glambot_demo.html` are unchanged.

## 1. Install the AI tools (one time)
1. Install **Ollama** from https://ollama.com, then run:
   `ollama pull gemma3:4b`
   This model reads photos too. If your PC has 16 GB RAM or more, `gemma3:12b` writes noticeably better Urdu; set `OLLAMA_MODEL=gemma3:12b` in `.env`.
2. Install the Python packages:
   `pip install -r requirements.txt`

## 2. Configure
Copy `.env.example` to `.env` and fill in `DATABASE_URL` (the Glam Bot Neon branch). You no longer need `OPENAI_API_KEY`.

## 3. Run
`uvicorn main:app --reload --port 8001`

Then open **http://127.0.0.1:8001** (or keep using Live Server on port 5500).
The first voice message downloads the Whisper model once (about 1.5 GB for `medium`). After that, voice works offline.

## What runs where
| Feature | How (all free) |
| --- | --- |
| Chat replies | Ollama + Gemma, streamed word by word |
| Language | Replies in the user's language: English, Urdu script or Roman Urdu |
| Voice | faster-whisper (local). Spoken Urdu always comes out in Urdu script, never Hindi |
| Photos | Camera or gallery, sent with optional text; Gemma looks at the photo |
| Sketches | "sketch / draw / khaka banao / خاکہ بنائیں" makes an image. Uses `SKETCH_MODULE_URL` (your Module 6) if set, otherwise Pollinations.ai (free, no key) |
| History | Neon Postgres: revisit, continue, delete; edit creates a new version; copy on every message |

## Connecting Module 6 (sketch generator)
Set `SKETCH_MODULE_URL=http://127.0.0.1:XXXX/your-endpoint`. Glam Bot POSTs `{"prompt": "..."}` and accepts raw image bytes, or JSON with `image_base64` or `image_url`.

## Speed tips
- Voice too slow on CPU? Set `WHISPER_MODEL=small`. Want maximum accuracy and have an NVIDIA GPU? Use `large-v3`.
- The model stays loaded for 1 hour (`OLLAMA_KEEP_ALIVE`), so only the very first message is slow.


## Troubleshooting
Open **http://127.0.0.1:8001/api/chat/health** while the server runs. It shows whether Ollama, the model and the voice engine are working.
- `voice.status` = `loading`: Whisper is still downloading the first time. Wait, then try again.
- `voice.status` = `error`: the `error` text says why (usually `pip install faster-whisper` wasn't run).
- Mic says "permission blocked": click the lock icon in the browser address bar and allow the microphone.

## Connecting Glam Bot to Module 6 (Sketch) and Module 3 (Try-On)
Two directions, both already built in:

1. **Glam Bot draws through Module 6.** Set `SKETCH_MODULE_URL` in `.env`. Glam Bot POSTs `{"prompt": "..."}` and accepts raw image bytes or JSON with `image_base64` / `image_url`. Until it is set, the free Pollinations.ai service draws the sketch.
2. **The user opens a module from a card.** The main app passes `onNavigate` when it mounts the chat:

```js
FitCheckModule4.mount(el, {
  userId: currentUser.id,
  apiBase: 'http://127.0.0.1:8001',
  onNavigate(module, p) {
    // module: 'dress_sketch' | 'virtual_tryon' | 'recommendation' | 'tailor_discovery' ...
    // p.sketchImage    URL of the sketch Glam Bot drew        (or null)
    // p.sketchPrompt   English description it was drawn from  (Module 6 can edit/continue it)
    // p.referencePhoto URL of the photo the user shared       (or null)
    // p.text, p.entities, p.intent
    if (module === 'dress_sketch') openModule6({ prompt: p.sketchPrompt, image: p.sketchImage });
    if (module === 'virtual_tryon') openTryOn({ garmentImage: p.sketchImage || p.referencePhoto });
  }
});
```

## Database (Neon)
Open `http://127.0.0.1:8001/api/chat/health`. The `database` block shows which host and database the server is really using, whether it connects, and how many chats and messages are stored. The server also prints `[glambot] database: <host> / <name>` when it starts.

## Where photos, voice notes and sketches are stored
They are saved in `C:\Users\<you>\GlamBotMedia` (not in the project folder). Reason: VS Code Live Server reloads the
browser every time a file inside the project changes, which used to interrupt a reply, and OneDrive would sync every photo.
Change the location with `GLAMBOT_MEDIA_DIR=` in `.env`. Because the folder is local, a chat opened on another PC
(using the same shared database) shows its text but not the images saved on your PC.

## Stop button, refresh and switching chats
- While Glam Bot is writing, the send button becomes a stop button. Stopping saves what was written plus "Terminated by user."
- Replies keep running on the server if you switch chats or refresh. Come back and the finished reply is there.
- Refreshing a tab reopens the chat you were in; a new browser or tab starts a fresh chat.

## Getting better answers
- **Chat quality, especially Urdu and Roman Urdu:** the default `gemma3:4b` is the smallest model. If your PC has 16 GB of RAM,
  run `ollama pull gemma3:12b` and set `OLLAMA_MODEL=gemma3:12b` in `.env`. It understands requests and writes Urdu far better.
- **Voice accuracy:** `WHISPER_MODEL=large-v3` is clearly better for Urdu than `medium`, but slower on a CPU.
- Glam Bot checks every reply's language: an Urdu-script reply must contain no English letters, and an English or
  Roman Urdu reply must contain no Urdu script. A mixed reply is rewritten automatically before it is saved.

## Shortcuts, budget and occasions
- The shortcut buttons under the chat stay on screen after every reply (scroll sideways to see all 9). "Same in blue" is added at the front right after an outfit, try-on or sketch.
- A budget message ("my budget is 30000") is answered with how to divide that money (outfit, stitching, dupatta, footwear, jewellery, makeup, spare). The amounts are calculated in code and always add up exactly; the percentages are in `BUDGET_SPLITS` in `intent_router_llm.py`.
- Which outfits suit which occasion (for example no lehenga for Eid) is the "Occasion guide" inside `SYSTEM_PROMPT` in `intent_router_llm.py`. Edit it there.
