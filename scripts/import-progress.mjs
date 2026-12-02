import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import postgres from "postgres";

const [source, mappingPath, flag] = process.argv.slice(2);
if (!source || (flag && flag !== "--apply"))
  throw Error(
    "Usage: node scripts/import-progress.mjs BACKUP.sqlite [OWNER_MAP.json [--apply]]",
  );
const db = new DatabaseSync(source, { readOnly: true });
const transient = new Set([
  "sessions",
  "rate_limits",
  "generation_jobs",
  "mentor_cache",
]);
const seeded = new Set([
  "settings",
  "scenarios",
  "companies",
  "objectives",
  "worlds",
]);
const order =
  "profiles wallets holdings orders watchlist journals worlds objectives lessons assignments attempts mastery xp settings leagues members ai_usage notices audit plans consent_records group_quizzes group_budgets reports scheduled_jobs suspended_leagues scenarios activities assessments expenses companies app_errors league_exclusions ai_meter daily_sessions tutor_notes order_checks".split(
    " ",
  );
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
try {
  db.exec("BEGIN");
  if (
    db.prepare("PRAGMA integrity_check").get().integrity_check !== "ok" ||
    db.prepare("PRAGMA foreign_key_check").get()
  )
    throw Error("Source snapshot failed integrity checks");
  const tables = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",
    )
    .all()
    .map((r) => r.name);
  if (tables.some((t) => !order.includes(t) && !transient.has(t)))
    throw Error("Unrecognized source table. Review schema before importing.");
  const profiles = db.prepare("SELECT id FROM profiles").all();
  console.log(
    "Snapshot verified. Learner profiles:",
    profiles.length,
    ". Ledger and learning tables:",
    tables.filter((t) => order.includes(t)).length,
  );
  if (mappingPath) {
    const map = JSON.parse(readFileSync(mappingPath, "utf8"));
    if (
      !map ||
      Array.isArray(map) ||
      Object.keys(map).length !== profiles.length ||
      profiles.some(({ id }) => !uuid.test(map[id])) ||
      new Set(Object.values(map)).size !== profiles.length
    )
      throw Error(
        "Provide one unique verified Supabase Auth UUID per source learner",
      );
    if (flag === "--apply") {
      if (!process.env.DATABASE_URL)
        throw Error("Set the destination DATABASE_URL");
      const sql = postgres(process.env.DATABASE_URL, {
        max: 1,
        prepare: false,
        ssl: "verify-full",
      });
      try {
        await sql.begin(async (tx) => {
          await tx`select pg_advisory_xact_lock(81835241)`;
          for (const id of Object.values(map))
            if (!(await tx`SELECT id FROM auth.users WHERE id=${id}`).length)
              throw Error("Mapped identity is absent in destination Auth");
          for (const table of order) {
            if (
              !seeded.has(table) &&
              (await tx`SELECT 1 FROM ${tx(table)} LIMIT 1`).length
            )
              throw Error(
                "Destination already contains progress. Import into a fresh project.",
              );
          }
          for (const table of order.filter((t) => tables.includes(t))) {
            const columns = db
              .prepare('PRAGMA table_info("' + table + '")')
              .all();
            const keys = columns
              .filter((c) => c.pk)
              .sort((a, b) => a.pk - b.pk)
              .map((c) => c.name);
            for (const row of db
              .prepare('SELECT * FROM "' + table + '"')
              .iterate()) {
              for (const col of [
                "owner",
                "creator",
                "actor",
                ...(table === "profiles" ? ["id"] : []),
              ])
                if (Object.hasOwn(row, col) && Object.hasOwn(map, row[col]))
                  row[col] = map[row[col]];
              if (seeded.has(table)) {
                const changes = columns
                  .map((c) => c.name)
                  .filter((c) => !keys.includes(c));
                await tx`INSERT INTO ${tx(table)} ${tx(row)} ON CONFLICT (${tx(keys)}) DO UPDATE SET ${tx(row, changes)}`;
              } else await tx`INSERT INTO ${tx(table)} ${tx(row)}`;
            }
          }
        });
        console.log("Import committed. Sign in with the mapped Auth accounts.");
      } finally {
        await sql.end();
      }
    } else console.log("Mapping validated locally. No destination writes.");
  }
} finally {
  db.close();
}
