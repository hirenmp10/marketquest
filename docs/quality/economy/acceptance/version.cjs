const path = require("node:path"),
  fs = require("node:fs"),
  assert = require("node:assert/strict"),
  ts = require(path.resolve("node_modules/typescript"));
require.extensions[".ts"] = (mod, file) =>
  mod._compile(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2023,
        module: ts.ModuleKind.CommonJS,
      },
    }).outputText,
    file,
  );
const load = (s) => require(path.resolve(s + ".ts")),
  uuid = require("crypto").randomUUID;
process.env.APP_MODE = "local";
process.env.MQ_DATA_DIR = fs.mkdtempSync("/tmp/mq-ledger-");
const { transaction: tx } = load("lib/db"),
  orig = load("../mq-v131/lib/trading"),
  v4 = load("lib/trading"),
  { companies, synthetic } = load("lib/market"),
  { exchangeSnapshot } = load("lib/economy");
const start = 30123000,
  key = "synthetic-check-only-256-bit-model-key-test",
  r = {
    version: Number(process.argv[2]),
    eventMinutes: 180,
    seed: 73,
    fee: 10,
    slippage: 5,
  };
const enable = () => {
    process.env.MARKET_MODEL_KEY = key;
    process.env.MARKET_MODEL_START = "" + start;
  },
  disable = () => {
    delete process.env.MARKET_MODEL_KEY;
    delete process.env.MARKET_MODEL_START;
  };
const history = (owner) =>
  tx((q) =>
    q.rows("select * from orders where owner=? order by tick,id", [owner]),
  );
async function setup(owner) {
  await tx(async (q) => {
    await q.run(
      "insert into profiles(id,created,preferences) values(?,?,'{}')",
      [owner, "2026-10-01"],
    );
    await q.run("insert into wallets(owner,cash) values(?,10000000)", [owner]);
    await q.run("insert into watchlist values(?,'TERN')", [owner]);
    await q.run("insert into xp values(?,'lesson/1-1',40,'2026-10-01')", [
      owner,
    ]);
  });
}
const ticket = (symbol, qty, side, tick, cap = 0) => ({
  symbol,
  qty,
  side,
  tick,
  cap,
  kind: cap ? "limit" : "market",
  requestId: uuid(),
});
const submit = (api, id, item) => tx((q) => api.place(q, id, item, item.tick)),
  read = (api, id) => tx((q) => api.book(q, id));
