import { X509Certificate } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import postgres from "postgres";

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
