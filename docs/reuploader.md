# Discord Reuploader

Reuploader is a separate workflow for complete videos from public YouTube, X/Twitter, and Instagram links. It downloads and validates a video, keeps the whole foreground visible, fits landscape/square sources into a vertical frame over a blurred background, prepares an H.264/AAC MP4, and hands it to the existing YouTube/Facebook/Instagram publishing queues. It does not generate clips, add captions/narration, or apply generation presets.

## Set up the bot

1. Create an application in the [Discord Developer Portal](https://discord.com/developers/applications), add a bot, and copy the **Application ID** and **Bot token**.
2. In Discord, enable **User Settings → Advanced → Developer Mode**. Copy your **Server ID**, your **User ID**, and the IDs of the text channels you want to map.
3. Open **AI Clipper → Settings → Discord**. Enter the IDs, bot token, and allowed user IDs. Save with the bot disabled, then use **Invite bot to server**. The invite requests View Channel, Send Messages, Embed Links, and Read Message History, rather than administrator access.
4. Enable the bot and save again. This checks the token's application and server membership, starts an outbound Gateway connection, and registers the guild command. Privileged intents, Message Content access, an incoming interaction endpoint, and ngrok are unnecessary. Leave Discord's Interactions Endpoint URL unset for this Gateway setup.
5. Create a **Channel route**: name, unique alias, Discord text channel ID, AI Clipper creator channel, connected destination platforms, and delivery mode. Selected accounts must already be connected in that creator channel. Review is the default; automatic modes require explicit approval.

The bot token is encrypted with the existing APP_SECRET encryption. The UI only receives whether a token has been saved. A blank token field keeps the existing token. Disabling the bot stops accepting commands; jobs already submitted retain their delivery settings.

The AI Clipper server must remain running for command processing, downloads, schedules, and publishing. No actual Discord interaction or platform upload is performed by the automated tests.

## Choose the destination

For example, map Discord `#gta-reuploads` to the **GTA 6 Reacts** creator channel and its YouTube, Instagram, and Facebook accounts, with alias `gta6`. Another text channel can map to another creator channel.

```text
/reupload url:https://www.youtube.com/shorts/abcdefghijk
/reupload url:https://x.com/creator/status/123456789 channel:gta6
```

The first command uses the current Discord text channel's route. The optional `channel` value is the route alias, not a social username or Discord mention. Overrides are restricted to configured enabled routes in the configured server. Only allowed user IDs can submit; DMs are rejected. Use videos you own or have permission to repost.

Alternatively, paste a link in the **Reuploader** tab and choose an enabled route for the currently selected creator channel. A custom caption is optional; otherwise the source video title is used. The YouTube title is limited to 100 characters. The bot acknowledges privately and places a progress message in the originating channel, updating it with outcomes and published links where available.

## Delivery and limits

- **Review first:** prepare the file, preview it in Reuploader, then approve public publishing or scheduling.
- **Publish automatically:** queue public releases as soon as the file passes technical validation. Platforms finish independently.
- **Schedule automatically:** reserve the next available platform slots from that creator channel's Autopilot posting times (PKT), respecting existing reservations. Missing custom times use the standard defaults. A scheduled YouTube upload can finish before its future public release.
- Public finished videos only; private/login-dependent sources, photos, playlists, and multi-video posts are unsupported. Some public sources can still require authentication or reject downloads.
- Portrait sources retain their framing. Landscape and square sources become 1080×1920 with the complete picture fitted over a blurred background; the original source file is retained.
- Source/prepared files are limited to 300 MB and 15 minutes, with downloads capped to 1080p. Downloads are processed one at a time, independently from clipping jobs.
- The existing YouTube uploader accepts portrait Shorts up to 180 seconds; Facebook supports 3–90 seconds in this app; Instagram accepts 3–900 seconds. Incompatible durations show an error without trimming the original or blocking compatible destinations.

## Recovery and duplicate protection

Canonical source IDs and creator channel IDs form a unique deduplication key. Tracking parameters and alternate link formats cannot create another job for the same source in the same creator channel. The same source can be sent to a different creator channel. Retries use the original job, prepared video, saved destination account IDs, upload sessions, and publishing rows.

Downloads use durable leases and recover after a server restart. Technical validation checks that picture and audio durations match. Missing source audio is supplied as a silent track. Destination accounts are snapshotted at submission and rechecked before dispatch, so reconnecting a different account never silently changes a job's target.

The history shows each platform independently, with a retry button per failed destination. Meta policy blocks (code 368) show as blocked and remain paused during bulk retries; an individual retry requires confirming that the block has been resolved. **Retry unfinished destinations** skips completed posts, preserves YouTube resumable state, and retries eligible Meta errors. Older landscape jobs without active or uncertain remote uploads can prepare a separate portrait file on a YouTube retry; the original file and completed Instagram/Facebook publication records remain intact. A Meta publish whose result is uncertain retains its publish-attempt latch and stays held for manual inspection instead of issuing a duplicate post. Cancelling is available before publishing: queued, downloading, review, and failed jobs. Once dispatch/publishing starts, pending platform work is not cancelled by this control.

Reuploads are omitted from the ordinary clipping Library and home project counts. Their published exports remain available to the shared publishing/results infrastructure. Removing or disabling a route does not delete its job history or change already saved destinations.

## Verification

```sh
node tests/reuploader.mjs
node tests/discord-gateway.mjs
# After a production build (optionally pass its isolated project directory):
node tests/discord-production-transport.mjs
node tests/workflow-tools.mjs
node tests/meta-reels.mjs
```

The tests use isolated databases, generated video fixtures, and mocked Discord/publishing APIs. They cover upgrade preservation, source validation, duplicate/claim races, review approval, account changes, schedules, partial outcomes, cancellation, restart recovery, ambiguous publish protection, user/server restrictions, route overrides, interaction replay, status messages, and Gateway heartbeat/reconnect/resume/configuration recovery.


### Bot stays on connecting

The production build must keep `ws` in Next.js `serverExternalPackages`. Bundling its optional `bufferutil` addon can replace a missing native addon with a stub, causing masked login frames to fail even though REST token checks pass. `discord-production-transport.mjs` verifies the actual production WebSocket export and sends a full-size login frame to a localhost test server. Gateway login failures now reconnect with a visible error, and a login that never reaches READY is terminated after 30 seconds.
