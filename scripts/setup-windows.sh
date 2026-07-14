#!/usr/bin/env bash
#
# AI Clipper — first-run setup for Windows (run in Git Bash).
#
#   1. Right-click the project folder → "Open Git Bash here"
#   2. Run:  bash scripts/setup-windows.sh
#
# It installs ffmpeg + yt-dlp into ./bin, sets up Python (for face-aware crop),
# installs Node deps, prepares the database, and starts the app. Safe to re-run;
# it skips anything already installed. Re-run it any time to start the app.
#
set -uo pipefail

# --- locate project root (this script lives in scripts/) ---
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
BIN="$ROOT/bin"
mkdir -p "$BIN"
export PATH="$BIN:$PATH"

say()  { printf '\n\033[1;35m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m  ! %s\033[0m\n' "$*"; }
have() { command -v "$1" >/dev/null 2>&1; }

# --- 1. Node.js + pnpm ---------------------------------------------------------
if ! have node; then
  say "Node.js not found."
  if have winget; then
    say "Installing Node.js LTS via winget…"
    winget install -e --id OpenJS.NodeJS.LTS \
      --accept-package-agreements --accept-source-agreements || true
    warn "Node was installed. CLOSE this terminal, reopen Git Bash, and run this script again."
    exit 0
  fi
  warn "Install Node.js LTS from https://nodejs.org , then re-run this script."
  exit 1
fi
say "Node $(node -v)"

if ! have pnpm; then
  say "Enabling pnpm…"
  corepack enable 2>/dev/null || npm install -g pnpm
fi
say "pnpm $(pnpm -v)"

# --- 2. ffmpeg (+ ffprobe) into ./bin -----------------------------------------
if [ ! -f "$BIN/ffmpeg.exe" ]; then
  say "Downloading ffmpeg…"
  TMP="$(mktemp -d)"
  curl -fL "https://github.com/BtbN/FFmpeg-Builds/releases/latest/download/ffmpeg-master-latest-win64-gpl.zip" \
    -o "$TMP/ffmpeg.zip"
  say "Extracting ffmpeg…"
  powershell -NoProfile -Command \
    "Expand-Archive -Force -Path '$(cygpath -w "$TMP/ffmpeg.zip")' -DestinationPath '$(cygpath -w "$TMP")'"
  FF="$(find "$TMP" -type f -name ffmpeg.exe -print -quit)"
  cp "$FF" "$BIN/ffmpeg.exe"
  cp "$(dirname "$FF")/ffprobe.exe" "$BIN/ffprobe.exe" 2>/dev/null || true
  rm -rf "$TMP"
fi
say "ffmpeg ready"

# --- 3. yt-dlp into ./bin ------------------------------------------------------
if [ ! -f "$BIN/yt-dlp.exe" ]; then
  say "Downloading yt-dlp…"
  curl -fL "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe" \
    -o "$BIN/yt-dlp.exe"
fi
say "yt-dlp ready"

# --- 4. Persist ./bin on PATH so plain `pnpm dev` finds the tools too ---------
BASHRC="$HOME/.bashrc"
MARKER="# ai-clipper bin"
if [ -f "$BASHRC" ] && grep -qF "$MARKER" "$BASHRC"; then
  :
else
  printf '\n%s\nexport PATH="%s:$PATH"\n' "$MARKER" "$BIN" >> "$BASHRC"
  say "Added ./bin to your PATH (in ~/.bashrc)"
fi

# --- 5. Python venv for face-aware crop (optional) ----------------------------
PY=""
for c in python python3; do have "$c" && { PY="$c"; break; }; done
if [ -n "$PY" ]; then
  if [ ! -x ".venv/Scripts/python.exe" ] && [ ! -x ".venv/bin/python" ]; then
    say "Creating Python venv for face detection…"
    "$PY" -m venv .venv || warn "venv creation failed — face crop will fall back to center crop"
  fi
  VENV_PY=".venv/Scripts/python.exe"; [ -x "$VENV_PY" ] || VENV_PY=".venv/bin/python"
  if [ -x "$VENV_PY" ]; then
    say "Installing OpenCV (face detection)…"
    "$VENV_PY" -m pip install --quiet --upgrade pip >/dev/null 2>&1 || true
    "$VENV_PY" -m pip install --quiet opencv-python-headless numpy \
      || warn "OpenCV install failed — clips will center-crop instead of following faces"
  fi
else
  warn "Python not found — skipping face detection (clips will center-crop). Install from https://python.org to enable it."
fi

# --- 6. .env -------------------------------------------------------------------
if [ ! -f .env ]; then
  say "Creating .env…"
  SECRET="$(openssl rand -hex 32 2>/dev/null || node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
  {
    echo 'DATABASE_URL="file:./dev.db"'
    echo "APP_SECRET=\"$SECRET\""
  } > .env
fi

# --- 7. Node deps + database ---------------------------------------------------
say "Installing dependencies (first run can take a few minutes)…"
pnpm install

say "Preparing the database…"
pnpm prisma migrate deploy 2>/dev/null || pnpm prisma migrate dev --name init
pnpm prisma generate

# --- 8. Start ------------------------------------------------------------------
say "Setup complete. Starting AI Clipper on http://localhost:3000"
say "Open Settings to add your OpenAI/Anthropic key, then paste a YouTube URL. Ctrl+C to stop."
pnpm dev
