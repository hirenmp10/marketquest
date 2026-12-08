// All amounts are fictional whole rupees. Choices are sandboxed inside this
// exercise and never call the exchange, wallet or learning reward mutations.
type Choice = {
  label: string;
  effect: number;
  sound: boolean;
  explanation: string;
};
type Step = { prompt: string; choices: [Choice, Choice] };
type Adventure = {
  id: string;
  title: string;
  worlds: number[];
  metric: string;
  initial: number;
  context: string;
  decisions: [
    (total: number, expert: boolean) => Step,
    (total: number, expert: boolean) => Step,
  ];
};
const answer = (
  label: string,
  effect: number,
  sound: boolean,
  explanation: string,
): Choice => ({ label, effect, sound, explanation });

export function adventureTransition(previous: number, choice: Choice) {
  return previous + choice.effect;
}

export const adventures: Adventure[] = [
  {
    id: "allowance",
    title: "A variable allowance",
    worlds: [1],
    metric: "Cash available",
    initial: 950,
    context:
      "You received ₹950. Essential travel next week costs ₹700. A stronger allowance is possible next month.",
    decisions: [
      () => ({
        prompt: "What should you set aside before buying extras?",
        choices: [
          answer(
            "Reserve ₹700 for travel",
            -700,
            true,
            "Known expenses are safer to fund from confirmed cash. ₹250 stays flexible.",
          ),
          answer(
            "Buy ₹450 of extras now",
            -450,
            false,
            "The next allowance is uncertain. ₹500 is ₹200 below the travel bill.",
          ),
        ],
      }),
      (total, expert) => ({
        prompt: expert
          ? `A new ₹220 expense would leave ₹${total - 220} accessible. Before making any new commitment, protect known travel costs and an ₹80 margin.`
          : "Something unexpected will cost ₹220. Compare paying today with arranging extra time.",
        choices: [
          answer(
            "Protect travel first and ask for more time",
            0,
            true,
            "If travel is unfunded, address that shortfall immediately. If travel is reserved, delaying the new bill keeps ₹250 accessible for now.",
          ),
          answer(
            "Pay the full ₹220 now",
            -220,
            false,
            "This settles one bill immediately but leaves less for the other known obligations.",
          ),
        ],
      }),
    ],
  },
  {
    id: "reserve",
    title: "An emergency reserve",
    worlds: [2, 3],
    metric: "Instant-access reserve",
    initial: 4800,
    context:
      "Your fictional monthly essentials cost ₹2,000. Part of the reserve may be needed this week.",
    decisions: [
      () => ({
        prompt: "How much of the reserve should be readily available?",
        choices: [
          answer(
            "Keep all ₹4,800 accessible for now",
            0,
            true,
            "It covers two full months and ₹800 more. Quick access matters for an uncertain bill.",
          ),
          answer(
            "Lock ₹3,000 in a product that cannot pay this week",
            -3000,
            false,
            "You still own the investment, but only ₹1,800 can pay urgent expenses.",
          ),
        ],
      }),
      (total) => ({
        prompt: `An urgent repair costs ₹1,900. Instant-access funds are ₹${total}. What would you do first?`,
        choices: [
          answer(
            "Use accessible funds and arrange any shortfall",
            -Math.min(total, 1900),
            true,
            "Use the reserve for its intended purpose. A shortfall, if any, still needs a repayment plan.",
          ),
          answer(
            "Commit ₹500 to a new goal today",
            -500,
            false,
            "A new commitment reduces emergency access without paying the repair.",
          ),
        ],
      }),
    ],
  },
  {
    id: "borrowing",
    title: "Compare two loans",
    worlds: [4],
    metric: "Total borrowing cost",
    initial: 0,
    context:
      "Two fictional loans deliver the same ₹12,000 over the same term. Plan A charges ₹1,150 for 12 months. Plan B charges ₹1,090 for 12 months plus a ₹900 fee.",
    decisions: [
      () => ({
        prompt:
          "Both plans are affordable and you expect to use the full term. Which has the lower total cost of borrowing?",
        choices: [
          answer(
            "Plan A",
            12 * 1150 - 12000,
            true,
            "A costs ₹1,800 above principal. B costs ₹1,980 above principal after including its fee.",
          ),
          answer(
            "Plan B because its instalment is smaller",
            12 * 1090 + 900 - 12000,
            false,
            "Smaller monthly instalments can cost more overall when a fee is added.",
          ),
        ],
      }),
      (total, expert) => ({
        prompt: expert
          ? `Your original borrowing cost is ₹${total}. A switch removes ₹450 of future interest and adds a ₹520 exit fee. Is it worthwhile on cost alone?`
          : "Switching saves ₹450 of future interest but costs a ₹520 exit fee. Which choice is cheaper?",
        choices: [
          answer(
            "Keep the current loan",
            0,
            true,
            "Avoiding the switch leaves the cost ₹70 lower than taking it.",
          ),
          answer(
            "Switch to save the stated interest",
            520 - 450,
            false,
            "The fee exceeds the interest saving. The total cost rises by ₹70.",
          ),
        ],
      }),
    ],
  },
  {
    id: "portfolio",
    title: "A portfolio under stress",
    worlds: [5, 8, 9],
    metric: "Fictional portfolio value",
    initial: 10000,
    context:
      "You have a simulated cash goal in one year. The figures below are assumptions for learning.",
    decisions: [
      () => ({
        prompt:
          "In this specific scenario, a sector falls 20% and cash stays flat. Which plan limits the loss?",
        choices: [
          answer(
            "Split equally between that sector and cash",
            -((5000 * 20) / 100),
            true,
            "Only half was exposed to that sector. A 20% sector loss becomes a 10% portfolio loss.",
          ),
          answer(
            "Hold only that sector",
            -((10000 * 20) / 100),
            false,
            "A sector-only holding passes the full 20% loss into the portfolio.",
          ),
        ],
      }),
      (total, expert) => ({
        prompt: expert
          ? `You have ₹${total}, with ₹8,200 needed next month. Switching to a leveraged exposure could lose another ₹1,200. What matters for the goal?`
          : "You need ₹8,200 soon. A new speculative position could lose ₹1,200. How could you protect the goal?",
        choices: [
          answer(
            "Keep the goal money accessible and plan any shortfall",
            0,
            true,
            "The deadline limits loss capacity. Check that cash or a reliable alternative can cover the goal.",
          ),
          answer(
            "Risk another ₹1,200 to try to recover the loss",
            -1200,
            false,
            "This simulated downside leaves the goal further out of reach. A desire to recover losses does not change the constraint.",
          ),
        ],
      }),
    ],
  },
  {
    id: "company",
    title: "Read a company’s numbers",
    worlds: [6, 7],
    metric: "Operating cash available",
    initial: 1600,
    context:
      "A fictional company sells goods for ₹3,000 on credit, pays ₹1,800 in costs now, and begins with ₹1,600 cash.",
    decisions: [
      () => ({
        prompt: "What is the cash position before customers pay?",
        choices: [
          answer(
            "₹200 short, even with ₹1,200 profit on the sale",
            -1800,
            true,
            "Cash timing is separate from earnings. The customer owes ₹3,000 but the cost is already paid.",
          ),
          answer(
            "Count the ₹3,000 of unpaid sales as cash",
            -1800,
            false,
            "The bank balance is still ₹200 short. A receivable is an asset, but it cannot pay today's bills until collected.",
          ),
        ],
      }),
      (total) => ({
        prompt: `Cash is ₹${total}. A customer will pay ₹2,850 now or ₹3,000 in a month. An urgent obligation needs cash today. Which action closes the shortfall now?`,
        choices: [
          answer(
            "Take the immediate payment in this scenario",
            2850,
            true,
            "The ₹150 discount costs profit but resolves the timing gap. Compare it against an available short-term alternative.",
          ),
          answer(
            "Wait for ₹3,000 without arranging a bridge",
            0,
            false,
            "The larger payment is valuable later, but the company remains short today.",
          ),
        ],
      }),
    ],
  },
  {
    id: "inflation",
    title: "Prices rise before a goal",
    worlds: [10, 12],
    metric: "Purchasing power at original prices",
    initial: 10000,
    context:
      "Your fictional basket cost ₹10,000 last year. A 10% price increase raises its cost to ₹11,000.",
    decisions: [
      () => ({
        prompt:
          "If your cash stays at ₹10,000, what happens to purchasing power?",
        choices: [
          answer(
            "It falls to about ₹9,091 at last year’s prices",
            Math.round(10000 / 1.1) - 10000,
            true,
            "Divide nominal cash by the price multiplier. The rupee balance stays the same.",
          ),
          answer(
            "It stays unchanged because the account still says ₹10,000",
            Math.round(10000 / 1.1) - 10000,
            false,
            "The same amount buys a smaller share of the basket. Cash and purchasing power measure different things.",
          ),
        ],
      }),
      () => ({
        prompt:
          "A fictional alternative earns 5% while prices rise 10%. Can it buy the full basket at year end?",
        choices: [
          answer(
            "No. ₹10,500 is still ₹500 short of the basket",
            Math.round(10500 / 1.1) - Math.round(10000 / 1.1),
            true,
            "Compare ₹10,500 with ₹11,000. Use the same price basis to compare purchasing power.",
          ),
          answer(
            "Yes. Any positive percentage guarantees more purchasing power",
            Math.round(10500 / 1.1) - Math.round(10000 / 1.1),
            false,
            "A nominal gain can coexist with a real loss when the basket's price grows faster.",
          ),
        ],
      }),
    ],
  },
  {
    id: "shop",
    title: "Run a small shop",
    worlds: [11],
    metric: "Cash after shop decisions",
    initial: 3600,
    context:
      "A fictional shop charges ₹150 per sale, spends ₹90 in materials per unit, and pays ₹1,800 fixed costs for a market stall.",
    decisions: [
      () => ({
        prompt:
          "If you can reliably sell 35 items for cash this week, check the break-even and cash outlook.",
        choices: [
          answer(
            "Break-even is 30 items. Selling 35 adds ₹300.",
            35 * (150 - 90) - 1800,
            true,
            "Each item contributes ₹60. Pay ₹1,800 in fixed costs once and keep ₹300 of the additional contribution.",
          ),
          answer(
            "Spend all available cash expanding the stall before sales",
            -3600,
            false,
            "Extra fixed spending changes break-even. Forecast sales cannot pay for an immediate expense.",
          ),
        ],
      }),
      (total) => ({
        prompt: `You have ₹${total} cash. A buyer orders 20 units, paying in two weeks. Producing costs ₹1,800. What protects liquidity?`,
        choices: [
          answer(
            "Ask for a ₹1,800 deposit before producing",
            0,
            true,
            "The deposit funds variable costs. The remaining balance is collected later, so this decision has no immediate net cash cost.",
          ),
          answer(
            "Pay for production without a deposit",
            -1800,
            false,
            "The more cash you commit now, the less you have for other obligations while you wait.",
          ),
        ],
      }),
    ],
  },
];

export function recommendedAdventure(world: number, revisionWorld?: number) {
  return (
    adventures.find((item) => item.worlds.includes(revisionWorld ?? world)) ??
    adventures[0]
  );
}

export function compoundVisual(principal: number, rate: number, years: number) {
  return Array.from({ length: years + 1 }, (_, year) => ({
    year,
    simple: Math.round(principal * (1 + (rate * year) / 100) * 100) / 100,
    compound: Math.round(principal * (1 + rate / 100) ** year * 100) / 100,
  }));
}
