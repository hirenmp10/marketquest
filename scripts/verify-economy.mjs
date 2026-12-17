// Loaded only from the isolated adaptive audit after checking the database and project.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

// Run the deployed source against the isolated Postgres transaction, without a diagnostic HTTP route.
const require = createRequire(import.meta.url);
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) =>
  module._compile(
    ts.transpileModule(readFileSync(filename, "utf8"), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2023,
        module: ts.ModuleKind.CommonJS,
      },
    }).outputText,
    filename,
  );
const { marketPin, exchangeSnapshot } = require("../lib/economy.ts");
const { settle, marketRules } = require("../lib/trading.ts");
const { companies } = require("../lib/market.ts");
function transaction(sql, work) {
  return sql.begin(async (conn) => {
    await conn`select pg_advisory_xact_lock(81835241)`;
    const query = (q, values = []) => {
      let n = 0;
      return conn.unsafe(
        q.replace(/\?/g, () => "$" + ++n),
        values,
      );
    };
    return work({ rows: query, run: query });
  });
}
export async function checkPin(sql) {
  assert.equal(process.env.MQ_ISOLATED_REVIEW, "true");
  assert.equal(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    "https://qpfuhlnnlrhvnxakzvld.supabase.co",
  );
  const [row] = await sql`select value from settings where key='market_rules'`;
  const pin = marketPin(JSON.parse(row.value));
  if (process.env.MQ_INITIALIZE_ISOLATED_PIN === "1")
    await sql`insert into settings(key,value) values('market_v4_commitment',${pin}) on conflict(key) do nothing`;
  const rules = await transaction(sql, marketRules);
  const tick = Number(process.env.MQ_REFERENCE_MINUTE);
  assert.ok(
    tick > Number(process.env.MQ_V4_EPOCH) &&
      tick <= Math.floor(Date.now() / 60000),
  );
  const market = exchangeSnapshot(tick, rules);
  const digest = createHash("sha256")
    .update(JSON.stringify(market.map((c) => c.bars)))
    .digest("hex");
  console.log(
    "Reference minute",
    tick,
    "960 bars",
    digest,
    "2 PRSM plus 100000 paise",
    100000 + market[0].price * 2,
  );
  if (process.env.MQ_EXPECTED_BARS)
    assert.equal(digest, process.env.MQ_EXPECTED_BARS);
}
export async function checkSettlement(sql, fixture) {
  const owner = fixture.id;
  assert.equal(fixture.email, "adaptive-qa-" + owner + "@example.test");
  const t = Math.floor(Date.now() / 60000);
  for (const [n, cap] of [
    [1, 1],
    [10, 1],
    [50, 1],
    [100, 1],
    [100, 101],
  ]) {
    const tick = t - 1440;
    const symbols = companies.map((c) => c.symbol);
    await sql`insert into orders(id,owner,request_id,symbol,side,kind,qty,cap,status,tick)
      select gen_random_uuid()::text,${owner},gen_random_uuid()::text,(${sql.array(symbols)}::text[])[1+(i%10)],'buy','limit',1,${cap},'pending',${tick} from generate_series(1,${n}) i`;
    const times = [];
    const start = performance.now();
    let complete = false;
    while (!complete) {
      assert.ok(times.length < 60);
      complete = await transaction(sql, async (tx) => {
        const at = performance.now();
        const done = await settle(tx, owner, t);
        times.push(Math.round(performance.now() - at));
        return done;
      });
    }
    const [check] =
      await sql`select count(*) as pending from orders where owner=${owner} and status!='cancelled'`;
    assert.equal(Number(check.pending), 0);
    console.log(
      "Isolated settlement",
      JSON.stringify({
        n,
        cap,
        batches: times.length,
        wallMs: Math.round(performance.now() - start),
        maxWorkMs: Math.max(...times),
      }),
    );
  }
}
