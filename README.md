# AI Clipper

Turn long YouTube videos (streams, podcasts, talks) into short, professionally
rendered vertical clips with AI-selected highlights, animated captions, hook
cards, music, and face-aware cropping.

Paste a YouTube URL → the AI finds the best moments from the transcript → you
review, trim, and approve → it renders 9:16 clips ready for Shorts / TikTok /
Reels.

## How it works

```
INGEST → TRANSCRIPT → AI HIGHLIGHTS → [your review] → DOWNLOAD → RENDER
```

1. **Ingest** — `yt-dlp` reads video metadata.
2. **Transcript** — fetches YouTube captions (json3, word-level timings).
3. **AI highlights** — a two-pass LLM scan of the transcript finds clip-worthy
   moments (funny / emotional / insightful / …), scores them, and writes titles
   and hooks. Works with Claude, GPT, or a self-hosted Ollama model.
4. **Review** — the pipeline pauses. You approve / reject / trim each suggestion
   (trim handles snap to word boundaries).
5. **Download** — only approved segments are downloaded in up-to-1080p via
   `yt-dlp --download-sections` (with retry for transient CDN 403s).
6. **Render** — FFmpeg with libass renders 1080×1920 clips at 30 fps with
   face-aware or fixed cropping, word-by-word captions, a hook title, progress
   bar, and optional watermark and music. The native caption styles use simpler
   motion and backgrounds. [Remotion](https://remotion.dev) handles gradient
   captions and is the fallback when FFmpeg with libass is unavailable. Set
   `RENDER_ENGINE=remotion` to use the full browser effects for every export.

## Stack

- **Next.js 15** (App Router) + Tailwind v4 + shadcn/ui
- **Prisma + SQLite** — zero-setup local storage
- In-process **DB-backed job queue** + worker (started from `instrumentation.ts`)
- **Vercel AI SDK** — one abstraction over Anthropic / OpenAI / Ollama
- **FFmpeg + libass** and **Remotion** — native and browser video rendering
- **OpenCV (YuNet)** in a Python venv — face detection for smart cropping
- **yt-dlp** + **ffmpeg** — download, cut, and audio mixing

## Quick start — Windows

On 64-bit Windows with an Intel or AMD processor, extract the full app folder
to a location you can write to. Double-click **Start AI Clipper.cmd**, then
choose **Start server**. The first run downloads Node.js, FFmpeg, yt-dlp, and
Deno, installs app dependencies, and builds the app. Once the server starts,
the launcher opens <http://localhost:3000>.

Keep the launcher open while rendering or uploading. It can stop the server,
reopen the browser, open local files and logs, and update yt-dlp while the
server is stopped. The launcher uses the same local database and storage as
the command-line setup. API providers and YouTube are configured in **Settings**.

For optional Python/OpenCV face tracking on Windows, run
`bash scripts/setup-windows.sh` from [Git Bash](https://gitforwindows.org/) with
Python installed in PATH, or set up the virtual environment in `.venv` with
`python -m venv .venv` and `.venv\Scripts\python.exe -m pip install opencv-python-headless numpy`.

## Prerequisites (macOS / Linux)

```bash
# System tools
brew install yt-dlp ffmpeg python3

# Node deps
pnpm install

# Python venv for face-aware cropping (optional — degrades to center-crop)
python3 -m venv --copies .venv
.venv/bin/pip install opencv-python-headless numpy
```

The YuNet face-detection model is included at
`scripts/models/face_detection_yunet_2023mar.onnx`.

## Setup

```bash
# 1. Environment
cp .env.example .env
#    then set APP_SECRET to a random 32-byte hex string:
#    openssl rand -hex 32

# 2. Database
pnpm prisma migrate dev

# 3. Run
pnpm dev
```

Open <http://localhost:3000>, go to **Settings**, add an AI provider, then
paste a YouTube URL on the home page. The default provider handles automatic
clip discovery.

### OpenRouter

Create an [OpenRouter API key](https://openrouter.ai/keys). In **Settings → Add
provider**, choose **OpenRouter**, enter the key, and enable **Use as default**.
The preset `openrouter/free` routes to available free models. You can also
enter an exact model ID. Save the provider and click **Test** to verify it.

### Ollama note

Local models need a large enough context window for long transcripts. Start
Ollama with `OLLAMA_CONTEXT_LENGTH=16384 ollama serve`, and expect lower
highlight quality than a hosted model.

### Music

Drop any `.mp3` / `.m4a` into `storage/music/` and it becomes a randomly-chosen
background bed, auto-ducked under the speech.

### Clip openings

Choose **Start on the action**, **Cold open**, **Narration**, or
**Cold open + narration** in **Edit options**.
A cold open suggests a relevant caption phrase from the clip using its title.
In a clip's edit dialog, adjust the teaser start and end and render the first five
seconds before saving. Without a matching phrase, it uses a four-second excerpt. The preview includes the opening and source audio.

Narration reads the English hook over a dimmed frame with subtitles. Split-screen
plays a grayscale slow-motion preview during narration. The full clip then
plays from the beginning in color. An opening added before the clip counts toward
publishing duration limits. **Cold open + narration** plays the teaser with its
original sound, then the narrated hook, then the full clip.
Kokoro runs on the server's CPU. The first narration render downloads and
caches its [quantized model](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX)
from Hugging Face. Narration uses the hook from the clip finder without an
additional AI call.

Choose **Caption font** and **Title font** separately in generation settings,
presets, or a clip's edit dialog.

## Quality review and channel results

Finished exports are checked for decodable media, aligned tracks, vertical
framing, speech cuts at clip and teaser boundaries, long static or dark
sections, and nearly silent audio. Flagged clips appear in **Quality review**.
Watch the opening or full export, then approve it to release its queued upload,
or hold it and edit the project. Media validation failures require a re-render.
Each new render resets the previous approval. Older exports require a first
review because their original render settings were not recorded.

**Results** shows YouTube counts and compares published clips by opening,
length, and saved preset. It saves the settings used for each published export.
Counts refresh every twelve hours while the server runs. To enable watch
metrics, enable **YouTube Analytics API** in the same Google Cloud project,
add `https://www.googleapis.com/auth/yt-analytics.readonly` under Data Access,
then use **Results → Enable watch analytics** and authorize the same channel.
Watch reports use a common 28-day window ending two days before the sync.
Missing reports appear as unavailable. The leading opening can be saved to the
selected channel's Autopilot preset using the button in Results.

## Environment variables

| Variable       | Purpose                                             |
| -------------- | --------------------------------------------------- |
| `DATABASE_URL` | SQLite path, e.g. `file:./dev.db`                   |
| `APP_SECRET`   | AES-256-GCM key for encrypting stored API keys      |
| `APP_URL`      | Base URL the renderer fetches clips from (optional) |

## Notes

- Downloading YouTube content is against YouTube's ToS except for your own /
  permitted content. Intended as a personal creator tool.
- v1 targets finished VODs (including ended live streams), not in-progress live.
