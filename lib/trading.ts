import { randomUUID } from "node:crypto";
import { DomainError, type Tx } from "./db";
import { economy, modelFor } from "./economy";
import { companies, synthetic, tickNow, orderBook, type Company } from "./market";
import { z } from "zod";
export const orderInput = z
  .object({
    symbol: z.enum(companies.map((x) => x.symbol)),
    side: z.enum(["buy", "sell"]),
    kind: z.enum(["market", "limit"]),
    qty: z.number().int().min(1).max(100000),
    cap: z.number().int().min(0).max(100000000),
    requestId: z.uuid(),
    tick: z.number().int(),
  })
  .strict();
type Ticket = z.infer<typeof orderInput>;
export type Order = {
  id: string;
  symbol: string;
  qty: number;
  side: "buy" | "sell";
  kind: string;
  cap: number;
  price: number;
  fee: number;
  status: string;
  tick: number;
  filled_tick: number | null;
  request_id: string;
};
export type Holding = { symbol: string; qty: number; basis: number };
type Wallet = { cash: number; realized: number };
const ruleSchema = z.object({
  eventMinutes: z.coerce
    .number()
    .int()
    .refine(
      (n) => [30, 60, 90, 120, 180, 360].includes(n),
      "Unsupported event interval",
    )
    .default(180),
  version: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(1),
  seed: z.coerce.number().int().min(0).max(1000000),
  fee: z.coerce.number().int().min(0).max(200),
  slippage: z.coerce.number().int().min(0).max(200),
});
export async function marketRules(tx: Tx) {
  const [saved] = await tx.rows<{ value: string }>(
    "SELECT value FROM settings WHERE key='market_rules'",
  );
  if (saved) return ruleSchema.parse(JSON.parse(saved.value));
  const [existingFills] = await tx.rows("SELECT id FROM orders LIMIT 1");
  const rules = ruleSchema.parse({
    version: existingFills ? 1 : 3,
    eventMinutes: process.env.MARKET_EVENT_MINUTES || 180,
    seed: process.env.MARKET_SEED || 73,
    fee: process.env.MARKET_FEE_BPS || 10,
    slippage: process.env.MARKET_SLIPPAGE_BPS || 5,
  });
  await tx.run("INSERT INTO settings VALUES('market_rules',?)", [
    JSON.stringify(rules),
  ]);
  return rules;
}
type Rules = z.infer<typeof ruleSchema>;
export const fee = (gross: number, bps = 10) =>
  Math.ceil((gross * bps) / 10000);
