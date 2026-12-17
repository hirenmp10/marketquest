import { it, expect, vi } from "vitest";
import { createEconomy } from "../lib/economy";
import {
  companies,
  orderBook,
  synthetic,
  type MarketProvider,
} from "../lib/market";
import { corporateAction, replay, scenarioCursor } from "../lib/replay";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { transaction } from "../lib/db";
import { identify } from "../lib/identity";
import { book, place, settle, marketRules, execution } from "../lib/trading";
import { coach, coachQuestion } from "../lib/coach";
import { seed } from "../lib/lessons";

const model = {
  start: 10000,
  key: "controlled-test-only-01234567890123456789",
  seed: 73,
  version: 3,
  eventMinutes: 180,
};
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const rms = (a: number[]) => Math.sqrt(mean(a.map((x) => x * x)));
function correlation(a: number[], b: number[]) {
  const x = mean(a),
    y = mean(b);
  const dx = a.map((v) => v - x),
    dy = b.map((v) => v - y);
  return mean(dx.map((v, i) => v * dy[i])) / (rms(dx) * rms(dy));
}
function study(
  engine: Pick<MarketProvider, "quote">,
  n: number,
  start: number,
) {
  const returns: number[][] = [],
    prices: number[][] = [];
  const volume: number[] = [];
  // Long for one minute after a rise or a fall, then flat. No shorting.
  const trades = [[] as number[], [] as number[]];
  let previousBuy = 0,
    directionIndex = -1;
  let invalid = 0,
    gaps = 0,
    drawdown = 0;
  for (const company of [companies[0], companies[8], companies[3]]) {
    const values = [],
      path = [];
    let last = engine.quote(company, start - 1).close,
      peak = last;
    for (let i = 0; i < n; i++) {
      const bar = engine.quote(company, start + i);
      const { open, high, low, close } = bar;
      if (!(
        low > 0 &&
        low <= Math.min(open, close) &&
        high >= Math.max(open, close) &&
        bar.volume >= 0 &&
        Object.values(bar).every(Number.isSafeInteger)
      ))
        invalid++;
      if (company === companies[0]) {
        const book = orderBook(bar, 1, 5);
        const oldFill = typeof (engine as MarketProvider).label === "string";
        const sell = oldFill ? Math.round(close * 0.9995) : book.sell;
        const buy = oldFill ? Math.round(close * 1.0005) : book.buy;
        if (directionIndex >= 0)
          trades[directionIndex].push(
            (sell - Math.ceil(sell / 1000)) /
              (previousBuy + Math.ceil(previousBuy / 1000)) -
              1,
          );
        previousBuy = buy;
        directionIndex = close === last ? -1 : Number(close < last);
        volume.push(bar.volume);
        if (open !== last) gaps++;
        peak = Math.max(peak, close);
        drawdown = Math.max(drawdown, 1 - close / peak);
      }
      path.push(close);
      values.push(Math.log(close / last));
      last = close;
    }
    returns.push(values);
    prices.push(path);
  }
  const [a, sector, market] = returns,
    abs = a.map(Math.abs),
    sorted = [...a].sort((x, y) => x - y);
  const blocks = Array.from({ length: Math.floor(n / 60) }, (_, i) =>
    rms(a.slice(60 * i, 60 * i + 60)),
  );
  const direction = mean(a.slice(1).map((x, i) => Number(x * a[i] > 0)));
  const lag = (x: number[], k: number) =>
    correlation(x.slice(k), x.slice(0, -k));
  return {
    metrics: {
      invalid,
      gaps,
      drawdown,
      mean: mean(a),
      rms: rms(a),
      p01: sorted[Math.floor(n * 0.01)],
      p99: sorted[Math.floor(n * 0.99)],
      minHourRms: Math.min(...blocks),
      maxHourRms: Math.max(...blocks),
      sector: correlation(a, sector),
      market: correlation(a, market),
      volume: correlation(abs, volume),
      lag1: lag(a, 1),
      volatilityClustering: lag(abs, 1),
      lagWeek: lag(a, 10080),
      direction,
      momentum: mean(trades[0]),
      reversal: mean(trades[1]),
    },
    path: prices[0].slice(0, 1440),
  };
}
it("audits the old cycle against 120 fictional sessions with bounded random access", () => {
  const old = synthetic(73, 3, 180);
  const engine = createEconomy(model);
  expect(engine.quote(companies[0], 10000)).toEqual(
    old.quote(companies[0], 10000),
  );
  const start = 36000;
  const previous = study(old, 21600, start),
    current = study(engine, 21600, start);
  let positive = 0,
    down = 0;
  for (let i = 0; i < 120; i++) {
    const tick = start + 180 * i;
    for (const c of companies) {
      const r = engine.report(c, tick);
      expect(r.profit).toBe(r.revenue - r.costs);
      if (r.surprise > 0) {
        positive++;
        if (engine.quote(c, tick).close < engine.quote(c, tick - 1).close)
          down++;
      }
    }
  }
  expect(down).toBeGreaterThan(0);
  expect(down).toBeLessThan(positive);
  expect(previous.metrics.lagWeek).toBeCloseTo(1);
  expect(current.metrics.invalid).toBe(0);
  expect(current.metrics.gaps).toBeGreaterThan(10);
  expect(current.metrics.sector).toBeGreaterThan(current.metrics.market);
  expect(current.metrics.market).toBeGreaterThan(0);
  expect(Math.abs(current.metrics.lagWeek)).toBeLessThan(0.1);
  expect(current.metrics.volume).toBeGreaterThan(0.3);
  expect(Math.abs(current.metrics.lag1)).toBeLessThan(0.15);
  expect(current.metrics.volatilityClustering).toBeGreaterThan(0);
  if (process.env.MQ_METRICS)
    writeFileSync(
      process.env.MQ_METRICS,
      JSON.stringify({ previous, current, positive, down }),
    );
}, 60000);

