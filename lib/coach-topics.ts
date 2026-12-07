// Aliases use the same world and objective order as the reviewed curriculum.
export const topicAliases = [
  [
    "needs wants|essential spending",
    "income|expenses|income and expenditure",
    "budget|budgeting|monthly budget",
    "variable allowance|pocket money|irregular income",
    "opportunity cost|trade off",
    "savings target|financial goal",
  ],
  [
    "saving habit|save regularly",
    "emergency fund|cash buffer|rainy day fund",
    "simple interest|simple intrest",
    "compound interest|compounding|compounded|cagr|compound annual growth rate",
    "inflation|purchasing power|real return|time value of money",
  ],
  [
    "savings account|current account|bank account",
    "upi|bhim|upi pin|receive money",
    "fixed deposit|recurring deposit|fd|rd",
    "bank statement|bank balance|available balance|credits and debits",
    "otp|phishing|bank fraud|scam",
  ],
  [
    "emi|loan repayment|instalment|installment|loan",
    "interest rate|flat rate|reducing balance|apr",
    "credit card|minimum payment|statement balance|credit card debt",
    "cibil|credit score|credit history",
    "debt repayment|debt avalanche|debt snowball",
  ],
  [
    "saving and investing|save or invest",
    "bond|bonds|asset class|government securities|equity and debt",
    "sip|mutual fund|mutual funds|systematic investment plan",
    "etf|etfs|index fund|expense ratio|tracking error",
    "investment returns|investment return|risk and return|expected return",
  ],
  [
    "company ownership|share ownership|equity share|voting rights",
    "nse|bse|stock exchange",
    "nifty|sensex|index benchmark",
    "market cap|market capitalization|market capitalisation",
    "ipo|dividend|stock split|share split|corporate action",
  ],
  [
    "profit|margin|gross margin|net margin|revenue|profit margin|gross profit",
    "balance sheet|assets|liabilities|shareholders equity",
    "cash flow|cashflow|income statement|financial statement|cash flow statement",
    "business model|revenue model",
    "valuation|business valuation|p e ratio|discounted cash flow|dcf",
  ],
  [
    "market order|limit order|buy limit|sell limit",
    "bid|ask price|bid ask spread|liquidity|bid ask",
    "candlestick|candlesticks|ohlc|trading volume",
    "support and resistance|technical analysis|price trend",
    "slippage|transaction cost|trading fees|break even trade",
  ],
  [
    "diversification|asset allocation|portfolio|correlation|concentration",
    "position size|position sizing",
    "drawdown|volatility|portfolio drawdown",
    "risk reward|risk reward ratio|risk to reward",
    "leverage|derivatives|stop loss|confirmation bias",
  ],
  [
    "supply and demand|law of demand|law of supply|demand and supply",
    "gdp|nominal gdp|real gdp|price index",
    "rbi|repo rate|monetary policy|reserve bank",
    "fiscal policy|public debt|budget deficit|fiscal deficit",
    "exchange rate|exchange rates|forex|currency|rupee depreciation|economic cycle",
  ],
  [
    "customer research|customer problem|product research",
    "variable cost|unit economics|contribution margin|pricing",
    "customer acquisition|cac|customer acquisition cost",
    "break even|breakeven|cash timing|working capital",
    "startup funding|venture capital|equity funding|seed funding",
  ],
  [
    "prioritize goals|prioritise goals|goal priority",
    "insurance|deductible|tax basics|income tax",
    "retirement|pension|retirement planning",
    "wealth preservation|capital preservation|liquidity buffer",
    "lifestyle inflation|responsible investing|lifestyle creep",
  ],
] as const;

// Soft recommendations and coaching references. These never gate a lesson.
export const prerequisiteIds: Record<string, string> = {
  "1-3": "1-2",
  "1-4": "1-3",
  "1-6": "1-3",
  "2-2": "1-3",
  "2-3": "1-6",
  "2-4": "2-3",
  "2-5": "2-4",
  "3-2": "3-1",
  "3-3": "2-3",
  "3-4": "3-1",
  "4-1": "2-3",
  "4-2": "2-3",
  "4-3": "4-1",
  "4-5": "4-2",
  "5-2": "5-1",
  "5-3": "5-2",
  "5-4": "5-3",
  "5-5": "5-2",
  "6-3": "6-2",
  "6-4": "6-1",
  "6-5": "6-1",
  "7-2": "7-1",
  "7-3": "7-2",
  "7-5": "7-3",
  "8-2": "8-1",
  "8-3": "8-1",
  "8-4": "8-3",
  "8-5": "8-2",
  "9-1": "5-5",
  "9-2": "9-1",
  "9-3": "5-5",
  "9-4": "9-2",
  "9-5": "9-4",
  "10-2": "2-5",
  "10-3": "4-2",
  "10-4": "10-2",
  "10-5": "10-1",
  "11-2": "7-1",
  "11-3": "11-2",
  "11-4": "11-2",
  "11-5": "7-2",
  "12-1": "1-6",
  "12-2": "2-2",
  "12-3": "2-5",
  "12-4": "9-1",
  "12-5": "12-1",
};

