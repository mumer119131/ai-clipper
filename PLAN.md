# AI Clipper — Implementation Plan

Turn long YouTube VODs (streams, podcasts, talks) into short, professionally rendered clips with AI-selected highlights, animated captions, music, and effects. Self-hosted web app.

## Key design decisions (and corrections to the original idea)

1. **Don't download the full video first.** For a 2-hour stream that's slow and wasteful. Instead:
   - Download **audio only** (~50 MB) → transcribe → LLM picks highlights → download **only the selected segments** in full quality with `yt-dlp --download-sections`. Cuts pipeline time from ~30+ min to a few minutes.

2. **Transcription: hybrid strategy.**
   - **Highlight-finding pass:** YouTube auto-captions via yt-dlp (`json3` format, includes word timings) — instant, free, good enough for the LLM to find moments. Fallback to Whisper if unavailable.
   - **Caption-rendering pass:** run Whisper (whisper.cpp with Metal on macOS, or faster-whisper) **only on the chosen 40–60s segments** to get accurate word-level timestamps for karaoke captions. Transcribing 10 short clips is fast; transcribing 2 hours locally is not.

3. **Never trust LLM timestamps blindly.** LLMs hallucinate times. The LLM returns segment IDs / quotes; we resolve actual start/end from the transcript index, snap to sentence boundaries, pad start −1.5s / end +1.0s.

4. **Long transcripts need a two-pass LLM strategy.** 2h ≈ 20–30k tokens — fine for Claude/GPT, too big for many Ollama models. So: chunk into ~15-min windows with overlap → pass 1 finds candidates per chunk (category: funny / emotional / insightful / controversial, virality score, reason, quote) → pass 2 sees all candidates, dedupes, ranks, writes hook titles + hashtags.

5. **Output must be 9:16 vertical** (Shorts/TikTok/Reels) — original plan didn't specify. Auto center-crop by default, face-aware crop as an upgrade. Also offer 16:9 and 1:1.

6. **Background music: subtle and optional.** Music over talking clips often hurts; when enabled use a low bed (−20 dB-ish) with sidechain ducking against the voice. Per-template setting.

7. **Rendering engine: Remotion** (React-based video rendering) for the "professional" layer — word-by-word animated captions, hook title cards, progress bar, transitions, templates as React components. Raw ffmpeg only for cutting/transcode/audio mixing. Pure-ffmpeg captions (drawtext/ASS) can't reach the polish level wanted.

8. **Long-running work cannot run in Next.js request handlers.** A separate Node worker process runs the pipeline; jobs live in the DB (simple DB-backed queue — no Redis needed for a self-hosted tool); UI gets progress via SSE.

9. **"Live stream" = finished VOD.** Real-time clipping of an in-progress stream is a different, much harder system. v1 targets completed videos (including finished live VODs).

10. **Legal note:** downloading YouTube content is against YouTube ToS except for your own content / permitted content. Fine as a personal/creator tool for your own VODs; worth knowing before offering it publicly.

## Stack

| Layer | Choice | Why |
|---|---|---|
| Web app | Next.js 15 (App Router) + TypeScript | User's stack |
| UI | Tailwind v4 + shadcn/ui + Lucide icons | Modern, fast to build well |
| DB | SQLite via Prisma | Self-hosted, zero setup; swap to Postgres later if needed |
| Jobs | DB-backed queue + separate Node worker (`tsx` script sharing Prisma) | No Redis dependency |
| Progress | Server-Sent Events | Simple one-way streaming |
| AI | Vercel AI SDK (`ai` package) | One abstraction for OpenAI, Anthropic, Ollama (OpenAI-compatible endpoint); structured output via zod schemas |
| Download | yt-dlp (metadata, audio, captions, `--download-sections`) | |
| Transcribe | whisper.cpp (Metal) default on macOS; faster-whisper optional | Word-level timestamps |
| Cut/audio | ffmpeg (`force_keyframes_at_cuts`, `sidechaincompress` for ducking) | |
| Render | Remotion (`@remotion/renderer` in worker) | Professional captions/effects as React components |

