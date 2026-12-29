// Run from the recovery folder, so replacing scripts/ cannot change a running update.
import { copyFileSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const [action, root, source] = process.argv.slice(2);
const tools = path.join(root, "bin");
const buildFiles = new Set(["node_modules", ".next", "bin/build-fingerprint.txt", "bin/updated-commit.txt"]);
const appFiles = new Set(["src", "public", "remotion", "prisma/schema.prisma", "prisma/migrations",
  "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "next.config.ts", "tsconfig.json",
  "postcss.config.mjs", "eslint.config.mjs", "components.json", "README.md", ".env.example", "Start AI Clipper.cmd"]);
function present(file) {
  try {
    return Boolean(lstatSync(file, { throwIfNoEntry: false }));
  } catch (error) {
    // A file blocking a new subfolder means no child was installed there.
    if (error.code === "ENOTDIR") return false;
    throw error;
  }
}

// Rename the directory itself. Do not walk deep pnpm junctions or webpack cache
// entries via Windows PowerShell's filesystem provider.
async function move(from, to) {
  mkdirSync(path.dirname(to), { recursive: true });
  for (let attempt = 0; ; attempt++) {
    try {
      renameSync(from, to);
      return;
    } catch (error) {
      if (attempt >= 5 || !["EBUSY", "EPERM", "EACCES"].includes(error.code)) throw error;
      await delay(200 * (attempt + 1));
    }
  }
}

async function snapshot(from, to) {
  mkdirSync(path.dirname(to), { recursive: true });
  // Never expose a partially copied script as a usable backup.
  copyFileSync(from, to + ".partial");
  await move(to + ".partial", to);
}

async function run() {
  if (action !== "apply" && action !== "restore") throw Error("Unknown file update operation.");
  const journal = path.join(tools, "update-pending", "journal.json");
  const { backup, entries } = JSON.parse(readFileSync(journal, "utf8").replace(/^\uFEFF/, ""));
  if (path.relative(tools, path.dirname(backup)) || !path.basename(backup).startsWith("update-backup-")) {
    throw Error("Unexpected backup location in the update journal.");
  }
  for (const entry of entries) {
    const name = entry.name.replaceAll("\\", "/");
    const script = name.startsWith("scripts/") && name.split("/").every(part =>
      part && part !== "." && part !== ".." && !part.includes(":"));
    if ((!appFiles.has(name) && !buildFiles.has(name) && !script) || typeof entry.existed !== "boolean") {
      throw Error("Invalid file entry in update journal: " + name);
    }
    const live = path.join(root, name);
    const old = path.join(backup, name);
    try {
      if (action === "apply") {
        const next = path.join(source, name);
        if (!buildFiles.has(name) && !present(next)) throw Error("Missing update file " + next);
        if (entry.existed) {
          if (entry.copy) await snapshot(live, old);
          else await move(live, old);
        }
        if (!buildFiles.has(name)) await move(next, live);
      } else if (present(old)) {
        if (entry.copy) await snapshot(old, live);
        else {
          if (present(live)) rmSync(live, { recursive: true, force: true, maxRetries: 3 });
          await move(old, live);
        }
      } else if (!entry.existed && present(live)) {
        rmSync(live, { recursive: true, force: true, maxRetries: 3 });
      } else if (entry.existed && !present(live)) {
        throw Error("Neither the original nor its backup is available at " + live);
      }
    } catch (error) {
      throw Error(`${action} failed for ${name}: ${error.message}`);
    }
  }
}

run().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
