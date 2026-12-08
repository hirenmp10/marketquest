import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";
import { z } from "zod";

export function mode() {
  const value = z
    .enum(["hosted", "local", "preview"])
    .parse(
      process.env.APP_MODE ??
        (process.env.NODE_ENV === "production" ? "hosted" : "local"),
    );
  if (value !== "hosted" && process.env.VERCEL)
    throw new Error("Hosted deployments require hosted authentication");
  return value;
}
export type Value = string | number | null;
export type Tx = {
  rows<T = Record<string, Value>>(query: string, args?: Value[]): Promise<T[]>;
  run(query: string, args?: Value[]): Promise<void>;
};
const shared = globalThis as typeof globalThis & {
  mqLocal?: DatabaseSync;
  mqPg?: ReturnType<typeof postgres>;
  mqQueue?: Promise<unknown>;
};
function local() {
  if (shared.mqLocal) return shared.mqLocal;
  const dir = process.env.MQ_DATA_DIR || join(process.cwd(), ".data");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(dir, "marketquest.sqlite"));
  db.exec(
    "PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000",
  );
  for (const name of ["001_core.sql", "003_learning.sql", "005_daily.sql", "20261208060117_mobile_push_and_private_community.sql"])
    db.exec(
      readFileSync(join(process.cwd(), "supabase/migrations", name), "utf8"),
    );
  shared.mqLocal = db;
  return db;
}
function hostedSsl() {
  const ca = process.env.MQ_RUNTIME_SUPABASE_CA;
  return ca ? { ca, rejectUnauthorized: true } : ("verify-full" as const);
}

export async function transaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  if (mode() === "hosted") {
    if (!process.env.DATABASE_URL)
      throw Error("Hosted database requires configuration");
    const pool = (shared.mqPg ??= postgres(process.env.DATABASE_URL, {
      max: 3,
      prepare: false,
      ssl: hostedSsl(),
      connect_timeout: 10,
      types: {
        safeInt8: { to: 20, from: [20], serialize: String, parse: Number },
      },
    }));
    return (await pool.begin(async (sql) => {
      // Serialize rule evaluation and mutations across serverless instances.
      await sql`select pg_advisory_xact_lock(81835241)`;
      const execute = (q: string, a: Value[] = []) => {
        let n = 0;
        return sql.unsafe(
          q.replace(/\?/g, () => "$" + ++n),
          a,
        );
      };
      return work({
        rows: async <R>(q: string, a: Value[] = []) =>
          Array.from(await execute(q, a)) as R[],
        run: async (q, a) => {
          await execute(q, a);
        },
      });
    })) as T;
  }
  const result = (shared.mqQueue ?? Promise.resolve()).then(async () => {
    const db = local();
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = await work({
        rows: async <R>(q: string, a: Value[] = []) =>
          db.prepare(q).all(...a) as R[],
        run: async (q, a = []) => {
          db.prepare(q).run(...a);
        },
      });
      db.exec("COMMIT");
      return result;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  });
  shared.mqQueue = result.catch(() => {});
  return result;
}
export class DomainError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
