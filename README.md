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

## True Scale

Open **Studio → True Scale** at `/true-scale`. Try the [astronaut-to-Sun example](public/stats/true-scale.json) or import a JSON file with `trueScale` set to `true`, a title and 2–24 objects.

- Give each object a unique `name`, a `model`, a positive `size` and a `measure` of `mm`, `cm`, `m`, `km`, `ft` or `mi`. The editor can sort mixed units by physical size. In JSON, list them smallest first.
- The sphere, moon, earth, jupiter and sun models use diameter. Person (astronaut), car, house, rocket, tower, mountain and cube use vertical height. Shapes, surface details and spacing are illustrative. Only the specified dimension is compared.
- The camera uses one orthographic scale for every visible object. Earlier objects can shrink below a pixel. The comparison switches from the previous object to the first for the finale.
- Change travel time, minimum hold, display options and voice in **Camera, display and narration**. Optional `hook`, per-object `speech` and `closing` fields override the generated lines. Update custom narration when editing measurements.
- Presets store presentation settings separately from the objects and narration text. MP4 rendering, Library saves and publishing work through the shared Studio controls.

## Elimination Battle

Open **Studio → Elimination Battle** at `/elimination` and try the [population knockout example](public/stats/elimination.json).
It uses the bundled World Bank population series, with population in millions and growth percentages rounded to one decimal place.

- Enter 2–50 contenders and 1–12 rules. Each contender’s `scores` array follows the order of the rules. Moving a round also moves its scores.
- Use `gte` to keep values at or above the threshold, or `lte` to keep values at or below it. Each round must eliminate someone and the last must leave a single winner.
- Set `hook` for the intro and optional `speech` on individual rules. Blank fields generate narration automatically. Check custom lines whenever the data changes.
- Select a flag, portrait or initials. For local pictures, reselect the matching files when importing JSON.
- Use **Battle effects and narration** for the countdown, scores, survivor count, reveal, animation, voice and timing. Saved presets exclude contenders, rules, voice scripts and the hook.
- Preview any round before exporting. Rendering an MP4 alone does not publish it.

## Conflict Map

Open **Studio → Conflict Map** at `/conflict-map`. Use the [example timeline](public/stats/conflict-map.json)
or select an acting country and **Start fresh**. The editor supports 1–20 dated events.
Each event needs a year, a modern country name, an action and a caption. Optional HTTPS
references appear in generated YouTube descriptions. Check dates, captions and source
links before publishing. The editor does not research events automatically.

An empty **Opening hook** generates a question from the timeline. Enter a custom line (JSON `hook`, up to 90 characters) to change both the on-screen text and narration. Disable **Opening hook** to start with the first event.

Drag the globe to inspect it and select a year to preview a marker. Playback and MP4
exports use the recorded camera path. Kokoro reads the opening, dates, locations,
captions and recap. Narrated events can run longer than the selected minimum.
Map effects include zoom, grid, connecting arcs, earlier locations, impact rings
and a stylized bomb for airstrikes and missile strikes. Save the style in a channel
preset and the timeline as JSON.

