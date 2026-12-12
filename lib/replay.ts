import { createHmac, randomBytes } from "node:crypto";
import { z } from "zod";
import { DomainError } from "./db";
import { fee } from "./trading";
import { orderBook } from "./market";

export function corporateAction(
  cash: number,
  qty: number,
  price: number,
  action: "split" | "dividend",
) {
  if (action === "split") {
    // Quote in whole paise and pay the rounding remainder in cash.
    return {
      cash: cash + qty * (price % 2),
      qty: qty * 2,
      price: Math.floor(price / 2),
    };
  }
  const dividend = Math.min(100, price - 1);
  return { cash: cash + qty * dividend, qty, price: price - dividend };
}
const cases = [
  [
    "Recession",
    "Households cut spending. A retailer still has rent to pay.",
    -0.026,
    0.025,
  ],
  [
    "Market crash",
    "Selling accelerates and fewer buyers quote prices.",
    -0.105,
    0.065,
  ],
  [
    "Recovery",
    "Orders return, but suppliers want earlier payment.",
    0.034,
    0.036,
  ],
  [
    "Rising rates",
    "Debt refinances at a higher rate. Compare interest and operating profit.",
    -0.015,
    0.021,
  ],
  [
    "Sector boom",
    "A new industrial contract lifts demand across suppliers.",
    0.038,
    0.032,
  ],
  [
    "Earnings disappointment",
    "Profit grew 4% while investors had expected 12%.",
    -0.055,
    0.045,
  ],
  [
    "Speculative bubble",
    "Optimism outruns cash flow. Buyers disagree over valuation.",
    0.065,
    0.075,
  ],
  [
    "Liquidity shortage",
    "Thin trading widens the spread and increases execution costs.",
    -0.012,
    0.046,
  ],
] as const;
export const replayNames = cases.map(([name]) => name);
const state = z.object({
  index: z.number().int().min(0).max(7),
  nonce: z.string().length(24),
  step: z.number().int().min(0).max(6),
  cash: z.number().int().nonnegative(),
  qty: z.number().int().nonnegative(),
  values: z.array(z.number().int().positive()).max(7),
  prices: z.array(z.number().int().positive()).max(7),
});
const input = z.union([
  z.object({ index: state.shape.index }).strict(),
  z
    .object({
      prior: state,
      signature: z.string().length(64),
      decision: z.enum(["Buy one", "Hold", "Sell one"]),
      reason: z.string().trim().min(8).max(200),
    })
    .strict(),
]);
const localKey = randomBytes(32).toString("hex");
function signingKey() {
  const key =
    process.env.MARKET_MODEL_KEY ||
    (process.env.APP_MODE === "local" || process.env.NODE_ENV === "test"
      ? localKey
      : undefined);
  if (!key) throw new DomainError("Replay is unavailable.", 503);
  return key;
}
export function scenarioCursor(
  owner: string,
  id: string,
  minute: number,
  token?: string,
) {
  const sign = (at: number) =>
    createHmac("sha256", signingKey())
      .update(JSON.stringify(["saved", owner, id, at]))
      .digest("hex");
  if (minute !== 0 && token !== sign(minute))
    throw new DomainError("Restart the saved scenario.", 409);
  return sign(minute + 1);
}
export function replay(owner: string, raw: unknown) {
  const request = input.parse(raw);
  const key = signingKey();
  const sign = (data: unknown) =>
    createHmac("sha256", key)
      .update("replay/" + owner + "/" + JSON.stringify(data))
      .digest("hex");
  const current =
    "prior" in request
      ? request.prior
      : {
          index: request.index,
          nonce: randomBytes(12).toString("hex"),
          step: 0,
          cash: 100000,
          qty: 2,
          values: [120000],
          prices: [10000],
        };
  const [name, brief, trend, risk] = cases[current.index];
  const depth = current.index === 7 ? 45 : current.index === 1 ? 160 : 1500;
  const book = (close: number) =>
    orderBook(
      {
        open: close,
        high: close,
        low: close,
        close,
        volume: depth,
        tick: current.step,
      },
      1,
      5,
    );
  let outcome = "Pause here and examine the spread before deciding.";
  if ("prior" in request) {
    if (sign(current) !== request.signature || current.step >= 6)
      throw new DomainError("Restart this replay.", 409);
    const price = current.prices.at(-1)!;
    const { buy, sell } = book(price);
    const delta =
      request.decision === "Buy one"
        ? 1
        : request.decision === "Sell one"
          ? -1
          : 0;
    const fill = delta === 1 ? buy : sell;
    const cost = delta * fill + (delta ? fee(fill) : 0);
    if (current.cash < cost || current.qty + delta < 0)
      throw new DomainError("Check your replay cash and shares.");
    current.cash -= cost;
    current.qty += delta;
    current.step++;
    const shock =
      parseInt(sign([current.nonce, current.step]).slice(0, 8), 16) / 2 ** 32;
    const drift =
      current.index === 6 && current.step > 3
        ? -0.09
        : current.index === 1 && current.step > 2
          ? 0.025
          : trend;
    const action =
      current.step === 3 && current.index === 4
        ? "split"
        : current.step === 3 && current.index === 2
          ? "dividend"
          : undefined;
    const adjusted = action
      ? corporateAction(current.cash, current.qty, price, action)
      : { cash: current.cash, qty: current.qty, price };
    current.cash = adjusted.cash;
    current.qty = adjusted.qty;
    const next = Math.round(
      adjusted.price * Math.exp(drift + risk * (shock - 0.5) * 4),
    );
    current.prices.push(next);
    current.values.push(current.cash + next * current.qty);
    outcome =
      (action === "split"
        ? "A 2-for-1 split doubled shares and halved the quote. Paise rounding went to cash. "
        : action === "dividend"
          ? "A ₹1 per share dividend moved from the quote to cash. "
          : "") +
      "The adjusted quote " +
      (next >= adjusted.price ? "rose" : "fell") +
      " " +
      Math.abs((next / adjusted.price - 1) * 100).toFixed(2) +
      "%. " +
      (delta
        ? "Execution included the spread, slippage and a fee. "
        : "Holding incurred no fee. ") +
      "Would your reason still make sense if the move reversed?";
  }
  const price = current.prices.at(-1)!;
  return {
    prior: current,
    signature: sign(current),
    name,
    brief,
    outcome,
    price,
    ...book(price),
    equity: current.cash + current.qty * price,
  };
}
export type Replay = ReturnType<typeof replay>;
