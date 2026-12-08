import { createECDH, X509Certificate } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import postgres from "postgres";

async function verifyProductionPush(connection, database) {
  const ref = "vzdjnezimyxueawurdbc";
  if (
    process.env.NEXT_PUBLIC_SUPABASE_URL !== `https://${ref}.supabase.co` ||
    process.env.APP_ORIGIN !== "https://marketquest-two.vercel.app" ||
    !(
      database.hostname === `db.${ref}.supabase.co` ||
      (database.hostname.endsWith(".pooler.supabase.com") &&
        decodeURIComponent(database.username).endsWith(`.${ref}`))
    )
  )
    throw new Error("Push preflight expected the production project");
  for (const flag of [
    "AI_PAID_CALLS_ENABLED",
    "AI_GEMINI_FREE_TIER_ENABLED",
    "NEXT_PUBLIC_GEMINI_PILOT",
    "NEXT_PUBLIC_GOOGLE_ENABLED",
    "EMAIL_ENABLED",
  ])
    if (process.env[flag] !== "false")
      throw new Error("Optional provider flag failed preflight");
  const key = (name, bytes) => {
    const value = process.env[name] || "";
    const decoded = Buffer.from(value, "base64url");
    if (decoded.length !== bytes || decoded.toString("base64url") !== value)
      throw new Error("Push key failed preflight");
    return decoded;
  };
  const curve = createECDH("prime256v1");
  curve.setPrivateKey(key("WEB_PUSH_PRIVATE_KEY", 32));
  key("WEB_PUSH_STORAGE_KEY", 32);
  if (
    !curve.getPublicKey().equals(key("WEB_PUSH_PUBLIC_KEY", 65)) ||
    process.env.WEB_PUSH_ENABLED !== "true" ||
    !process.env.CRON_SECRET ||
    !/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
      process.env.WEB_PUSH_SUBJECT || "",
    )
  )
    throw new Error("Push or scheduler binding failed preflight");
  const { crons } = JSON.parse(await readFile("vercel.json", "utf8"));
  if (
    !crons.some(
      ({ path, schedule }) =>
        path === "/api/reminders" && schedule === "0 13 * * *",
    )
  )
    throw new Error("Unexpected production reminder schedule");
  const [schema] = await connection`
    SELECT count(*)::int AS protected_tables
    FROM pg_class AS c JOIN pg_namespace AS n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname IN ('push_devices','push_deliveries','community_blocks')
      AND c.relrowsecurity AND NOT has_table_privilege('anon',c.oid,'SELECT')
      AND NOT has_table_privilege('authenticated',c.oid,'SELECT')
  `;
  if (schema.protected_tables !== 3)
    throw new Error("Push or community storage failed preflight");
  console.log(
    "Production Web Push keys, private storage, disabled providers and daily scheduler binding verified.",
  );
}

// The TLS probe only runs for hosted Vercel deployments. Local tests use SQLite.
if (process.env.VERCEL === "1" && process.env.APP_MODE === "hosted") {
  let connection;
  try {
    const url = new URL(process.env.DATABASE_URL);
    const isSupabase =
      url.hostname.endsWith(".pooler.supabase.com") ||
      /^db\.[a-z0-9]+\.supabase\.co$/.test(url.hostname);
    let ssl = "verify-full";
    if (isSupabase) {
      const response = await fetch(
        "https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt",
        { redirect: "error", signal: AbortSignal.timeout(10000) },
      );
      if (!response.ok) throw new Error("Unable to download the Supabase CA");
      const certificate = new X509Certificate(await response.text());
      if (!certificate.ca) throw new Error("Invalid Supabase CA certificate");
      const ca = certificate.toString();
      ssl = { ca, rejectUnauthorized: true };
      await mkdir(".deploy", { recursive: true });
      await writeFile(".deploy/supabase-ca.pem", ca);
    }
    connection = postgres(process.env.DATABASE_URL, {
      ssl,
      prepare: false,
      max: 1,
      connect_timeout: 10,
    });
    const [schema] = await connection`
      SELECT to_regclass('public.profiles') IS NOT NULL AS initialized
    `;
    if (!schema?.initialized) throw new Error("MarketQuest schema is missing");
    console.log("MarketQuest schema and PostgreSQL TLS verified");
    if (process.env.MQ_VERIFY_PRODUCTION_PUSH === "1")
      await verifyProductionPush(connection, url);
    if (process.env.MQ_DEPLOY_BENCHMARK === "1") {
      for (const parallel of [false, true]) {
        const samples = [];
        for (let round = 0; round < 3; round++) {
          const start = performance.now();
          await connection.begin(async (tx) => {
            if (parallel) {
              await Promise.all(Array.from({ length: 16 }, () => tx`SELECT 1`));
            } else {
              for (let query = 0; query < 16; query++) await tx`SELECT 1`;
            }
          });
          samples.push(Math.round(performance.now() - start));
        }
        samples.sort((a, b) => a - b);
        console.log(
          "Database round-trip benchmark, " +
            (parallel ? "pipelined" : "serial") +
            ": " +
            samples[1] +
            " ms median for 16 read-only queries",
        );
      }
    }
  } catch (error) {
    console.error(
      "MarketQuest deployment check failed:",
      error.code ?? error.name,
    );
    process.exitCode = 1;
  } finally {
    await connection?.end({ timeout: 3 });
  }
}
