import { beforeAll, it, expect } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { transaction } from "../lib/db";
import { identify } from "../lib/identity";
import { book, place, fee, cancel } from "../lib/trading";
import { assign, seed, answer, createLesson } from "../lib/lessons";
import { groupAction, leagues } from "../lib/social";
let user: string, other: string;
const t = 41000000;
const ticket = (qty = 1) => ({
  symbol: "PRSM" as const,
  side: "buy" as const,
  kind: "market" as const,
  qty,
  cap: 0,
  tick: t,
  requestId: randomUUID(),
});
beforeAll(async () => {
  process.env.APP_MODE = "local";
  process.env.MQ_DATA_DIR = mkdtempSync(join(tmpdir(), "mq-test-"));
  await transaction(async (tx) => {
    await seed(tx);
    user = (await identify(tx, null, undefined, true)).id;
    other = (await identify(tx, null, undefined, true)).id;
  });
});
it("starts with exactly one lakh and rejects unsigned sessions", async () => {
  expect((await transaction((tx) => book(tx, user))).cash).toBe(10000000);
  await expect(
    transaction((tx) => identify(tx, null, "bogus")),
  ).rejects.toThrow("session");
});
it("serializes duplicate orders and protects assessment balances", async () => {
  const a = ticket(2);
  const ids = await Promise.all(
    Array.from({ length: 8 }, () => transaction((tx) => place(tx, user, a, t))),
  );
  expect(new Set(ids).size).toBe(1);
  const b = await transaction((tx) => book(tx, user));
  expect(b.holdings[0].qty).toBe(2);
  expect(b.cash + b.holdings[0].basis).toBe(10000000);
  await expect(
    transaction((tx) => place(tx, user, { ...a, qty: 3 }, t)),
  ).rejects.toThrow("already used");
  await expect(
    transaction((tx) => place(tx, user, ticket(99999), t)),
  ).rejects.toThrow("Insufficient");
  await expect(
    transaction((tx) => place(tx, user, ticket(), t + 3)),
  ).rejects.toThrow("expired");
  const sell = { ...ticket(1), side: "sell" as const };
  const [id] = await Promise.all([
    transaction((tx) => place(tx, user, sell, t)),
  ]);
  const [fill] = await transaction((tx) =>
    tx.rows<{ price: number }>("SELECT price FROM orders WHERE id=?", [id]),
  );
  const sold = await transaction((tx) => book(tx, user));
  expect(sold.realized).toBe(
    fill.price - fee(fill.price) - Math.round(b.holdings[0].basis / 2),
  );
  expect(sold.cash + sold.holdings[0].basis).toBe(10000000 + sold.realized);
  await expect(
    transaction((tx) => place(tx, user, { ...ticket(5), side: "sell" }, t)),
  ).rejects.toThrow("shares");
});
it("reserves and releases limit cash and isolates cancellation", async () => {
  const id = await transaction((tx) =>
    place(tx, user, { ...ticket(4), kind: "limit", cap: 100 }, t),
  );
  const b = await transaction((tx) => book(tx, user));
  expect(b.reserved).toBe(401);
  await expect(transaction((tx) => cancel(tx, other, id))).rejects.toThrow();
  await transaction((tx) => cancel(tx, user, id));
  expect((await transaction((tx) => book(tx, user))).reserved).toBe(0);
});
it("prevents concurrent overspend across distinct requests", async () => {
  const a = await Promise.allSettled(
    Array.from({ length: 10 }, () =>
      transaction((tx) => place(tx, other, ticket(70), t)),
    ),
  );
  expect(a.some((r) => r.status === "rejected")).toBe(true);
  const b = await transaction((tx) => book(tx, other));
  expect(b.available).toBeGreaterThanOrEqual(0);
  expect(b.cash + b.holdings[0].basis).toBe(10000000);
});
it("binds assignments, updates mastery and awards XP exactly once", async () => {
  await expect(transaction((tx) => assign(tx, user, "1-2"))).rejects.toThrow(
    "previous",
  );
  const l = await transaction((tx) => assign(tx, user, "1-1"));
  const right = createLesson("1-1", 0, 0).correct;
  await expect(
    transaction((tx) => answer(tx, other, l.id, right)),
  ).rejects.toThrow();
  expect(
    (await transaction((tx) => answer(tx, user, l.id, (right + 1) % 3))).ok,
  ).toBe(false);
  const results = await Promise.all(
    Array.from({ length: 4 }, () =>
      transaction((tx) => answer(tx, user, l.id, right)),
    ),
  );
  expect(results.reduce((n, r) => n + r.earned, 0)).toBe(40);
  expect((await transaction((tx) => assign(tx, user, "1-2"))).title).toBe(
    "Income and expenses",
  );
});
it("keeps private leagues scoped to opted-in adults", async () => {
  await expect(
    transaction((tx) => groupAction(tx, user, "create", "Study circle")),
  ).rejects.toThrow("adult");
  await transaction(async (tx) => {
    await tx.run("UPDATE profiles SET adult=1,share=1");
    await groupAction(tx, user, "create", "Study circle");
  });
  const [g] = await transaction((tx) => leagues(tx, user));
  expect(await transaction((tx) => leagues(tx, other))).toEqual([]);
  await transaction((tx) => groupAction(tx, other, "join", g.invite!));
  const [joined] = await transaction((tx) => leagues(tx, other));
  expect(joined.invite).toBeNull();
  expect(joined.members.length).toBe(2);
  await transaction((tx) => tx.run("UPDATE leagues SET expires='2000-01-01'"));
  await expect(
    transaction((tx) => groupAction(tx, other, "join", g.invite!)),
  ).rejects.toThrow("expired");
});