System dependencies: `brew install yt-dlp ffmpeg` + whisper.cpp model download on first run (setup checker in the app).

## Pipeline (job stages)

```
INGEST → metadata via yt-dlp --dump-json (title, duration, thumbnail, chapters)
FETCH_TRANSCRIPT → YouTube auto-subs json3; fallback: audio download + Whisper full-pass
DETECT_HIGHLIGHTS → chunked LLM pass 1 → global rank/refine pass 2 → validated Clip rows (status: suggested)
DOWNLOAD_SEGMENTS → per approved clip, yt-dlp --download-sections best quality
REFINE_CAPTIONS → Whisper word-level on each segment's audio
RENDER → Remotion composition per clip (template, captions, title, music+ducking, crop) → MP4
DONE → clips in library, downloadable
```

Each stage updates `Job.stage` + `Job.progress`; failures are retryable per-stage, not whole-pipeline.

## Data model (Prisma)

- **Video**: url, ytId, title, duration, thumbnail, status
- **Transcript**: videoId, source (youtube|whisper), segments JSON (start, end, text, words[])
- **Job**: videoId, stage, status, progress, error, logs JSON
- **Clip**: videoId, start, end, title, hook, category, score, hashtags, status (suggested|approved|rendering|done|failed), templateId, filePath
- **AiProvider**: name, kind (openai|anthropic|ollama), baseUrl, model, apiKey (encrypted with app secret), isDefault — plus a "test connection" action
- **Template**: name, aspect, captionStyle JSON, musicTrack, brand colors/fonts

## UI (design system from ui-ux-pro-max)

**Style:** Soft UI Evolution, dark-first cinematic. **Palette:** background `#0F172A`, primary `#EC4899`, accent `#2563EB`, muted `#201A32`, border `rgba(255,255,255,0.08)`. **Font:** Inter. Subtle depth shadows, 200–300ms transitions, WCAG AA, no emoji icons (Lucide), visible focus states, reduced-motion support.

Screens:
1. **Home / New clip** — big URL paste input with instant metadata preview card, preset picker (template + clip count + length range), Generate CTA.
2. **Job view** — stage timeline (ingest → transcript → AI → download → render) with live progress, per-stage logs, cancel/retry.
3. **Clip review** — suggested clips as cards (thumbnail, hook title, category badge, virality score, transcript excerpt); approve/reject; open editor.
4. **Clip editor** — video preview + transcript-based trim (drag in/out snapped to words), caption style picker, music toggle/track, template switch, re-render.
5. **Library** — all rendered clips, filter by video/category, download/share.
6. **Settings** — AI providers CRUD (kind, base URL, model, key, test button, set default), Whisper model choice, output defaults, dependency health check (yt-dlp/ffmpeg/whisper found?).

## Build phases

- **Phase 1 — Skeleton:** Next.js + Tailwind + shadcn with the design system; Prisma + SQLite; settings page with AI provider CRUD + test-connection; URL submit → metadata card. *(app feels real, nothing processes yet)*
- **Phase 2 — Pipeline core:** worker process, job queue, SSE progress; transcript fetch; two-pass highlight detection with structured output; segment download; raw MP4 cuts in library. *(usable end-to-end, ugly clips)*
- **Phase 3 — Professional rendering:** Remotion setup, 2–3 caption templates (word-pop karaoke, boxed, minimal), 9:16 smart crop, hook title card, music + ducking, progress bar overlay. *(the "wow" output)*
- **Phase 4 — Polish:** clip editor with word-snapped trimming, re-render, presets, retry/resume, empty/error states, face-aware crop (optional), library management.

## Open decisions

- Whisper runtime: whisper.cpp (no Python dep, Metal-fast on this Mac) vs faster-whisper (Python, easier word timestamps). Plan assumes whisper.cpp.
- Music source: user-provided files vs bundled royalty-free set. Plan assumes a small bundled set + upload.
- Face-aware cropping (needs a vision model or mediapipe) is deferred to Phase 4+.
