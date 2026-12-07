// Two-step challenges for objectives where the numbers directly test the concept.
// All prices, companies, loans and investments in these exercises are fictional.
type Exercise = (
  a: number,
  b: number,
) => { prompt: string; value: number; reason: string };
const exercises: Record<string, Exercise> = {
  "1-3": (a, b) => ({
    prompt: `A project budget is ₹${a}. Essentials cost ₹${b}, and you reserve 20% of the original budget for surprises. How much remains for optional spending?`,
    value: a - b - a / 5,
    reason: `Set aside ₹${a / 5} first. Subtract that reserve and the essentials from ₹${a}.`,
  }),
  "2-4": (a) => ({
    prompt: `A fictional deposit of ₹${a * 2} grows by 10% each year for two years, with gains left in the account. What is the balance after year two?`,
    value: 242 * (a / 100),
    reason: `The first balance is ₹${22 * (a / 10)}. Apply the second 10% to that balance, including the first year's interest.`,
  }),
  "3-3": (a, b) => ({
    prompt: `A simulated fixed deposit starts with ₹${a}. Its gross interest is ₹${b}, but leaving before maturity costs 25% of that interest. What is the amount returned now?`,
    value: a + (3 * b) / 4,
    reason: `The early exit charge is ₹${b / 4}. Add the remaining interest to the original deposit.`,
  }),
  "4-1": (a, b) => {
    const paymentGap = 25 + a / 100;
    const fee = 100 + b / 2;
    return {
      prompt: `Two fictional loans both provide ₹${10 * b}. Plan A has 12 payments of ₹${b + paymentGap}. Plan B has 12 payments of ₹${b} and ₹${fee} in upfront fees. How much less does the cheaper plan cost in total?`,
      value: 12 * paymentGap - fee,
      reason: `Plan A adds ₹${paymentGap} to each of twelve payments. Plan B adds ₹${fee} once. Compare those extra costs because the base instalments match.`,
    };
  },
  "5-5": (a, b) => ({
    prompt: `A fictional portfolio puts ₹${a} in Fund A and ₹${b * 2} in Fund B. In one scenario A rises 10% and B falls 20%. What is the portfolio worth afterward?`,
    value: (11 * a) / 10 + (8 * b) / 5,
    reason:
      "Multiply A by 1.10 and B by 0.80. Add the resulting values instead of averaging the two percentage moves.",
  }),
  "6-4": (a, b) => ({
    prompt: `A fictional company has ${a} shares at ₹${b}. A two-for-one split doubles the share count and halves the price, with no other change. What is the resulting market capitalization?`,
    value: a * b,
    reason:
      "Multiply the new share count by the new price. Doubling one factor and halving the other leaves market capitalization unchanged.",
  }),
  "7-1": (a, b) => ({
    prompt: `A fictional shop starts with ₹${a} in revenue and ₹${b} in total costs. Revenue rises 10% and costs rise 20%. What is its new profit?`,
    value: (11 * a) / 10 - (6 * b) / 5,
    reason:
      "Calculate the new revenue and cost separately. The rates apply to different starting amounts.",
  }),
  "8-5": (a, b) => ({
    prompt: `A virtual order for five shares was quoted at ₹${b} each but fills ₹${a / 100} higher per share. The simulation charges ₹20 for the whole order. What is the total cost above the original quote?`,
    value: (5 * a) / 100 + 20,
    reason:
      "Compute the slippage for all five shares and add the one order fee.",
  }),
  "9-1": (a, b) => ({
    prompt: `A fictional portfolio has ₹${a} in one sector and ₹${b * 10} in another. Only the first sector loses 20%. How many rupees remain across both sectors?`,
    value: (4 * a) / 5 + 10 * b,
    reason:
      "Apply the loss to the affected sector only, then add the unchanged sector.",
  }),
  "10-5": (a, b) => ({
    prompt: `A fictional importer pays ${a / 100} foreign currency units for supplies. The exchange rate increases from ₹${b / 5} to ₹${b / 5 + 5} per unit. How many additional rupees will the supplies cost?`,
    value: a / 20,
    reason:
      "The foreign price is fixed. Multiply the number of foreign currency units by the ₹5 increase per unit.",
  }),
  "11-4": (a, b) => ({
    prompt: `A fictional shop has ₹${a} in fixed costs. The sale price is ₹${b + 100} and the original variable cost is ₹${b}. After variable cost rises by ₹25, how many sales are needed to break even?`,
    value: Math.ceil(a / 75),
    reason:
      "Each sale now contributes ₹75 toward fixed costs. Divide fixed costs by ₹75 and round up to a whole sale.",
  }),
  "12-3": (a, b) => ({
    prompt: `A fictional household expects essential costs of ₹${a} per month. Costs rise 10% and a fixed monthly income source covers ₹${b}. How much must other sources cover for twelve months?`,
    value: 12 * ((11 * a) / 10 - b),
    reason:
      "Increase monthly expenses for inflation, subtract the fixed income, and multiply the remaining monthly gap by twelve.",
  }),
};
export function expertExercise(id: string, a: number, b: number) {
  return exercises[id]?.(a, b);
}
