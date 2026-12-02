import { backup, DatabaseSync } from "node:sqlite";
import { openSync, closeSync } from "node:fs";

const [source, destination] = process.argv.slice(2);
if (!source || !destination)
  throw Error("Usage: node scripts/backup.mjs SOURCE.sqlite NEW_BACKUP.sqlite");
const db = new DatabaseSync(source, { readOnly: true });
try {
  closeSync(openSync(destination, "wx", 0o600));
  await backup(db, destination);
  const copy = new DatabaseSync(destination, { readOnly: true });
  try {
    if (copy.prepare("PRAGMA integrity_check").get().integrity_check !== "ok")
      throw Error("Snapshot integrity check failed");
    console.log("Verified SQLite snapshot, including committed WAL data.");
  } finally {
    copy.close();
  }
} finally {
  db.close();
}
