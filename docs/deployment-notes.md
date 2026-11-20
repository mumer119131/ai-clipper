# Kali deployment status

Last verified application release: `61cc401` (2026-11-20).

Deployed and checked:

- `61cc401` / `6c70b7c`: fixed the Discord bot remaining on connecting. The bundled optional `bufferutil` stub threw `mask is not a function` when sending Identify, while REST token checks still succeeded. `ws` is now externalized in the production build; Gateway packet failures reconnect with a visible error, and incomplete logins time out after 30 seconds. The actual compiled transport passed its masked-frame test on Mac and Kali, Gateway recovery tests passed, and the saved live bot reached Discord READY with `status=connected` and no error. Existing bot credentials and its route were retained.

- `41254c1` / `7499bf6`: Discord-controlled Reuploader with creator-channel routes, full-video preparation, review/public/scheduled delivery to YouTube/Facebook/Instagram, per-platform history and retries, and duplicate protection. The Linux production build, isolated Reuploader/Gateway/workflow/Meta tests, migration on a production database copy, and staged/live HTTP checks passed. Every existing production record was verified unchanged through migration before startup (10 projects, 200 clips, 117 YouTube queue rows, 69 Meta post rows, 2 creator channels, 1 preset, 2 YouTube accounts, and 1 Meta account). The active render job resumed after restart.

- `7657ffe`: Subscribe + Follow end overlays (Soft pill, Double tap, Minimal), animated preset previews, duration/handle/accent controls, and FFmpeg/Remotion support. Verified on Kali with all project, account, preset, and publishing queue records preserved (117 YouTube queue rows and 43 Meta post rows).

- `946627d`: Between panels title placement. Centers the title across the facecam/gameplay join and follows panel swaps. Existing exports require re-rendering to adopt a changed setting.
- `6b04c6b`: unified YouTube/Facebook/Instagram batch publishing and schedules, publishing overview, Library bulk re-renders with preset overrides, persistent download/renderer limits, complete manual prompts with context estimates, and streamer identity hints.

The staged Linux build, workflow integration tests, title tests, and live HTTP checks passed. The deployment preserved the environment and existing records (9 projects, 174 clips, 2 creator channels, 1 preset, 2 YouTube accounts, and 1 Meta account). The active render batch resumed.

`ai-clipper.service` is enabled and user lingering remains enabled for startup before login. Local access uses the Mac SSH tunnel at `http://127.0.0.1:4300`.

The latest previous application is retained under `/home/kali/ai-clipper-release-discord-fix.396leL/previous`; the private database backup is `/home/kali/ai-clipper-release-discord-fix.396leL/production-before.db`. The original Reuploader deployment backup remains under `/home/kali/ai-clipper-release-reuploader.CcbeAV`. The earlier subscribe release backup also remains available. For future releases, keep the staged build, backup, active upload check, and health-check workflow.


## Pending after this release

The Meta queue ordering and generic file-upload error reporting diagnosed on 2026-11-20 remain follow-up work. The Reuploader reuses the existing publishers and does not address those separate issues.


## Reuploader — deployed to Kali

The Reuploader tab, Discord bot settings/routes, outbound Gateway bot, full-video preparation, durable recovery, and shared three-platform publishing handoff are deployed. Locked dependencies were installed, Prisma was generated, and migration `20261120120000_reuploader` was applied after a private database backup. Existing projects were classified as `clipper`; all existing records and foreign keys passed preservation checks. The production environment was retained unchanged, and the rendering tools, Python environment, media storage, and locally generated public assets were preserved.

The existing `ai-clipper.service` remains active and enabled. Live Reuploader and Discord settings return HTTP 200, and the Mac tunnel at `http://127.0.0.1:4300/reuploader` was verified. The previously running render job `cmwofq37q0002cps2wpq2q5ha` was picked up again by the worker.

Discord is disabled on fresh installations. On this Kali installation the user has now configured a bot and one channel route, and the live connection was verified after deploying the WebSocket fix. No Discord secrets are shipped in the repository. See [Reuploader setup](reuploader.md). An actual download-to-platform reupload smoke test still requires a chosen source video; the connection diagnosis did not send channel messages or publish videos.


The Discord fix deployment preserved every existing database record before startup, including 10 projects, 200 clips, 132 YouTube queue rows, 99 Meta post rows, the saved Discord configuration, and one route. The environment was retained unchanged. All render jobs had completed before this restart. The shared startup-enabled service remains active.
