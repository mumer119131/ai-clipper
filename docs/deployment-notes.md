# Kali deployment status

Last verified application release: `6b04c6b` (2026-11-19).

Deployed and checked:

- `946627d`: Between panels title placement. Centers the title across the facecam/gameplay join and follows panel swaps. Existing exports require re-rendering to adopt a changed setting.
- `6b04c6b`: unified YouTube/Facebook/Instagram batch publishing and schedules, publishing overview, Library bulk re-renders with preset overrides, persistent download/renderer limits, complete manual prompts with context estimates, and streamer identity hints.

The staged Linux build, workflow integration tests, title tests, and live HTTP checks passed. The deployment preserved the environment and existing records (9 projects, 174 clips, 2 creator channels, 1 preset, 2 YouTube accounts, and 1 Meta account). The active render batch resumed.

`ai-clipper.service` is enabled and user lingering remains enabled for startup before login. Local access uses the Mac SSH tunnel at `http://127.0.0.1:4300`.

The previous application and private database backup are retained under `/home/kali/ai-clipper-release-workflow.6kTqwh/previous`. For future releases, keep the staged build, backup, active upload check, and health-check workflow.


## Pending after this release

Subscribe + Follow end animation styles are implemented and verified locally, but have not been deployed while the Meta publishing batch is running. Include them in the next requested Kali application deployment. Old presets default to Off; existing clips require a re-render to add the overlay.

The Meta queue ordering and generic file-upload error reporting diagnosed on 2026-11-20 remain follow-up work; the current subscribe-animation change does not alter publishing behavior.