type CoachingContrast = { simple: string; advanced: string };
export const teachingContrasts: Record<string, CoachingContrast> = {
  "1-3": {
    simple:
      "Give each rupee a job. Cover essentials, set something aside if you can, then decide what remains for extras.",
    advanced:
      "Under irregular income, compare a budget based on a low month with one based on the average. Keep fixed commitments affordable in a low month and test how large the buffer must be.",
  },
  "2-3": {
    simple:
      "Each year earns interest on the amount you started with. Earlier interest doesn’t go into that calculation.",
    advanced:
      "Compare equal principal, time and rate first. Withdrawing each year’s interest prevents interest on interest, so the ending deposit and the total cash received measure different things.",
  },
  "2-4": {
    simple:
      "Interest is added to your balance. Next year the bigger balance earns interest too.",
    advanced:
      "Compare equal rates and horizons using growth factors. To compare a nominal return with inflation, divide one growth factor by the other. Subtracting the rates is an approximation.",
  },
  "2-5": {
    simple:
      "If prices rise, the same ₹100 buys less. Compare what the money can buy today and later.",
    advanced:
      "Put both amounts in the same purchasing-power units. A 10% nominal gain with 5% inflation is 1.10 ÷ 1.05 − 1, about 4.76% in real terms.",
  },
  "3-3": {
    simple:
      "A fixed deposit starts with one deposit. A recurring deposit builds with many regular deposits.",
    advanced:
      "Compare the timing of each contribution and the actual maturity or early-withdrawal terms. Quoted annual rates alone cannot rank two schedules with different cash-flow dates.",
  },
  "4-1": {
    simple:
      "Each instalment pays some of what you borrowed plus interest. Compare the total, including any fees.",
    advanced:
      "With a reducing-balance loan and fixed instalments, early payments contain more interest. A longer tenure may lower the EMI while increasing total interest. Compare the cash flows as well as the rate.",
  },
  "4-3": {
    simple:
      "A credit card is borrowed money. Check the full amount owed, the due date, and the lender’s rules.",
    advanced:
      "Model each month as the starting balance plus interest and fees, less payments. A payment that only covers new charges cannot reduce the principal.",
  },
  "5-3": {
    simple:
      "A mutual fund is a basket of investments. A SIP is a calendar for putting money into it.",
    advanced:
      "Separate contributions from the change in value. Buying regularly can spread purchase prices while leaving the fund exposed to market losses. Personal returns depend on the timing of cash flows.",
  },
  "5-5": {
    simple:
      "Returns can be positive or negative. Risk is the uncertainty around the outcome and the possibility of loss.",
    advanced:
      "Weight each return by the money exposed to that asset. A gain needed to recover from a loss depends on the smaller balance, so a 20% loss needs a 25% recovery.",
  },
  "6-4": {
    simple:
      "Multiply the number of shares by the price of one share to estimate the market value of the equity.",
    advanced:
      "Hold total firm value constant and change only share count for a split. Market cap stays the same in that scenario. Valuing the whole operating business also requires considering the capital structure.",
  },
  "7-1": {
    simple:
      "Revenue is sales. Profit is what remains after the relevant costs. Margin compares profit with sales as a percentage.",
    advanced:
      "Compare margins using the same profit definition. Profit can rise while margin falls if revenue grows faster than profit. Gross margin tracks direct costs, while net margin includes other expenses.",
  },
  "7-3": {
    simple:
      "Profit records what the business earned. Cash flow tracks when cash actually arrived or left.",
    advanced:
      "A credit sale can increase revenue and receivables before it increases cash. Compare operating cash flow with earnings, and investigate working capital or non-cash expenses before drawing conclusions.",
  },
  "7-5": {
    simple:
      "A business is worth what its future benefits are judged to be worth today. Different assumptions can produce different values.",
    advanced:
      "Compare enterprise multiples with similar operating metrics and equity multiples with measures belonging to shareholders. Test the sensitivity of the estimate to growth, risk and debt assumptions.",
  },
  "8-1": {
    simple:
      "A market order seeks a trade. A limit order trades only within your price limit and may remain unfilled.",
    advanced:
      "Compare the cost of uncertain execution price with the cost of a possible unfilled order. A sell limit protects the minimum price while a buy limit protects the maximum.",
  },
  "9-1": {
    simple:
      "Spread exposure so one business or sector has less influence on the whole portfolio.",
    advanced:
      "Consider weighted losses and how exposures move together. Many holdings can still be concentrated if their returns respond to the same events.",
  },
  "10-2": {
    simple:
      "GDP measures how much an economy produces. Inflation measures how prices change across a basket of goods.",
    advanced:
      "Higher nominal output can reflect prices rather than production. A GDP deflator and a consumer price index use different baskets, so they can give different readings.",
  },
  "11-4": {
    simple:
      "Break-even is where sales cover variable and fixed costs. Each sale contributes the selling price minus variable cost.",
    advanced:
      "Check break-even units and cash timing separately. A business can reach accounting break-even yet need cash if customers pay later than suppliers.",
  },
};
