import { references } from "./references.ts";
// Approved teaching references are intentionally time-independent.
export const worlds = [
  [
    "Money Explorer",
    "Budgeting & everyday choices",
    "Money is a tool for exchanging and storing value. A need supports essentials such as food or transport. A want can wait. A budget assigns income to essentials, savings and choices. Choosing one use for money gives up another opportunity.",
    "Needs and wants|Income and expenses|Your first budget|Variable allowances|Opportunity cost|Setting financial goals",
  ],
  [
    "Savings Village",
    "Build your safety net",
    "Saving regularly builds a buffer for unexpected costs. Simple interest earns on principal alone. Compound interest also earns on accumulated interest. Rising prices reduce the purchasing power of money.",
    "Saving habits|Emergency funds|Simple interest|Compound interest|Inflation and time value",
  ],
  [
    "Banking District",
    "Accounts & digital payments",
    "Savings accounts hold accessible deposits. A recurring deposit builds savings through repeated instalments. An FD commits a lump sum for a term. UPI PINs authorize debits and must stay private.",
    "Savings and current accounts|UPI payments|Fixed and recurring deposits|Banking terminology|Fraud awareness",
  ],
  [
    "Credit Kingdom",
    "Borrowing with care",
    "Borrowing creates a repayment obligation. An EMI combines principal and interest. Compare total repayment and fees as well as monthly affordability. Repaying on time matters to credit history.",
    "Loans and EMI|Interest rates|Credit cards|Credit scores|Debt repayment",
  ],
  [
    "Investor Island",
    "Assets & long-term planning",
    "Shares represent ownership, bonds represent lending and mutual funds pool investments. A SIP is a schedule of contributions. Diversification spreads exposure but cannot guarantee a gain.",
    "Saving versus investing|Asset classes and bonds|Mutual funds and SIPs|Index funds and ETFs|Risk and return",
  ],
  [
    "Stock City",
    "Understand the exchange",
    "Shares are units of company ownership. Market capitalization equals share price times outstanding shares. NSE and BSE operate exchanges. Indices track baskets. IPOs issue shares and dividends distribute cash.",
    "Company ownership|NSE and BSE|Nifty and Sensex|Market capitalization|IPOs and corporate actions",
  ],
  [
    "Business Empire",
    "Read a business",
    "Revenue measures sales. Profit deducts expenses. A balance sheet summarizes assets and liabilities at one date. Cash flow follows actual cash movement. Valuation depends on assumptions about future cash.",
    "Revenue and margins|Assets and liabilities|Income and cash flow|Business models|Fundamental valuation",
  ],
  [
    "Trading Arena",
    "Market mechanics",
    "A market order seeks an available price. A limit order sets the worst acceptable price but may never fill. Volume counts units exchanged. Candle bodies show open and close, wicks show extremes. Patterns cannot promise direction.",
    "Market and limit orders|Bid, ask and liquidity|Volume and candlesticks|Trends and technical limitations|Costs and slippage",
  ],
  [
    "Risk Fortress",
    "Protect your downside",
    "Concentration increases exposure to one outcome. Drawdown is the drop from a previous peak. Volatility measures variation. Stops can fill at worse prices. Leverage magnifies gains and losses.",
    "Allocation and diversification|Position sizing|Drawdown and volatility|Risk and reward|Bias, leverage and derivatives",
  ],
  [
    "Economics World",
    "Understand the economy",
    "Supply and demand influence prices. GDP measures final output. Inflation describes broad price growth. RBI uses monetary policy while government budgets shape fiscal policy. Exchange rates affect import prices.",
    "Supply and demand|GDP and inflation|RBI and interest rates|Fiscal policy and budgets|Exchange rates and cycles",
  ],
  [
    "Entrepreneur Valley",
    "Build a sustainable business",
    "Contribution per unit equals price minus variable cost. Fixed costs divided by contribution gives break-even units, rounded up. Customer acquisition, cash timing and funding affect survival even when sales grow.",
    "Customer problems and research|Pricing and unit economics|Customer acquisition|Cash flow and break-even|Startup funding",
  ],
  [
    "Financial Independence",
    "Plan for the long term",
    "Prioritize essential protection and resilient cash flow before optional goals. Insurance transfers specified risks. Taxes depend on applicable rules. Inflation and changing expenses affect long-term plans.",
    "Prioritizing goals|Insurance and tax basics|Retirement planning|Wealth preservation|Lifestyle inflation and responsible investing",
  ],
].map(([name, description, reference, topics], i) => ({
  id: i + 1,
  name,
  description,
  reference,
  topics: topics.split("|"),
}));
export const objectives = worlds.flatMap((w) =>
  w.topics.map((title, i) => ({
    id: w.id + "-" + (i + 1),
    title,
    world: w.id,
    index: i,
    reference: references[w.id - 1][i],
  })),
);
export const dayIST = (d = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
export const levelOf = (xp: number) => 1 + Math.floor(xp / 200);
export function reviewDay(score: number, now = new Date()) {
  return dayIST(
    new Date(
      now.valueOf() +
        [1, 2, 4, 8, 16][Math.min(4, Math.max(score, 0))] * 86400000,
    ),
  );
}
export function streakOf(days: string[], today = dayIST()) {
  const set = new Set(days);
  let count = 0;
  const time = Date.parse(today + "T00:00:00Z");
  let i = set.has(today) ? 0 : 1;
  for (; set.has(new Date(time - i * 86400000).toISOString().slice(0, 10)); i++)
    count++;
  return count;
}

export const explorerAvatars = [
  "Compass",
  "Mountain",
  "Leaf",
  "Gem",
  "Trophy",
] as const;
export const avatarXp: Record<(typeof explorerAvatars)[number], number> = {
  Compass: 0,
  Mountain: 0,
  Leaf: 0,
  Gem: 80,
  Trophy: 200,
};
