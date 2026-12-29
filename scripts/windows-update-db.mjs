import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { backup, DatabaseSync } from "node:sqlite";

const [action, root, directory] = process.argv.slice(2);
const snapshot = path.join(directory, "database-before.db");
const record = path.join(directory, "database.json");

async function copyDatabase(source, destination) {
  const db = new DatabaseSync(source, { readOnly: true, timeout: 5000 });
  try {
    await backup(db, destination);
  } finally {
    db.close();
  }
}

try {
  if (action === "backup") {
    for (const name of [".env", "prisma/.env"]) {
      const file = path.join(root, name);
      if (existsSync(file)) process.loadEnvFile(file);
    }
    const url = process.env.DATABASE_URL ?? "file:./dev.db";
    if (!url?.startsWith("file:") || url.includes("$")) {
      throw new Error("The updater requires a local SQLite DATABASE_URL.");
    }
    const filename = decodeURIComponent(url.slice(5).split("?")[0]);
    if (!filename || filename === ":memory:" || filename.startsWith("//")) {
      throw new Error("The updater requires a local SQLite file path.");
    }
    const database = path.resolve(root, "prisma", filename);
    const relative = path.relative(root, database).replaceAll("\\", "/").toLowerCase();
    if (/^(?:src|public|remotion|scripts|node_modules|\.next|prisma\/migrations)(?:\/|$)/.test(relative)) {
      throw new Error("Move the SQLite database to storage or prisma before updating.");
    }
    const existed = existsSync(database);
    if (existed) await copyDatabase(database, snapshot);
    writeFileSync(record, JSON.stringify({ database, existed }), { flag: "wx" });
  } else if (action === "restore") {
    const { database, existed } = JSON.parse(readFileSync(record, "utf8"));
    if (existed) {
      mkdirSync(path.dirname(database), { recursive: true });
      await copyDatabase(snapshot, database);
    } else {
      for (const suffix of ["", "-journal", "-wal", "-shm"]) rmSync(database + suffix, { force: true });
    }
  } else {
    throw new Error("Unknown database backup action.");
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
