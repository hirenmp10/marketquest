import { DomainError } from "./db";
import { createHmac } from "node:crypto";
import { companies, synthetic, type Company, type Candle } from "./market";

export type Model = {
  key: string;
  start: number;
  seed: number;
  version: number;
  eventMinutes: number;
};
export function modelFor(
  rules: Pick<Model, "seed" | "version" | "eventMinutes">,
): Model {
  const key = process.env.MQ_V4_SECRET;
  const start = Number(process.env.MQ_V4_EPOCH);
  if (
    !key ||
    key.length < 32 ||
    key.trim() !== key ||
    !Number.isSafeInteger(start) ||
    start < 1 ||
    start > Math.floor(Date.now() / 60000)
  )
    throw new DomainError(
      "Market configuration unavailable. Trading paused.",
      503,
    );
  return { ...rules, key, start };
}

export function marketPin(
  rules: Pick<Model, "version" | "seed" | "eventMinutes"> & {
    fee: number;
    slippage: number;
  },
) {
  const { key, start } = modelFor(rules);
  return createHmac("sha256", key)
    .update(
      JSON.stringify([
        "mq-v4",
        start,
        rules.version,
        rules.seed,
        rules.eventMinutes,
        rules.fee,
        rules.slippage,
      ]),
    )
    .digest("hex");
}
const bounded = (x: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, x));
const announcements = [
  "Customers bring forward orders",
  "A supplier delays shipments",
  "A product enters trials",
  "Management refinances debt",
  "A new process reduces waste",
  "Industry orders soften",
  "The company reports earnings",
  "Input costs rise",
];

