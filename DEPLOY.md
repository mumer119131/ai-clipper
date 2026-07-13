# Deploying AI Clipper on Coolify (Hetzner)

The app runs as a **single container** (Next.js web server + the background
render worker) built from the repo's `Dockerfile`. It bundles `ffmpeg`,
`yt-dlp`, the headless-Chrome libraries Remotion needs, and an OpenCV venv for
face-aware cropping.

## Resource sizing

Rendering is CPU-heavy (Remotion + Chrome + ffmpeg). Use a box with headroom —
a Hetzner **CPX31 (4 vCPU / 8 GB)** or larger renders comfortably. Smaller works
but is slower.

## Steps

1. **New Resource → Application → your GitHub repo**, branch `main`.
2. **Build pack: Dockerfile** (Coolify auto-detects the root `Dockerfile`).
   Port is `3000` (from `EXPOSE`).
3. **Persistent storage** — add a volume mounted at:
   ```
   /app/storage
   ```
   This one volume holds the SQLite DB, rendered clips, and your music/effects.
   Without it, everything is wiped on each redeploy.
4. **Environment variables:**
   | Key | Value |
   |---|---|
   | `DATABASE_URL` | `file:/app/storage/prod.db` |
   | `APP_SECRET` | a 32-byte hex string — `openssl rand -hex 32` |
   | `APP_URL` | `https://<your-coolify-domain>` |
   | `YOUTUBE_CLIENT_ID` | *(optional)* your Google OAuth client ID |
   | `YOUTUBE_CLIENT_SECRET` | *(optional)* your Google OAuth client secret |

   > `APP_SECRET` encrypts stored API keys. If you change it later, you'll have
   > to re-enter your provider keys.
5. **Set the domain** in Coolify (it provisions HTTPS via its proxy).
6. **Deploy.** The first build is slow — it installs Chrome, OpenCV, and builds
   the app. Migrations run automatically on start (`prisma migrate deploy`).

## After the first deploy

- **Add your AI provider** — open **Settings** and add your OpenAI/Anthropic key
  (the DB starts empty). Or use the "Bring your own AI" clip-finder mode, which
  needs no provider.
- **YouTube publishing** — in Google Cloud, add the redirect URI
  `https://<your-domain>/api/youtube/callback`, then click **Connect YouTube** in
  Settings.
- **Music / sound effects** — drop files into the persistent volume's
  `music/` and `effects/` subfolders (via Coolify's file browser or `scp` to the
  volume path on the host).

## Known gotchas

- **YouTube downloads from a datacenter IP** get more 403 / bot-checks than a
  home IP. The downloader already retries transient 403s. If it persists, pass
  cookies to yt-dlp (export a `cookies.txt` and add `--cookies` to
  `src/lib/pipeline/download.ts` / `transcript.ts`) or route through a proxy.
- **Updating yt-dlp** — YouTube changes often break older yt-dlp. The image pulls
  the latest at build time, so just **redeploy** to update it.
- **Concurrent renders** — the worker processes one job at a time by design, so
  CPU spikes are bounded to a single render batch.