The [Natural Earth 1:110m map](https://www.naturalearthdata.com/downloads/110m-cultural-vectors/110m-admin-0-countries/)
uses simplified contemporary boundaries. Its 177 geographic entries include territories
and omit some small states. Markers use label points, not attack coordinates. Arcs
connect the acting country with event countries and are illustrative. The US example
selects six events from 1986–2017 documented in the linked reports.

## Higher or Lower

Open **Studio → Higher or Lower** at `/higher-lower`. Start with the
[six-round population example](public/stats/higher-lower.json) or edit the pairs.
Use `"quiz": "higher-lower"`, a title, a unit, and 2–20 items. Each adjacent
pair makes one round. Give both items distinct names and different nonnegative
values. The first value is visible and the second is hidden until the reveal.

**Quiz effects** controls the intro, photos, difficulty order and labels,
progress, countdown, reveal animation, score prompt, automatic metadata and
Kokoro narration. Easy to hard sorts by the gap divided by the larger value.
Disable it for manual ordering. Narrated guesses last at least three seconds.
The voice asks a shorter question when a name would run into the reveal.
Viewers keep their own score and can check the answer key at the end.

Choose sounds and channel branding separately. Save settings as a channel
preset or save the quiz as JSON. Keep any local pictures or custom audio
alongside the JSON to reselect later. Use the preview menu to check each
answer before exporting or scheduling the Short.

## Head-to-head battles

Open **Studio → Head-to-head** or visit `/battles`. Use the table or import
[the sample battle](public/stats/battle.json). The first item is on the left.
Use two different names and 1–30 rounds. For example, a sprint round can use
`{"label":"100 m sprint","left":10.2,"right":10.1,"unit":"seconds","lowerWins":true}`.
Use nonnegative numbers. Higher wins by default. Each win earns one point.
An equal value adds no points, and equal final scores produce a draw.

**Multiple rounds** can be turned off to play only the first round.
Choose flags or upload pictures, then customize the intro, reveals, scoreboard,
finale, sound and optional Kokoro voice in **Battle effects** and the sections
below it. Narrated rounds last at least four seconds. Presets belong to the
selected channel and preserve the current contestants and rounds when applied.
Use **Save my JSON** to keep the matchup. Local pictures and custom audio need
to be selected again when importing.

**Render MP4 only** creates a download. **Save and publish** also supports
Library, scheduling and immediate publishing. Check the connected destinations
and the editable YouTube details before approving a public post.

## Discord Reuploader

Send a public YouTube, X, or Instagram video link from Discord or the Reuploader tab. Map Discord channels to creator channels, then review, publish, or schedule complete videos on YouTube, Facebook, and Instagram. Configure the bot and routes in **Settings → Discord**. See [Reuploader setup and recovery](docs/reuploader.md).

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

The updater checks GitHub without credentials first. Public repositories update
without a token. For private repositories, use **GitHub access** to save a
fine-grained personal access token with **Contents: Read** on
`mumer119131/ai-clipper`. The GitHub account that creates the token needs
repository access. Windows encrypts the saved token for your local account.

To update a ZIP installation, stop the server and click **Update app**. The
launcher fetches the latest commit on GitHub's `main` branch, backs up SQLite,
reinstalls dependencies, rebuilds the app, and applies the migrations. Your
`.env`, projects, and media stay in the existing installation. Close and reopen
the launcher after it reports success. If an update is interrupted, reopen the
launcher to restore the previous installation. Database backups are in
`bin/update-backup-*`.

If your launcher predates **Update app** or an older updater fails immediately
after the database backup, close the launcher. Copy `windows-launcher.ps1`,
`windows-setup.ps1`, `windows-dependencies.ps1`, `windows-update.ps1`,
`windows-update-files.mjs` and `windows-update-db.mjs` from the latest ZIP's
`scripts` folder into your existing `scripts` folder once. Leave `bin`, `.env`,
`prisma` and `storage` in place. Let any pending recovery finish on startup.
If recovery fails, keep the backups and check `bin/logs/setup.err.log`. Then
open **Start AI Clipper.cmd** and click **Update app**. Set **GitHub access**
if the repository is private.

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

## Narration voices and reusable layouts

For **Narration** or **Cold open + narration**, choose a narration voice in
**Edit options**. All 28 English voices supported by the installed Kokoro engine
are available, with female/male filtering, American/British labels, and a saved
audio preview for each voice. The selected voice is stored in generation
presets, Autopilot settings, and individual clip overrides. Existing presets
keep Heart as their default. Re-render an existing clip to apply a voice change.

**Facecam + gameplay** is available in the same controls when adding a URL,
editing an Autopilot preset, or saving a preset in the Presets tab. Enable it,
load a reference frame from the source URL (or use a local reference image), and
draw the facecam/gameplay regions. Saved coordinates apply to every clip using
that preset. Match them to the source stream's layout; swap the panel order or
choose fit/fill gameplay as needed. Individual clips can still override them.

## Facebook and Instagram Reels

Each creator channel can connect a Facebook Page and its linked professional
Instagram account in **Settings → Publishing → Facebook & Instagram Reels**.
Choose the Page explicitly after signing in. Each export then offers **Post to
Facebook** and **Post to Instagram**, with an editable caption, preview, optional
PKT upload time, and AI-content disclosure. Uploads run in the background and
require quality approval. Scheduled uploads require the server to stay running;
Meta processing can delay publication. Autopilot currently schedules YouTube;
Meta posts are individually approved from Exports.

Set up Meta once for this installation:

1. Create a business app at [Meta for Developers](https://developers.facebook.com/).
   Add **Facebook Login for Business** and the Instagram API with Facebook Login.
2. Create a login configuration using **User access tokens**, and request
   `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`,
   `instagram_basic`, and `instagram_content_publish`. Enable these permissions
   in the app dashboard. Copy the app ID, app secret, and configuration ID.
3. Set `META_APP_ID`, `META_APP_SECRET`, and `META_LOGIN_CONFIG_ID` in `.env`.
   Set `META_APP_URL` to an HTTPS origin that forwards **only** `/api/meta/auth`
   and `/api/meta/callback` to this server. Keep `APP_URL` as the private browser
   URL. This app has no internet-facing user authentication; keep other routes
   private. Meta returns the browser to the private Settings page after login.
4. Add the exact `<META_APP_URL>/api/meta/callback` under **Valid OAuth Redirect
   URIs** in Facebook Login settings, and add that domain to the app configuration.
5. Give your Facebook user a role on the development app and access to create
   content on the intended Page. Link a Business or Creator Instagram account
   to that Page. In development mode, test using app-role accounts; serving
   external users requires Meta App Review and Advanced Access.
6. Restart AI Clipper, select a creator channel, connect Meta, grant the intended
   assets, and choose the Page. Repeat for other creator channels using the same
   app credentials and the appropriate Pages.

For an ngrok callback through the existing Mac-to-Kali tunnel, run
`node scripts/meta-oauth-proxy.mjs` on the Mac, then
`ngrok http http://127.0.0.1:4318 --inspect=false` in another terminal. The proxy
forwards only the two public OAuth routes to `http://127.0.0.1:4300` and blocks
all other paths. Set `META_PROXY_UPSTREAM` if the private server uses another
local port. Use ngrok's HTTPS origin for `META_APP_URL`, and register its exact
`/api/meta/callback` URL in Meta. Keep the proxy, ngrok, and SSH tunnel running
while connecting accounts. If the ngrok origin changes, update both settings.

Page tokens and pending Page choices are encrypted. Reconnect if permissions or
access expire. Uploads use local binary files, so exported media does not need
a public URL. Facebook exports are limited to 3–90 seconds including intros;
Instagram exports are limited to 3–900 seconds and 300 MB. The app does not post to
personal Facebook profiles or personal Instagram accounts.

Export cards show queued, uploading, processing, published, or needs-attention
states. Cancel a queued post to edit its export. Interrupted uploads can be
retried; **Check status** rechecks an existing Meta submission. Once publication
has been attempted, the app never sends another publish request for that row
automatically, avoiding duplicate posts after a lost response. Inspect the Meta
account if publication remains unconfirmed.

Platform references: [Facebook Reels publishing](https://developers.facebook.com/documentation/video-api/guides/reels-publishing),
[Instagram publishing](https://developers.facebook.com/documentation/instagram-platform/content-publishing),
[Facebook Login for Business](https://developers.facebook.com/documentation/facebook-login/facebook-login-for-business).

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


## Publishing and processing tools

- **Exports → Publish all / Schedule all** opens one destination picker for YouTube, Facebook, and Instagram. Each platform skips clips already posted or queued and only accepts quality-approved finished exports. Publishing now queues public delivery; platform processing and limits can delay it. Scheduling uses the connected channel’s existing daily posting preset (displayed in HKT in the batch dialog).
- **Publishing queues** summarizes delivery across those three platforms, with a shared pause control. Individual caption editing, cancellation, retries, TikTok, and platform status remain under each export’s **Platform status & custom publishing** section. No upload happens until the user confirms the destination and approves posting.
- **Library** supports selecting projects or using the filtered view to queue bulk re-renders. Keep current clip styles or apply a saved preset. Active projects and clips with pending social posts are skipped; current export files remain until replacements finish.
- **Settings → Processing capacity** stores simultaneous clip download limits (1–8) and clip renderer limits (1–4, bounded by available CPU threads). These apply when a batch starts. Per-clip frame workers remain a separate preset/edit setting. Video project jobs stay queued; ready clips render while other clips download.
- **Find clips with your own AI** includes a standalone **Copy complete prompt** action, per-part and total token estimates, transcript size, and a context-window fit guide. Estimates are based on characters, not a model-specific tokenizer or quality benchmark. Multipart messages still consume the same chat context.
- Set an optional **default streamer name** on a creator channel, or override it in a project/preset’s generation options. The AI receives it as an identity hint and is instructed to distinguish streamer commentary from game characters, guests, and quoted speech rather than inventing speaker attribution.
- **Title position → Between panels** centers the title across the facecam/gameplay seam and follows panel swaps. Existing clips need re-rendering to use a newly selected placement.


### Subscribe and follow end animations

In a preset or clip editor, open **End animation · Subscribe + Follow**. Choose **Soft pill**, **Double tap**, or **Minimal**, preview the animation, and set its accent color, optional handle/tagline, and final 2–6 seconds of display time. **Off** is the default for existing presets. Both calls to action appear together for cross-platform exports.

The animation overlays the ending while the original video/audio continue; it does not append time or pause the ending. It is timed after cold opens and narration and moves above the captions when the title uses the bottom position. Both FFmpeg and Remotion render it; the animation does not force the slower browser rendering path. Save and re-render existing exports to apply it.