export function createEconomy(model: Model) {
  const legacy = synthetic(model.seed, model.version, model.eventMinutes);
  // Independent keyed streams. Neither simulation key nor unobserved draws leave the server.
  const cache = new Map<string, Buffer>();
  function random(stream: string, t: number, offset = 0) {
    const name = stream + "/" + t;
    let bytes = cache.get(name);
    if (!bytes) {
      bytes = createHmac("sha256", model.key).update(name).digest();
      if (cache.size >= 16384) cache.clear();
      cache.set(name, bytes);
    }
    return (bytes.readUInt32LE(offset * 4) + 0.5) / 4294967296;
  }
  function normal(stream: string, t: number, pair = 0) {
    return (
      Math.sqrt(-2 * Math.log(random(stream, t, pair * 2))) *
      Math.cos(Math.PI * 2 * random(stream, t, pair * 2 + 1))
    );
  }
  // A Gaussian midpoint bridge gives random access to a continuous, non-looping
  // path. Independent endpoints have half the variance of a block increment.
  function factor(stream: string, t: number) {
    const block = 2048;
    let left = Math.floor(t / block) * block,
      width = block;
    let a = normal(stream, left) * 32,
      b = normal(stream, left + block) * 32;
    while (left !== t && width > 1) {
      const mid = left + width / 2;
      const volatility = 0.55 + 1.1 * random("risk", Math.floor(mid / 48));
      const z =
        (a + b) / 2 + normal(stream, mid) * Math.sqrt(width) * 0.5 * volatility;
      if (t < mid) b = z;
      else {
        a = z;
        left = mid;
      }
      width /= 2;
    }
    return a;
  }
  function report(c: Company, t: number) {
    const period = Math.floor(t / 180);
    const i = companies.indexOf(c);
    const firm = "results/" + c.symbol;
    const growth = 3 + 3 * normal("macro", period);
    const inflation = bounded(4 + 2 * normal("macro", period, 1), 0.2, 12);
    const rate = bounded(
      3 + inflation * 0.55 + normal("macro", period, 2),
      1,
      15,
    );
    const commodity = normal("macro", period, 3);
    const demand =
      growth - 0.4 * (rate - 5) + normal("sector/" + c.sector, period);
    const event = Math.floor(random(firm, period, 7) * announcements.length);
    const debt = Math.round(c.base * (1800 + 300 * i));
    const baseSales = c.base * 10000;
    const sales = Math.round(
      baseSales *
        bounded(
          1 +
            demand * 0.012 +
            normal(firm, period) * 0.025 +
            (event === 0
              ? 0.055
              : event === 1 || event === 5
                ? -0.05
                : event === 2
                  ? 0.025
                  : 0),
          0.5,
          1.6,
        ),
    );
    const costPressure =
      commodity * (c.sector === "Energy" ? -0.01 : 0.004 + 0.002 * (i % 4));
    const margin = bounded(
      0.16 +
        0.012 * (i % 4) -
        costPressure -
        inflation * 0.002 +
        normal(firm, period, 1) * 0.012 +
        (event === 4 ? 0.025 : event === 7 || event === 1 ? -0.023 : 0),
      0.02,
      0.4,
    );
    const costs = Math.round(sales * (1 - margin));
    const profit = sales - costs;
    const interest = Math.round(
      (debt * (rate + (event === 3 ? 0.5 : 2))) / 100,
    );
    const cashFlow =
      profit -
      interest -
      Math.round(sales * (0.04 + random(firm, period, 4) * 0.05));
    const expected = Math.round(
      baseSales * (0.15 + 0.012 * (i % 4) + 0.024 * normal(firm, period, 3)) -
        debt * 0.075,
    );
    const surprise = (profit - interest - expected) / baseSales;
    const sentiment = normal(firm, period, 2);
    const pressure = bounded(
      0.34 * surprise +
        0.009 * sentiment +
        0.0009 * demand +
        0.04 * (cashFlow / baseSales - 0.07) -
        0.001 * (rate - 5),
      -0.08,
      0.08,
    );
    return {
      growth,
      inflation,
      rate,
      demand,
      commodity,
      debt,
      revenue: sales,
      costs,
      profit,
      interest,
      cashFlow,
      expected,
      surprise,
      sentiment,
      pressure,
      headline: announcements[event],
    };
  }
  function regime(t: number) {
    const phase = Math.floor(t / 360);
    const drift = Math.floor(random("regime", phase) * 3) - 1;
    const shock = random("regime", phase, 1) < 0.095 ? -0.052 : 0;
    const elapsed = t - phase * 360;
    const previous = random("regime", phase - 1, 1) < 0.095 ? -0.052 : 0;
    const priorDrift = Math.floor(random("regime", phase - 1) * 3) - 1;
    return {
      name: drift > 0 ? "Bull" : drift < 0 ? "Bear" : "Sideways",
      pressure:
        0.000055 * (priorDrift * (360 - elapsed) + drift * elapsed) +
        shock * Math.exp(-elapsed / 110) +
        previous * Math.exp(-(elapsed + 360) / 110),
    };
  }
  function logValue(c: Company, t: number) {
    const beta = 0.75 + (companies.indexOf(c) % 5) * 0.13;
    return (
      beta * (0.00125 * factor("market", t) + regime(t).pressure) +
      0.0011 * factor("sector-price/" + c.sector, t) +
      0.00155 * factor("firm/" + c.symbol, t) +
      report(c, t).pressure
    );
  }
  const bridge = new Map<string, number>();
  function close(c: Company, t: number) {
    if (t <= model.start) return legacy.quote(c, t).close;
    let anchor = bridge.get(c.symbol);
    if (anchor === undefined) {
      anchor =
        Math.log(legacy.quote(c, model.start).close / c.base) -
        logValue(c, model.start);
      bridge.set(c.symbol, anchor);
    }
    const log = logValue(c, t) + anchor * Math.exp(-(t - model.start) / 4096);
    return Math.max(100, Math.round(c.base * Math.exp(bounded(log, -2, 2))));
  }
  // Only public observations. Limit the working set across independent requests.
  const candles = new Map<string, Candle>();
  function quote(c: Company, t: number): Candle {
    const id = c.symbol + "/" + t;
    const known = candles.get(id);
    if (known) return known;
    const bar = Object.freeze(makeCandle(c, t));
    if (candles.size >= 18000) candles.clear();
    candles.set(id, bar);
    return bar;
  }
  function makeCandle(c: Company, t: number): Candle {
    if (t <= model.start) return legacy.quote(c, t);
    const prior =
        candles.get(c.symbol + "/" + (t - 1))?.close ?? close(c, t - 1),
      last = close(c, t);
    const stream = "book/" + c.symbol;
    const open =
      t % 180 === 0 ? Math.round(prior + (last - prior) * 0.8) : prior;
    const move = Math.abs(last / prior - 1);
    const liquidity = 0.5 + random(stream, Math.floor(t / 30), 2);
    const volume = Math.round(
      (400 + 500 * random(stream, t, 3) + 180000 * move) * liquidity,
    );
    const high = Math.ceil(
      Math.max(open, last) * (1 + 0.002 * random(stream, t)),
    );
    const low = Math.floor(
      Math.min(open, last) * (1 - 0.002 * random(stream, t, 1)),
    );
    return { tick: t, open, close: last, high, low, volume };
  }
  return { quote, report, regime };
}
let shared:
  { model: Model; engine: ReturnType<typeof createEconomy> } | undefined;
export function economy(model: Model) {
  if (
    !shared ||
    Object.entries(model).some(
      ([k, v]) => shared?.model[k as keyof Model] !== v,
    )
  )
    shared = { model, engine: createEconomy(model) };
  return shared.engine;
}

export function exchangeSnapshot(
  t: number,
  rules: Pick<Model, "seed" | "version" | "eventMinutes">,
) {
  const model = modelFor(rules);
  const engine = model && t > model.start ? economy(model) : undefined;
  const provider =
    engine ?? synthetic(rules.seed, rules.version, rules.eventMinutes);
  return companies.map((c) => {
    const bars = Array.from({ length: 96 }, (_, i) =>
      provider.quote(c, t - 95 + i),
    );
    const price = bars[95].close;
    return {
      ...c,
      bars,
      price,
      change: 100 * (price / bars[35].close - 1),
      report: engine?.report(c, t),
      previous: engine?.report(c, t - 180),
      regime: engine?.regime(t).name,
    };
  });
}
