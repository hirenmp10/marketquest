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
const { companies } = require(path.resolve("lib/market.ts")),
  { exchangeSnapshot, createEconomy } = require(path.resolve("lib/economy.ts"));
const rules = { seed: 73, version: 3, eventMinutes: 180 },
  start = 10000;
process.env.MARKET_MODEL_START = "10000";
const cold = [],
  warm = [];
let checked = 0,
  bytes = 0;
let lag1 = [],
  cs = [],
  cm = [];
function corr(a, b) {
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const x = avg(a),
    y = avg(b);
  return (
    avg(a.map((v, i) => (v - x) * (b[i] - y))) /
    Math.sqrt(avg(a.map((v) => (v - x) ** 2)) * avg(b.map((v) => (v - y) ** 2)))
  );
}
for (let i = 1; i <= 6; i++) {
  const key = "diagnostic-independent-model-key-fixture-only-" + i;
  const model = { ...rules, start, key, seed: 73 + i },
    engine = createEconomy(model),
    replica = createEconomy(model);
  const now = 36000,
    n = 60480,
    phases = {},
    abs = [],
    vol = [];
  let shock = 0,
    beats = 0,
    falls = 0,
    maxDD = 0,
    gaps = 0;
  const r = [0, 8, 3].map((j) => {
    const c = companies[j];
    let old = engine.quote(c, now - 1).close,
      peak = old;
    return Array.from({ length: n }, (_, k) => {
      const t = now + k,
        bar = engine.quote(c, t),
        { low, open, close: x, high, volume } = bar,
        v = Math.log(x / old);
      assert(
        low > 0 &&
          low <= Math.min(open, x) &&
          Math.max(open, x) <= high &&
          volume >= 0 &&
          Object.values(bar).every(Number.isSafeInteger),
      );
      if (k % 360 === 0) assert.deepEqual(bar, replica.quote(c, t));
      if (j === 0) {
        if (k % 360 === 0) {
          const { name, pressure } = engine.regime(t);
          phases[name] = (phases[name] || 0) + 1;
          if (pressure < -0.03) shock++;
        }
        if (k % 180 === 0 && engine.report(c, t).surprise > 0) {
          beats++;
          if (x < old) falls++;
        }
        if (open !== old) gaps++;
        peak = Math.max(x, peak);
        maxDD = Math.max(maxDD, 1 - x / peak);
        vol.push(volume);
        abs.push(Math.abs(v));
      }
      old = x;
      return v;
    });
  });
  assert.equal(Object.keys(phases).length, 3);
  const lag = (v, h) => corr(v.slice(h), v.slice(0, -h));
  console.log(
    JSON.stringify({
      i,
      phases,
      shock,
      beats,
      falls,
      gaps,
      maxDD,
      lag1: lag(r[0], 1),
      lagWeek: lag(r[0], 10080),
      same: corr(r[0], r[1]),
      cross: corr(r[0], r[2]),
      cluster: lag(abs, 1),
      volume: corr(abs, vol),
    }),
  );
}
