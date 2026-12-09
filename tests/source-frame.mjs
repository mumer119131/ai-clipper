// Run on macOS/Linux with FFmpeg and installed dependencies.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
const modules = path.join(root, "node_modules/.pnpm");
const jitiDir = readdirSync(modules).find(name => name.startsWith("jiti@"));
const { createJiti } = require(path.join(modules, jitiDir, "node_modules/jiti/lib/jiti.cjs"));
const jiti = createJiti(import.meta.url, { alias: { "@": path.join(root, "src") } });
const fixture = mkdtempSync(path.join(tmpdir(), "clipper-frame-test-"));
const originalEnv = { PATH: process.env.PATH, TMPDIR: process.env.TMPDIR };

try {
  const bin = path.join(fixture, "bin");
  const scratch = path.join(fixture, "ドキュメント with spaces");
  mkdirSync(bin);
  mkdirSync(scratch);
  const video = path.join(fixture, "fixture.webm");
  execFileSync("ffmpeg", [
    "-v", "error", "-f", "lavfi", "-i", "color=c=blue:s=320x180:r=24",
    "-t", "2", "-an", "-c:v", "libvpx-vp9", video,
  ]);
  const downloader = path.join(bin, "yt-dlp");
  writeFileSync(downloader, `#!/usr/bin/env node
const assert = require("node:assert/strict");
const fs = require("node:fs");
const args = process.argv.slice(2);
if (args.includes("--dump-json")) {
  console.log(JSON.stringify({ id: "abcdefghijk", duration: 80 }));
} else {
  assert.match(args[args.indexOf("-f") + 1], /^bv\\[/);
  assert.match(args[args.indexOf("--download-sections") + 1], /^\\*/);
  assert.equal(args[args.indexOf("-o") + 1], "sample.%(ext)s");
  fs.copyFileSync(${JSON.stringify(video)}, "sample.webm");
}`);
  chmodSync(downloader, 0o755);
  process.env.PATH = bin + path.delimiter + originalEnv.PATH;
  process.env.TMPDIR = scratch;

  const { POST } = await jiti.import(path.join(root, "src/app/api/source-frame/route.ts"));
  const response = await POST(new Request("http://localhost/api/source-frame", {
    method: "POST",
    body: JSON.stringify({ url: "https://www.youtube.com/watch?v=abcdefghijk" }),
  }));
  assert.equal(response.status, 200, await response.clone().text().then(text => text.slice(0, 200)));
  assert.equal(response.headers.get("content-type"), "image/jpeg");
  const jpeg = Buffer.from(await response.arrayBuffer());
  assert.equal(jpeg.readUInt16BE(0), 0xffd8);
  assert.deepEqual(readdirSync(scratch), [], "Temporary sample must be cleaned up.");
  console.log("PASS: reference-frame route extracts a JPEG from video-only WebM in a Unicode path.");
} finally {
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(fixture, { recursive: true, force: true });
}
