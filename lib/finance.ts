export const expenseCategories = [
  "Rent",
  "Food",
  "Transport",
  "Subscriptions",
  "Education",
  "Emergency",
  "Other",
] as const;
export type Calc = {
  name: string;
  fields: string[];
  defaults: number[];
  unit: string;
  note: string;
  compute: (...v: number[]) => number;
};
function emi(p: number, annual: number, months: number) {
  const r = annual / 1200;
  return r ? (p * r) / -Math.expm1(-months * Math.log1p(r)) : p / months;
}
export const calculators: Calc[] = [
  {
    name: "Allowance budget",
    fields: [
      "Allowance (₹)",
      "Rent and food (₹)",
      "Transport and study (₹)",
      "Subscriptions (₹)",
      "Emergency expenses (₹)",
    ],
    defaults: [8000, 3400, 1100, 400, 500],
    unit: "₹ remaining",
    note: "One hypothetical month. A negative balance means expenses exceed your allowance.",
    compute: (a, b, c, d, e) => a - b - c - d - e,
  },
  {
    name: "Expense tracker",
    fields: ["Weekly food (₹)", "Weekly travel (₹)", "Other weekly costs (₹)"],
    defaults: [600, 240, 150],
    unit: "₹ per month",
    note: "Uses 52 weeks divided by 12 months.",
    compute: (a, b, c) => ((a + b + c) * 52) / 12,
  },
  {
    name: "Savings goal",
    fields: ["Target (₹)", "Already saved (₹)", "Monthly saving (₹)"],
    defaults: [25000, 5000, 1000],
    unit: "months",
    note: "Rounds up to a full month and assumes zero return.",
    compute: (a, b, c) => (b >= a ? 0 : Math.ceil((a - b) / c)),
  },
  {
    name: "Emergency fund",
    fields: ["Monthly essentials (₹)", "Months of cover"],
    defaults: [5500, 4],
    unit: "₹ target",
    note: "Cover is a planning assumption that you can change.",
    compute: (a, b) => a * b,
  },
  {
    name: "Simple interest",
    fields: ["Principal (₹)", "Annual rate (%)", "Years"],
    defaults: [10000, 6, 3],
    unit: "₹ interest",
    note: "Interest accrues only on the initial principal. Excludes taxes and fees.",
    compute: (p, r, y) => (p * r * y) / 100,
  },
  {
    name: "Compound interest",
    fields: ["Principal (₹)", "Annual rate (%)", "Years"],
    defaults: [10000, 6, 3],
    unit: "₹ final balance",
    note: "Annual compounding at a constant hypothetical rate.",
    compute: (p, r, y) => p * (1 + r / 100) ** y,
  },
  {
    name: "SIP projection",
    fields: ["Monthly amount (₹)", "Assumed annual rate (%)", "Months"],
    defaults: [1000, 6, 24],
    unit: "₹ final balance",
    note: "End-of-month contributions. A constant rate is illustrative.",
    compute: (p, r, n) =>
      r ? (p * Math.expm1(n * Math.log1p(r / 1200))) / (r / 1200) : p * n,
  },
  {
    name: "EMI calculator",
    fields: ["Loan principal (₹)", "Annual rate (%)", "Months"],
    defaults: [50000, 10, 24],
    unit: "₹ per month",
    note: "Fixed nominal annual rate, monthly instalments, no fees.",
    compute: emi,
  },
  {
    name: "Loan comparison",
    fields: ["Principal (₹)", "Loan A rate (%)", "Loan B rate (%)", "Months"],
    defaults: [100000, 9, 12, 36],
    unit: "₹ extra cost of B",
    note: "Equal tenures and no processing fees.",
    compute: (p, a, b, n) => (emi(p, b, n) - emi(p, a, n)) * n,
  },
  {
    name: "Credit card repayment",
    fields: ["Outstanding (₹)", "Annual rate (%)", "Monthly payment (₹)"],
    defaults: [10000, 30, 1000],
    unit: "months",
    note: "Fixed payments and monthly interest. Payment must exceed monthly interest.",
    compute: (p, r, a) => {
      if (p === 0) return 0;
      const monthly = r / 1200;
      if (a <= p * monthly) return NaN;
      if (!monthly) return Math.ceil(p / a);
      const term = -Math.log1p((-p * monthly) / a) / Math.log1p(monthly);
      const whole = Math.round(term);
      // A mathematically whole term can land a few floating-point units above it.
      const tolerance = 4 * Number.EPSILON * Math.max(1, Math.abs(term));
      return whole > 0 && Math.abs(term - whole) <= tolerance
        ? whole
        : Math.ceil(term);
    },
  },
  {
    name: "Inflation",
    fields: ["Price today (₹)", "Annual inflation (%)", "Years"],
    defaults: [1000, 5, 5],
    unit: "₹ future price",
    note: "Assumes a constant rate of price growth.",
    compute: (p, r, y) => p * (1 + r / 100) ** y,
  },
  {
    name: "Insurance cover gap",
    fields: ["Estimated loss (₹)", "Policy limit (₹)", "Deductible (₹)"],
    defaults: [150000, 100000, 5000],
    unit: "₹ self-funded",
    note: "Simplified covered event. Exclusions and actual policy wording matter.",
    compute: (l, c, d) => l - Math.min(c, Math.max(0, l - d)),
  },
  {
    name: "Future goal",
    fields: [
      "Goal today (₹)",
      "Annual inflation (%)",
      "Years",
      "Monthly saving (₹)",
    ],
    defaults: [50000, 5, 3, 1500],
    unit: "₹ funding gap",
    note: "Positive means a shortfall. Savings earn zero assumed return.",
    compute: (p, r, y, a) => p * (1 + r / 100) ** y - a * 12 * y,
  },
  {
    name: "Break-even point",
    fields: ["Fixed costs (₹)", "Selling price (₹)", "Variable cost (₹)"],
    defaults: [12000, 150, 90],
    unit: "units",
    note: "Price must exceed variable cost. Result rounds up.",
    compute: (f, p, v) => (p > v ? Math.ceil(f / (p - v)) : NaN),
  },
];
export function calculate(c: Calc, values: number[]) {
  if (
    values.length !== c.fields.length ||
    values.some((x, i) => !Number.isFinite(x) || x < 0 || x > 1e9 ||
      (c.fields[i] === "Months" && (!Number.isInteger(x) || x === 0)))
  )
    return null;
  const result = c.compute(...values);
  return Number.isFinite(result) && Math.abs(result) < Number.MAX_SAFE_INTEGER
    ? result
    : null;
}