it("keeps replay decisions separate, bound to one learner and free of future quotes", () => {
  const cursor = scenarioCursor("owner", "case", 0);
  expect(() => scenarioCursor("owner", "case", 1, cursor)).not.toThrow();
  expect(() => scenarioCursor("owner", "case", 2, cursor)).toThrow();
  expect(() => scenarioCursor("other", "case", 1, cursor)).toThrow();
  for (let index = 0; index < 8; index++) {
    let run = replay("a", { index });
    expect(run.prior.prices).toHaveLength(1);
    for (let i = 0; i < 6; i++) {
      const input = {
        prior: run.prior,
        signature: run.signature,
        decision: i % 2 ? "Sell one" : "Buy one",
        reason: "Compare risks and fees",
      };
      expect(() => replay("b", input)).toThrow();
      expect(() =>
        replay("a", { ...input, prior: { ...run.prior, cash: 2000000 } }),
      ).toThrow();
      run = replay("a", input);
      expect(run.prior.prices).toHaveLength(i + 2);
      expect(run.prior.values.at(-1)).toBe(run.equity);
      expect(run.equity).toBe(run.prior.cash + run.price * run.prior.qty);
      expect(run).toEqual(replay("a", input));
    }
  }
  for (const action of ["split", "dividend"] as const) {
    const a = corporateAction(10000, 7, 11001, action);
    expect(a.cash + a.qty * a.price).toBe(10000 + 7 * 11001);
  }
});

