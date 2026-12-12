import type { LessonLevel } from "./learning";

export const teachingPaths = {
  stocks: {
    lessons: ["6-1", "6-2", "6-3", "5-5", "9-1"],
    foundation: "A stock, or share, is ownership of a small fraction of a company. A shareholder may receive a dividend if the company declares one. The share price can rise or fall, so ownership can make or lose money.",
    practice: "Separate the performance of the business from the price of its shares. Selling more goods can help the business, but the price also depends on what investors already expected and what they think will happen next.",
    advanced: "Compare the same company under two assumptions about future profits. Even with identical current earnings, a higher price needs stronger future cash generation to be justified. Then ask how a poor outcome would affect a portfolio concentrated in this company.",
    examples: [
      "A fictional Pune stationery company has 1,000 shares. Owning 10 means owning 1% of the company. If a share falls from ₹100 to ₹80, the value of those 10 shares falls from ₹1,000 to ₹800.",
      "A fictional Indore cycle maker declares a ₹3 dividend per share. Holding 20 shares gives ₹60 before any tax. If the share price falls ₹5, the position falls ₹100 in value, so the dividend does not guarantee a gain.",
      "A fictional Jaipur textile firm has 5,000 shares at ₹60 each. Its market capitalisation is ₹3,00,000. If the firm issues more shares, the percentage owned by an existing holder can change even if they sell nothing.",
    ],
  },
  investing: {
    lessons: ["5-1", "5-2", "5-3", "5-4", "9-1"],
    foundation: "Saving sets money aside. Investing uses money to buy an asset in the hope of a return, while accepting the possibility of a loss. Compare when you need the money, the risk you can bear and the costs of the product.",
    practice: "Shares represent ownership, bonds represent lending, and funds pool investments. A SIP describes a schedule for contributions. It does not describe the investment or guarantee its return.",
    advanced: "Compare two portfolios that hold different numbers of securities but depend on the same sector. Consider concentration, fees, and how a near-term cash need would affect your ability to wait out a downturn.",
    examples: [
      "Riya sets aside ₹2,000 for a school trip due next month. A fall in the value of an investment just before the trip could leave her short, so the timing of the goal matters.",
      "A fictional ₹5,000 investment falls 10% to ₹4,500. It then needs about 11.11% growth to get back to ₹5,000 because the recovery starts from a smaller amount.",
      "Two fictional funds own different companies, but both mostly hold banks. A change affecting banks can hurt both at the same time. Checking what they own reveals risk that counting funds misses.",
    ],
  },
  business: {
    lessons: ["11-1", "7-4", "11-2", "7-1", "11-4", "7-3", "11-3", "11-5", "9-1"],
    foundation: "Start with a customer problem. Ask who has it, what they use now and what they would pay for a better option. Test with a small paid batch or pre-orders before committing starting capital to stock, equipment or rent. Pick a business model: who pays, what they pay for and how often.",
    practice: "List revenue, variable expenses and fixed expenses. Calculate contribution per unit, profit margin and break-even. Then track when cash arrives and bills fall due. Inventory and unpaid invoices tie up working capital even when the accounts show a profit.",
    advanced: "Expand only after you can repeat demand and delivery, including in a slower month. Find the bottleneck, compare process improvements with hiring, and decide how much to reinvest while keeping a cash buffer. Compare retained earnings, debt and equity for financing. Stress-test weak sales, late payments and higher costs before a long commitment.",
    examples: [
      "A fictional Pune lunch service tests 30 paid orders. At ₹100 a meal and ₹60 variable cost, each meal contributes ₹40. With ₹2,000 fixed costs, it needs 50 meals to break even. At 75 meals, revenue is ₹7,500 and operating profit is ₹1,000, about a 13.3% margin before other costs and taxes.",
      "A fictional Jaipur notebook workshop makes ₹12,000 in credit sales due next month and must pay ₹8,000 for supplies today. With ₹5,000 cash on hand it is ₹3,000 short today, even though the sale exceeds the supply costs. A smaller batch or a deposit could reduce that gap.",
      "A fictional Kochi repair shop earns ₹250 contribution per job and considers a helper costing ₹12,000 per month. The helper must enable at least 48 additional jobs per month to cover that cost. Test a better booking system first and check whether added demand holds in a slow month.",
    ],
  },
};

export type TeachingPath = keyof typeof teachingPaths;

export function pathExplanation(path: TeachingPath, level: LessonLevel, includeSequence: boolean) {
  const material = teachingPaths[path];
  if (includeSequence) return [material.foundation, material.practice, material.advanced].join("\n\n");
  return level === "Foundation" ? material.foundation : level === "Practice"
    ? `${material.foundation}\n\n${material.practice}`
    : `${material.practice}\n\n${material.advanced}`;
}
