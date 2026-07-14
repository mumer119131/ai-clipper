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
6. **Render** — [Remotion](https://remotion.dev) renders each clip: 9:16
   face-aware crop, word-by-word karaoke captions, a hook title card, a progress
   bar, and an optional ducked music bed.

## Stack

- **Next.js 15** (App Router) + Tailwind v4 + shadcn/ui
- **Prisma + SQLite** — zero-setup local storage
- In-process **DB-backed job queue** + worker (started from `instrumentation.ts`)
- **Vercel AI SDK** — one abstraction over Anthropic / OpenAI / Ollama
- **Remotion** — video rendering (clips as React components)
- **OpenCV (YuNet)** in a Python venv — face detection for smart cropping
- **yt-dlp** + **ffmpeg** — download, cut, and audio mixing

## Quick start — Windows

In **Git Bash** (ships with [Git for Windows](https://git-scm.com/download/win)):

```bash
bash scripts/setup-windows.sh
```

This one script downloads ffmpeg + yt-dlp into `./bin`, sets up Python/OpenCV
for face-aware cropping, generates `.env`, installs deps, prepares the database,
and starts the app on <http://localhost:3000>. It's safe to re-run — it skips
anything already installed, so use it to start the app too. (Node.js is the only
prerequisite; the script installs it via `winget` if missing.)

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

Open <http://localhost:3000>, go to **Settings**, add an AI provider (Claude /
GPT API key, or a local Ollama endpoint), then paste a YouTube URL on the home
page.

### Ollama note

Local models need a large enough context window for long transcripts. Start
Ollama with `OLLAMA_CONTEXT_LENGTH=16384 ollama serve`, and expect lower
highlight quality than a hosted model.

### Music

Drop any `.mp3` / `.m4a` into `storage/music/` and it becomes a randomly-chosen
background bed, auto-ducked under the speech.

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