it("uses the same book for immediate and conditional fills and releases expired reserves", async () => {
  vi.stubEnv("APP_MODE", "local");
  vi.stubEnv("MQ_DATA_DIR", mkdtempSync(join(tmpdir(), "economy-")));
  vi.stubEnv("MQ_V4_SECRET", model.key);
  vi.stubEnv("MQ_V4_EPOCH", String(model.start));
  try {
    const owner = await transaction(async (tx) => {
      await seed(tx);
      return (await identify(tx, null, undefined, true)).id;
    });
    const rules = await transaction(marketRules);
    const tick = 12000;
    const bar = createEconomy({ ...model, ...rules }).quote(companies[0], tick);
    const prices = orderBook(bar, 2, rules.slippage);
    expect(prices.bid).toBeLessThan(prices.ask);
    expect(execution(companies[0], tick, "buy", rules, 2)).toBe(prices.buy);
    const request = {
      symbol: "PRSM" as const,
      kind: "limit" as const,
      side: "buy" as const,
      qty: 2,
      cap: prices.buy,
      tick,
      requestId: randomUUID(),
    };
    await expect(
      transaction((tx) =>
        place(tx, owner, { ...request, tick: tick + 1 }, tick),
      ),
    ).rejects.toThrow("expired");
    const ids = await Promise.all(
      Array.from({ length: 5 }, () =>
        transaction((tx) => place(tx, owner, request, tick)),
      ),
    );
    expect(new Set(ids).size).toBe(1);
    const b = await transaction((tx) => book(tx, owner));
    expect(b.holdings[0].qty).toBe(2);
    const ask = (question: string, portfolio = false) =>
      transaction((tx) =>
        coach(tx, owner, coachQuestion.parse({ question, portfolio })),
      );
    expect(
      (await ask("Explain my portfolio concentration and fees", true)).text,
    ).toMatch(/100.0% of invested value/);
    expect(
      (await ask("Explain my portfolio concentration and fees")).text,
    ).not.toMatch(/100.0% of invested value/);
    expect((await ask("Should I buy PRSM?")).text).toContain("cannot give");
    expect((await ask("Why did Prism Circuitry fall?")).text).toContain(
      "announcement",
    );
    expect(b.cash + b.holdings[0].basis).toBe(10000000);
    await transaction((tx) =>
      place(tx, owner, { ...request, requestId: randomUUID(), cap: 1 }, tick),
    );
    expect(
      (await transaction((tx) => book(tx, owner))).reserved,
    ).toBeGreaterThan(0);
    await transaction((tx) => settle(tx, owner, tick + 1440));
    const after = await transaction((tx) => book(tx, owner));
    expect(after.available).toBe(b.cash);
    expect(after.pending).toHaveLength(0);
  } finally {
    vi.unstubAllEnvs();
  }
});

it("holds reservations across bounded passes, fills in time order and fails closed on configuration drift", async () => {
  vi.stubEnv("APP_MODE", "local");
  vi.stubEnv("MQ_DATA_DIR", mkdtempSync(join(tmpdir(), "mq-resume-")));
  vi.stubEnv("MQ_V4_EPOCH", String(model.start));
  vi.stubEnv("MQ_V4_SECRET", model.key);
  try {
    const owner = await transaction(async (tx) => {
      await seed(tx);
      const id = (await identify(tx, null, undefined, true)).id;
      await marketRules(tx);
      // Conditional orders submitted before their first crossing, including a tied minute across pages.
      for (let i = 0; i < 131; i++) {
        await tx.run(
          "INSERT INTO orders(id,owner,request_id,symbol,side,kind,qty,cap,status,tick) VALUES(?,?,?,'PRSM','buy','limit',1,50000,'pending',?)",
          [String(i).padStart(4, "0"), id, randomUUID(), 12100 + (i % 2)],
        );
      }
      return id;
    });
    const run = () => transaction((tx) => settle(tx, owner, 12102));
    expect(await run()).toBe(false);
    const reserved = await transaction((tx) => book(tx, owner));
    expect(reserved.holdings[0].qty).toBe(8);
    expect(reserved.reserved).toBe(123 * 50050);
    for (const [key, value] of [
      ["MQ_V4_SECRET", ""],
      ["MQ_V4_SECRET", "x".repeat(64)],
      ["MQ_V4_EPOCH", "10001"],
      ["MQ_V4_EPOCH", ""],
    ]) {
      const prev = process.env[key];
      vi.stubEnv(key, value);
      await expect(run()).rejects.toThrow(/Trading paused/);
      vi.stubEnv(key, prev);
    }
    expect(await transaction((tx) => book(tx, owner))).toEqual(reserved);
    let passes = 0;
    while (!(await run())) {
      expect(++passes).toBeLessThan(40);
      const h = await transaction((tx) =>
        tx.rows<{ tick: number; status: string }>(
          "SELECT tick,status FROM orders WHERE owner=? ORDER BY tick,id",
          [owner],
        ),
      );
      const first = h.findIndex((o) => o.status === "pending");
      if (first >= 0)
        expect(h.slice(first).every((o) => o.status === "pending")).toBe(true);
    }
    const done = await transaction((tx) => book(tx, owner));
    expect(done.holdings[0].qty).toBe(131);
    expect(done.reserved).toBe(0);
    expect(done.cash + done.holdings[0].basis).toBe(10000000);
    await Promise.all([run(), run()]);
    expect(await transaction((tx) => book(tx, owner))).toEqual(done);
  } finally {
    vi.unstubAllEnvs();
  }
});
