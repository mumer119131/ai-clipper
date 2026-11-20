# Kali deployment status

Last verified application release: `7657ffe` (2026-11-20).

Deployed and checked:

- `7657ffe`: Subscribe + Follow end overlays (Soft pill, Double tap, Minimal), animated preset previews, duration/handle/accent controls, and FFmpeg/Remotion support. Verified on Kali with all project, account, preset, and publishing queue records preserved (117 YouTube queue rows and 43 Meta post rows).

- `946627d`: Between panels title placement. Centers the title across the facecam/gameplay join and follows panel swaps. Existing exports require re-rendering to adopt a changed setting.
- `6b04c6b`: unified YouTube/Facebook/Instagram batch publishing and schedules, publishing overview, Library bulk re-renders with preset overrides, persistent download/renderer limits, complete manual prompts with context estimates, and streamer identity hints.

The staged Linux build, workflow integration tests, title tests, and live HTTP checks passed. The deployment preserved the environment and existing records (9 projects, 174 clips, 2 creator channels, 1 preset, 2 YouTube accounts, and 1 Meta account). The active render batch resumed.

`ai-clipper.service` is enabled and user lingering remains enabled for startup before login. Local access uses the Mac SSH tunnel at `http://127.0.0.1:4300`.

The previous application and private database backup are retained under `/home/kali/ai-clipper-release-subscribe.8BHFgJ/previous`. For future releases, keep the staged build, backup, active upload check, and health-check workflow.


## Pending after this release

The Meta queue ordering and generic file-upload error reporting diagnosed on 2026-11-20 remain follow-up work; the current subscribe-animation change does not alter publishing behavior.


## Reuploader — built locally, pending Kali deployment

The new Reuploader tab, Discord bot settings/routes, outbound Gateway bot, full-video preparation, durable recovery, and shared three-platform publishing handoff are implemented. This work has not been deployed to Kali. No existing production server or batch was restarted.

Before a future deployment, install the updated locked dependencies (`ws` / `@types/ws`), generate Prisma, apply `20261120120000_reuploader`, and use the normal staged-build/backup/queue-preservation procedure. The migration adds reupload/Discord tables and classifies existing projects as `clipper`; it preserves existing clips and publishing records. No Discord secrets are shipped in the repository. Configure the bot in Settings after deployment; it is disabled by default.

See [Reuploader setup](reuploader.md). Local verification includes isolated queue/Discord tests, publishing regression tests, a production build, and responsive UI checks. A real Discord bot and live publishing smoke test still require the user's bot configuration and chosen source video.
