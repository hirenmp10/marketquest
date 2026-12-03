import { type Candle, type Company, type MarketProvider } from "./market";
import { z } from "zod";
const candle = z
  .object({
    tick: z.number().int(),
    open: z.number().int().positive(),
    close: z.number().int().positive(),
    high: z.number().int().positive(),
    low: z.number().int().positive(),
    volume: z.number().int().nonnegative(),
  })
  .refine(
    (v) =>
      v.high >= Math.max(v.open, v.close) && v.low <= Math.min(v.open, v.close),
  );
export type DataRights = {
  provider: string;
  permissionRecord: string;
  delayMinutes: number;
};
export function historicalReplay(
  rows: Record<string, Candle[]>,
  rights: DataRights,
): MarketProvider {
  if (
    !rights.permissionRecord.trim() ||
    !rights.provider.trim() ||
    rights.delayMinutes < 0
  )
    throw Error("Documented replay rights are required");
  const data = new Map<string, Candle>();
  for (const [symbol, bars] of Object.entries(rows))
    for (const bar of bars)
      data.set(symbol + "/" + bar.tick, candle.parse(bar));
  return {
    label: "Historical replay · " + rights.provider,
    quote(c: Company, tick: number) {
      const v = data.get(c.symbol + "/" + tick);
      if (!v) throw Error("Replay quote unavailable");
      return v;
    },
  };
}
export interface LicensedQuoteProvider {
  rights: DataRights;
  getQuote(symbol: string): Promise<{
    pricePaise: number;
    asOf: string;
    provider: string;
    delayMinutes: number;
  }>;
}
export function marketEvent(t: number, duration = 180) {
  const events = [
    [
      "Expansion",
      "A fictional campus procurement programme lifts demand. Compare revenue growth with the costs of delivering new orders.",
    ],
    [
      "Earnings review",
      "Fictional companies report quarterly earnings. Revenue and cash collected can differ when customers pay later.",
    ],
    [
      "Supply squeeze",
      "A fictional logistics delay raises input costs. Watch how thinner margins can affect sectors differently.",
    ],
    [
      "Recovery",
      "A fictional transport corridor reopens. Consider why a lower delivery cost might change a business forecast.",
    ],
  ];
  const alternatives = [
    [
      "Expansion plans",
      "Fictional businesses consider opening stores during a strong market. Compare expected demand, setup costs, and the risk of taking on debt.",
    ],
    [
      "Interest rate review",
      "A fictional central bank raises rates. Compare how a more expensive loan could affect a company that plans to borrow.",
    ],
    [
      "Inflation pressure",
      "A fictional rise in essentials prices reduces household buying power. Compare which fictional industries might be more exposed.",
    ],
    [
      "Demand recovers",
      "A fictional slowdown eases. Consider whether a recovery in sales also improves cash flow when customers pay later.",
    ],
  ];
  const cycle = Math.floor(t / duration);
  const phase = ((cycle % events.length) + events.length) % events.length;
  return Math.floor(cycle / events.length) % 2
    ? alternatives[phase]
    : events[phase];
}

export function fictionalEarnings(
  company: Company,
  tick: number,
  period: number,
) {
  const cycle = Math.floor(tick / period);
  const base = company.base * 100000;
  const revenue = Math.round(
    base * (1 + 0.12 * Math.sin(cycle * 0.31 + company.base)),
  );
  const costs = Math.round(
    revenue * (0.75 + 0.08 * Math.cos(cycle * 0.21 + company.base)),
  );
  return { revenue, costs, profit: revenue - costs };
}