async function reconcile(api, id) {
  const b = await read(api, id),
    orders = await history(id);
  let cash = 10000000;
  const held = {};
  let reserved = 0;
  for (const o of orders) {
    if (o.status === "pending" && o.side === "buy")
      reserved += o.qty * o.cap + api.fee(o.qty * o.cap);
    if (o.status !== "filled") continue;
    assert(o.filled_tick >= o.tick);
    const dir = o.side === "buy" ? 1 : -1;
    if (o.cap) assert((o.price - o.cap) * dir <= 0);
    cash -= dir * o.qty * o.price + o.fee;
    held[o.symbol] = (held[o.symbol] || 0) + o.qty * dir;
  }
  assert.equal(b.cash, cash);
  assert.equal(b.reserved, reserved);
  assert.equal(b.available, cash - reserved);
  assert(b.available >= 0);
  for (const h of b.holdings) assert.equal(h.qty, held[h.symbol]);
  assert.equal(
    b.cash + b.holdings.reduce((n, h) => n + h.basis, 0),
    10000000 + b.realized,
  );
  assert.equal(
    (
      await tx((q) =>
        q.rows("select symbol from watchlist where owner=?", [id]),
      )
    )[0].symbol,
    "TERN",
  );
  assert.equal(
    (await tx((q) => q.rows("select amount from xp where owner=?", [id])))[0]
      .amount,
    40,
  );
  return b;
}
(async () => {
  disable();
  await tx((q) =>
    q.run("insert into settings values('market_rules',?)", [JSON.stringify(r)]),
  );
  const users = ["a", "b", "c"];
  for (const [i, id] of users.entries()) {
    await setup(id);
    await submit(orig, id, ticket("PRSM", 20 + i, "buy", start - 1500));
    await submit(orig, id, ticket("KORA", 3 + i, "buy", start - 300));
    await submit(orig, id, ticket("PRSM", 2, "sell", start - 33));
    await submit(
      orig,
      id,
      ticket(
        "PRSM",
        3,
        "buy",
        start,
        v4.execution(companies[0], start, "buy", r) - 1,
      ),
    );
    await submit(
      orig,
      id,
      ticket(
        "KORA",
        2,
        "sell",
        start,
        v4.execution(companies[3], start, "sell", r) + 1,
      ),
    );
    await submit(orig, id, ticket("TERN", 1, "buy", start, 1));
    await submit(orig, id, ticket("PRSM", 3, "sell", start, 999990));
  }
  const before = await Promise.all(users.map((id) => reconcile(orig, id))),
    old = await Promise.all(users.map(history));
  enable();
  const first = exchangeSnapshot(start, r);
  for (const [j, c] of companies.entries())
    assert.equal(
      first[j].price,
      synthetic(73, r.version, 180).quote(c, start).close,
    );
  for (const [i, id] of users.entries()) {
    await tx((q) => v4.settle(q, id, start));
    assert.deepEqual(await reconcile(v4, id), before[i]);
    assert.equal(before[i].pending.length, 4);
    await assert.rejects(
      submit(v4, id, ticket("PRSM", 18 + i, "sell", start)),
      /Insufficient/,
    );
    const a = ticket("LUMA", 5, "buy", start + 25);
    assert.equal(
      new Set(
        await Promise.all(Array.from({ length: 8 }, () => submit(v4, id, a))),
      ).size,
      1,
    );
    await submit(v4, id, ticket("LUMA", 2, "sell", start + 29));
    await tx((q) => v4.settle(q, id, start + 1441));
    const b = await reconcile(v4, id);
    assert.equal(b.pending.length, 0);
    const h = await history(id);
    assert.equal(h.length, 9);
    assert.deepEqual(
      h.filter((o) => o.tick < start),
      old[i].filter((o) => o.tick < start),
    );
    console.log(
      id,
      "transition results",
      h
        .filter((o) => o.tick === start)
        .map((o) => [
          o.side,
          o.status,
          o.filled_tick ? o.filled_tick - start : null,
        ]),
      "cash",
      b.cash,
    );
  }
  const after = await Promise.all(users.map((id) => reconcile(v4, id))),
    saved = await Promise.all(users.map(history));
  const at = start + 1442;
  const mark = exchangeSnapshot(at, r);
  disable();
  const legacy = exchangeSnapshot(at, r);
  for (const [i, id] of users.entries()) {
    await tx((q) => orig.settle(q, id, at));
    assert.deepEqual(await reconcile(orig, id), after[i]);
    assert.deepEqual(await history(id), saved[i]);
    const delta = after[i].holdings.reduce(
      (sum, h) =>
        sum +
        h.qty *
          (legacy.find((c) => c.symbol === h.symbol).price -
            mark.find((c) => c.symbol === h.symbol).price),
      0,
    );
    console.log("rollback mark change paise", id, delta);
  }
  enable();
  assert.deepEqual(exchangeSnapshot(at, r), mark);
  for (const id of users)
    assert.deepEqual(await history(id), saved[users.indexOf(id)]);
  console.log("rollback & restoration pass");
  for (const n of []) {
    const id = "stress" + n;
    await setup(id);
    await tx(async (q) => {
      for (let i = 0; i < n; i++) {
        const oid = uuid();
        await q.run(
          "insert into orders(id,owner,request_id,symbol,side,kind,qty,cap,status,tick) values(?,?,?,?,'buy','limit',1,1,'pending',?)",
          [oid, id, uuid(), companies[i % 10].symbol, start + 1],
        );
      }
    });
    const t = performance.now();
    await tx((q) => v4.settle(q, id, start + 1500 * n + 20));
    const dt = performance.now() - t;
    assert.equal((await read(v4, id)).reserved, 0);
    console.log(n, "simultaneous worst unfilled", dt.toFixed(1));
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
