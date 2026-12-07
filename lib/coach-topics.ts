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
    "saving habit|save regularly|why should i save|why save",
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
    "company ownership|share ownership|equity share|voting rights|what is a stock|what is a share|what are stocks",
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

// Reviewed answers to common questions whose intent is narrower than a lesson title.
export const reviewedCoachAnswers: readonly [RegExp, string, string][] = [
  [/^what is money[?.! ]*$/i, "1-1",
    "Money is something people accept in payment. It lets us trade without swapping goods directly, compare prices in the same unit, and keep some buying power for later. For example, ₹50 can pay for a bus ride today or be saved for another ride."],
  [/^why (?:should i |do we )?save\b/i, "2-1",
    "Saving sets money aside for a later need, so a surprise cost is less likely to force you to borrow. Saving ₹100 from each of five allowances leaves ₹500 for books or an unexpected trip."],
  [/\bprofitable\b.*\brun out of cash\b|\bis revenue the same as cash flow\b/i, "7-3",
    "Profit measures sales earned minus costs, while cash flow tracks money arriving and leaving. A shop earns ₹4,000 profit when it makes a ₹12,000 credit sale and pays ₹8,000 in costs, yet its cash falls ₹8,000 until the customer pays. It still needs cash on hand to pay bills."],
  [/\brevenue growth\b.*\bprofit growth\b/i, "7-1",
    "Profit depends on both sales and costs. If sales rise from ₹1,000 to ₹1,100 while costs rise from ₹800 to ₹950, sales grew 10% but profit fell from ₹200 to ₹150."],
  [/\binflation\b.*\breal returns?\b/i, "2-5",
    "A real return measures growth in what your money can buy. If ₹100 grows to ₹110 and a basket that cost ₹100 now costs ₹105, divide 1.10 by 1.05 and subtract 1. The money buys about 4.76% more."],
  [/\bdiversification\b.*\b(?:all risk|market-wide losses|erase risk)\b/i, "9-1",
    "Diversification reduces the effect of trouble at any one company or sector. A recession can hurt many different companies at once, so a diversified portfolio can still lose value. For example, holding several sectors can spread company risk while all of them remain exposed to higher borrowing costs."],
  [/\b(?:market cap(?:itali[sz]ation)?|enterprise value)\b.*\b(?:enterprise value|market cap(?:itali[sz]ation)?)\b/i, "6-4",
    "Market capitalization is the value of the company's common shares. A simplified enterprise value adds debt and subtracts cash to estimate the value of the operating business. A company with ₹100 crore in market cap, ₹30 crore in debt and ₹10 crore in cash has about ₹120 crore in enterprise value under that simplified calculation."],
  [/\bfees?\b.*\b(?:long[- ]term returns?|two etfs?)\b/i, "5-4",
    "Fees reduce the amount left invested, so they reduce both today's balance and future compounding. If a fictional ₹10,000 grows 8% before an annual 1% fee on the ending balance, the first year ends at ₹10,692 after the fee. Compare total costs and tracking for investments with the same exposure."],
  [/\bmake money\b.*\bpoor investment decision\b|\bloss-making investment\b.*\bgood decision\b/i, "9-4",
    "One outcome can be lucky or unlucky. Judge a decision by the risks and probabilities known when you made it. For example, concentrating all your savings in a fictional company might pay off once, even though it exposed your whole plan to a single failure."],
  [/\bwhat is my cibil score\b/i, "4-4",
    "MarketQuest has no access to your credit report or score. A credit bureau estimates the score using information such as credit repayment history. You can check your own score through the bureau's official service."],
  [/\bpaying the minimum\b.*\b(?:avoid|interest)\b/i, "4-3",
    "A minimum payment can keep the account from being marked overdue, but the remaining balance can still accrue interest. Compare the full statement balance, due date, and the card issuer's interest terms before deciding how much to pay."],
  [/\boperating leverage\b/i, "7-4",
    "Operating leverage describes how sensitive operating profit is to changes in sales when a business has fixed costs. A shop owes the same rent in a quiet month, so a drop in sales can reduce profit by a larger percentage than it reduces revenue."],
  [/^what is a stop[ -]loss\b/i, "9-5",
    "A stop-loss order is intended to trigger an exit when a chosen price is reached. A stop that triggers a market order can execute below the trigger if the price falls quickly. Treat the trigger as an instruction to start an exit, with the final price still uncertain."],
  [/\binflation\b.*\bnegative\b/i, "2-5",
    "Negative inflation is deflation. It means the measured price basket costs less than in the comparison period. If the basket costs ₹98 instead of ₹100, the measured rate is −2%. Individual prices can still rise."],
  [/\bcredit score\b.*\bcredit report\b|\bcredit report\b.*\bcredit score\b/i, "4-4",
    "A credit report describes the accounts and payment history that lenders have reported. A credit score summarizes patterns in that information as a number. If a report shows a loan you never opened, first dispute that entry. A score alone cannot tell you whether the report is accurate."],
  [/\b(?:budget|allowance)\b.*\b(?:next month|pocket money varies|irregular income)\b/i, "1-4",
    "Start the plan with the lower month's reliable income. List essential bills and when they are due. If essentials exceed that lower amount, reduce or defer optional costs and set aside part of a higher month's income to cover the gap. Divide only confirmed leftover money between saving and extras."],
  [/\brepo rate\b.*\bemi\b/i, "10-3",
    "A repo-rate change can affect new or floating-rate loans when the lender resets the rate. An existing fixed-rate instalment can stay the same. Compare the reset date and whether the loan changes the instalment, the remaining term, or both."],
  [/\bmarket orders?\b.*\bguarantee\b.*\bprice\b/i, "8-1",
    "A market order seeks available execution. The final price can differ from the one you saw, especially when the price moves or the order is larger than the available quote. A limit order can set a price boundary and may wait or go unfilled."],
  [/\betfs?\b.*\bguaranteed\b/i, "5-4",
    "An equity ETF can fall when its underlying shares fall. A fund tracking an index spreads exposure to its members, while wider market losses, fees, and trading prices can still affect the result."],
];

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
