# Kali deployment status

Last verified application release: `0271320` (2026-11-22).

Deployed and checked:

- `0271320`: same-account Meta reconnects now refresh credentials without cancelling queued posts. Selecting another Page/Instagram identity, mismatched queued destinations, and uploads or publication checks in flight remain guarded. Regression tests exercise the Settings save action and assert that scheduled post records are unchanged. The live GTA 6 Reacts Page save succeeded with 21 Facebook and 21 Instagram schedules preserved exactly. The earlier manual queue pause/reconnect/restore was only an operational workaround; this release fixes the underlying save check.

- `7b87963`: landscape/square reuploads are automatically fitted into 1080×1920 over a blurred background while retaining the complete foreground. Added per-platform retry controls and explicit Meta policy-block reporting; bulk retries leave blocked destinations paused. An existing landscape job was converted and its YouTube-only retry reached confirmed publication. The existing Instagram publication, original export, and Facebook block remained unchanged; no duplicate Meta post was created. Linux conversion/foreground/rotation tests, workflow and Meta regressions, the compiled Discord transport check, and live HTTP checks passed.

- `61cc401` / `6c70b7c`: fixed the Discord bot remaining on connecting. The bundled optional `bufferutil` stub threw `mask is not a function` when sending Identify, while REST token checks still succeeded. `ws` is now externalized in the production build; Gateway packet failures reconnect with a visible error, and incomplete logins time out after 30 seconds. The actual compiled transport passed its masked-frame test on Mac and Kali, Gateway recovery tests passed, and the saved live bot reached Discord READY with `status=connected` and no error. Existing bot credentials and its route were retained.

- `41254c1` / `7499bf6`: Discord-controlled Reuploader with creator-channel routes, full-video preparation, review/public/scheduled delivery to YouTube/Facebook/Instagram, per-platform history and retries, and duplicate protection. The Linux production build, isolated Reuploader/Gateway/workflow/Meta tests, migration on a production database copy, and staged/live HTTP checks passed. Every existing production record was verified unchanged through migration before startup (10 projects, 200 clips, 117 YouTube queue rows, 69 Meta post rows, 2 creator channels, 1 preset, 2 YouTube accounts, and 1 Meta account). The active render job resumed after restart.

- `7657ffe`: Subscribe + Follow end overlays (Soft pill, Double tap, Minimal), animated preset previews, duration/handle/accent controls, and FFmpeg/Remotion support. Verified on Kali with all project, account, preset, and publishing queue records preserved (117 YouTube queue rows and 43 Meta post rows).

- `946627d`: Between panels title placement. Centers the title across the facecam/gameplay join and follows panel swaps. Existing exports require re-rendering to adopt a changed setting.
- `6b04c6b`: unified YouTube/Facebook/Instagram batch publishing and schedules, publishing overview, Library bulk re-renders with preset overrides, persistent download/renderer limits, complete manual prompts with context estimates, and streamer identity hints.

The staged Linux build, workflow integration tests, title tests, and live HTTP checks passed. The deployment preserved the environment and existing records (9 projects, 174 clips, 2 creator channels, 1 preset, 2 YouTube accounts, and 1 Meta account). The active render batch resumed.

`ai-clipper.service` is enabled and user lingering remains enabled for startup before login. Local access uses the Mac SSH tunnel at `http://127.0.0.1:4300`.

The latest previous application is retained under `/home/kali/ai-clipper-release-meta-refresh.11DgAN/previous`; the private database backup is `/home/kali/ai-clipper-release-meta-refresh.11DgAN/production-before.db`. The portrait reupload backup remains under `/home/kali/ai-clipper-release-portrait-reupload.h8eiCN`. The Discord transport fix backup remains under `/home/kali/ai-clipper-release-discord-fix.396leL`. The original Reuploader deployment backup remains under `/home/kali/ai-clipper-release-reuploader.CcbeAV`. The earlier subscribe release backup also remains available. For future releases, keep the staged build, backup, active upload check, and health-check workflow.


## Pending after this release

The Meta queue ordering and generic file-upload error reporting diagnosed on 2026-11-20 remain follow-up work. The Reuploader reuses the existing publishers and does not address those separate issues.


## Reuploader — deployed to Kali

The Reuploader tab, Discord bot settings/routes, outbound Gateway bot, full-video preparation, durable recovery, and shared three-platform publishing handoff are deployed. Locked dependencies were installed, Prisma was generated, and migration `20261120120000_reuploader` was applied after a private database backup. Existing projects were classified as `clipper`; all existing records and foreign keys passed preservation checks. The production environment was retained unchanged, and the rendering tools, Python environment, media storage, and locally generated public assets were preserved.

The existing `ai-clipper.service` remains active and enabled. Live Reuploader and Discord settings return HTTP 200, and the Mac tunnel at `http://127.0.0.1:4300/reuploader` was verified. The previously running render job `cmwofq37q0002cps2wpq2q5ha` was picked up again by the worker.

Discord is disabled on fresh installations. On this Kali installation the user has now configured a bot and one channel route, and the live connection was verified after deploying the WebSocket fix. No Discord secrets are shipped in the repository. See [Reuploader setup](reuploader.md). The user subsequently submitted a source through Discord. Downloading and Instagram publishing succeeded; the landscape format initially prevented YouTube delivery, and Meta blocked Facebook with code 368/1390008. After the portrait fix, the existing job reached confirmed YouTube publication without duplicating Instagram. Facebook remains an external publishing block and is paused until the account/Page restriction is resolved.


The Discord fix deployment preserved every existing database record before startup, including 10 projects, 200 clips, 132 YouTube queue rows, 99 Meta post rows, the saved Discord configuration, and one route. The environment was retained unchanged. All render jobs had completed before this restart. The shared startup-enabled service remains active.


The portrait/retry deployment preserved all production records before startup, including 11 videos, 201 clips, 143 YouTube queue rows, 123 Meta post rows, one ReuploadJob, the bot configuration, and its route. It required no schema migration. Only the user-selected YouTube destination was retried afterward. The repaired export was verified as 1080×1920, and the already-published Instagram row retained its ID, URL, and original render version. Future landscape sources are converted in the initial preparation pass; older jobs retain their original media when making a separate portrait file.


The same-account reconnect fix passed the Linux production build, Meta integration tests, compiled Discord transport check, and staged/live HTTP checks. Before startup, every existing database record was verified unchanged (50 videos, 263 clips, 205 YouTube queue rows, 244 Meta post rows, 42 reupload jobs, bot configuration, routes, accounts, and presets). No schema migration was needed. The pending user-authorized Page selection was completed through the new guard after deployment, and all 42 queued posts—including destination, render version, scheduled time, next attempt, and status—matched their pre-save state.