export function execution(c: Company, t: number, side: string, rules: Rules, qty: number) {
  const model=modelFor(rules);
  if(model && t>model.start) {
    const prices=orderBook(economy(model).quote(c,t),qty,rules.slippage);
    return side==="buy" ? prices.buy : prices.sell;
  }
  const price = synthetic(rules.seed, rules.version, rules.eventMinutes).quote(
    c,
    t,
  ).close;
  return Math.round(
    price * (1 + ((side === "buy" ? 1 : -1) * rules.slippage) / 10000),
  );
}
export async function book(tx: Tx, owner: string, savedRules?: Rules) {
  const rules = savedRules ?? (await marketRules(tx));
  const [[w], holdings, pending] = await Promise.all([
    tx.rows<Wallet>("SELECT cash,realized FROM wallets WHERE owner=?", [owner]),
    tx.rows<Holding>(
      "SELECT symbol,qty,basis FROM holdings WHERE owner=? AND qty>0",
      [owner],
    ),
    tx.rows<Order>(
      "SELECT * FROM orders WHERE owner=? AND status='pending' ORDER BY tick,id",
      [owner],
    ),
  ]);
  const reserved = pending
    .filter((o) => o.side === "buy")
    .reduce((s, o) => s + o.qty * o.cap + fee(o.qty * o.cap, rules.fee), 0);
  return { ...w, holdings, reserved, available: w.cash - reserved, pending };
}
async function fill(
  tx: Tx,
  owner: string,
  o: Order,
  price: number,
  t: number,
  rules: Rules,
) {
  const [h] = await tx.rows<Holding>(
    "SELECT * FROM holdings WHERE owner=? AND symbol=?",
    [owner, o.symbol],
  );
  const gross = o.qty * price,
    cost = fee(gross, rules.fee),
    buy = o.side === "buy",
    oldQty = h?.qty ?? 0,
    oldBasis = h?.basis ?? 0;
  if (!buy && o.qty > oldQty) throw new DomainError("Insufficient shares");
  const basisUsed = buy
    ? 0
    : Number(
        (BigInt(oldBasis) * BigInt(o.qty) * 2n + BigInt(oldQty)) /
          (2n * BigInt(oldQty)),
      );
  const change = buy ? -(gross + cost) : gross - cost;
  await tx.run(
    "UPDATE wallets SET cash=cash+?,realized=realized+? WHERE owner=?",
    [change, buy ? 0 : change - basisUsed, owner],
  );
  await tx.run(
    "INSERT INTO holdings(owner,symbol,qty,basis) VALUES(?,?,?,?) ON CONFLICT(owner,symbol) DO UPDATE SET qty=excluded.qty,basis=excluded.basis",
    [
      owner,
      o.symbol,
      oldQty + (buy ? o.qty : -o.qty),
      oldBasis + (buy ? gross + cost : -basisUsed),
    ],
  );
  await tx.run(
    "UPDATE orders SET status='filled',price=?,fee=?,filled_tick=? WHERE id=?",
    [price, cost, t, o.id],
  );
}
export async function settle(
  tx: Tx,
  owner: string,
  t = tickNow(),
  savedRules?: Rules,
) {
  const pending = await tx.rows<Order & { last_tick: number | null }>(
    "SELECT o.*,c.last_tick FROM orders o LEFT JOIN order_checks c ON c.order_id=o.id WHERE o.owner=? AND o.status='pending' ORDER BY o.tick,o.id",
    [owner],
  );
  const rules = savedRules ?? (await marketRules(tx));
  const matches: { order: Order; price: number; tick: number }[] = [];
  for (const o of pending) {
    const c = companies.find((x) => x.symbol === o.symbol)!;
    // Legacy quotes repeat after a full cycle. New orders explicitly expire after one simulated day.
    const model = modelFor(rules);
    const transition = model ? Math.max(model.start + 1, o.tick) : Infinity;
    const expiry = transition + 1439;
    const end = Math.min(t, expiry);
    const legacyEnd = o.tick + (rules.version >= 3 ? 10080 : 720);
    const start = o.last_tick === null ? o.tick : o.last_tick + 1;
    for (let i = start; i <= end; i++) {
      if (i > legacyEnd && i < transition) {
        if (transition > end) break;
        i = transition;
      }
      const price = execution(c, i, o.side, rules, o.qty);
      if (o.side === "buy" ? price <= o.cap : price >= o.cap) {
        matches.push({ order: o, price, tick: i });
        break;
      }
    }
    if (t > expiry && !matches.some(({order})=>order.id===o.id)) {
      await tx.run("UPDATE orders SET status='cancelled' WHERE id=? AND status='pending'",[o.id]);
    }
    if (start <= end)
      await tx.run(
        "INSERT INTO order_checks VALUES(?,?) ON CONFLICT(order_id) DO UPDATE SET last_tick=excluded.last_tick",
        [o.id, end],
      );
  }
  // Orders can cross on different simulated minutes between two visits.
  matches.sort((a, b) => a.tick - b.tick);
  for (const match of matches)
    await fill(tx, owner, match.order, match.price, match.tick, rules);
}
export async function place(tx: Tx, owner: string, raw: Ticket, t = tickNow()) {
  const a = orderInput.parse(raw);
  const [prev] = await tx.rows<Order>(
    "SELECT * FROM orders WHERE owner=? AND request_id=?",
    [owner, a.requestId],
  );
  if (prev) {
    if (
      prev.symbol !== a.symbol ||
      prev.side !== a.side ||
      prev.qty !== a.qty ||
      prev.kind !== a.kind ||
      prev.cap !== a.cap
    )
      throw new DomainError("Request ID already used", 409);
    return prev.id;
  }
  if (a.tick > t || t - a.tick > 1)
    throw new DomainError("Quote expired. Refresh the exchange.", 409);
  if ((a.kind === "limit") !== a.cap > 0)
    throw new DomainError("Enter a valid limit price");
  await settle(tx, owner, t);
  const b = await book(tx, owner);
  const rules = await marketRules(tx);
  const price = execution(
    companies.find((c) => c.symbol === a.symbol)!,
    t,
    a.side,
    rules,
    a.qty,
  );
  const reserve = a.kind === "limit" ? a.cap : price;
  if (
    a.side === "buy" &&
    a.qty * reserve + fee(a.qty * reserve, rules.fee) > b.available
  )
    throw new DomainError("Insufficient available virtual cash");
  const held = b.holdings.find((h) => h.symbol === a.symbol)?.qty ?? 0;
  const locked = b.pending
    .filter((o) => o.symbol === a.symbol && o.side === "sell")
    .reduce((s, o) => s + o.qty, 0);
  if (a.side === "sell" && a.qty > held - locked)
    throw new DomainError("Insufficient available shares");
  const id = randomUUID();
  await tx.run(
    "INSERT INTO orders(id,owner,request_id,symbol,side,kind,qty,cap,status,tick) VALUES(?,?,?,?,?,?,?,?,'pending',?)",
    [id, owner, a.requestId, a.symbol, a.side, a.kind, a.qty, a.cap, t],
  );
  if (a.kind === "market") {
    const [o] = await tx.rows<Order>("SELECT * FROM orders WHERE id=?", [id]);
    await fill(tx, owner, o, price, t, rules);
  } else await settle(tx, owner, t);
  return id;
}
export async function cancel(tx: Tx, owner: string, id: string) {
  await settle(tx, owner);
  const [o] = await tx.rows<Order>(
    "SELECT status FROM orders WHERE id=? AND owner=?",
    [id, owner],
  );
  if (o?.status !== "pending")
    throw new DomainError("Only your pending orders can be cancelled");
  await tx.run("UPDATE orders SET status='cancelled' WHERE id=? AND owner=?", [
    id,
    owner,
  ]);
}
