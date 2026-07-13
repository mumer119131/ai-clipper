# AI Clipper — single container running the Next.js app + background worker.
# Bundles ffmpeg, yt-dlp, headless-Chrome deps (Remotion) and an OpenCV venv.
FROM node:22-bookworm-slim

# ---- System dependencies ----
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    python3 python3-venv python3-pip \
    curl ca-certificates \
    # headless-chrome / Remotion runtime libraries
    libnss3 libnspr4 libdbus-1-3 libatk1.0-0 libatk-bridge2.0-0 libcups2 \
    libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 \
    libgbm1 libpango-1.0-0 libcairo2 libasound2 libatspi2.0-0 \
    fonts-liberation fonts-noto-color-emoji \
    && rm -rf /var/lib/apt/lists/*

# yt-dlp standalone binary (bundles its own Python; update by rebuilding)
RUN curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp \
      -o /usr/local/bin/yt-dlp && chmod a+rx /usr/local/bin/yt-dlp

WORKDIR /app
RUN corepack enable

# ---- Node dependencies (cached on lockfile) ----
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# ---- App source + build ----
COPY . .
RUN pnpm prisma generate && pnpm build

# ---- Python venv for face-aware cropping (OpenCV) ----
RUN python3 -m venv --copies .venv \
    && .venv/bin/pip install --no-cache-dir opencv-python-headless numpy

# ---- Pre-download the Remotion headless browser so the first render is fast ----
RUN pnpm exec remotion browser ensure || true

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

# Apply DB migrations, then start (the worker boots via instrumentation.ts)
CMD ["sh", "-c", "pnpm prisma migrate deploy && pnpm start"]
