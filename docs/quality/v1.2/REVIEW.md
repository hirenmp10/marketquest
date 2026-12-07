# MarketQuest V1.2 review

Baseline: production V1.1.0 at `ccb6b02`. The before captures come from an unmodified production build of that tag using a synthetic local learner. The after captures use the review build with the same device widths.

## Navigation inventory

| Destination | V1.1 entry points | V1.2 entry points |
| --- | --- | --- |
| Home | Sidebar, bottom bar and brand link | Home in the primary navigation |
| Academy | Sidebar and bottom bar, plus repeated Home lesson links | Learn → Academy, with one continuing-lesson shortcut from Home |
| Daily practice and quests | Drawer, bottom bar and several generic Home links | Learn → Daily practice & quests, with today’s activity and the weekly challenge linked from Home |
| Exchange, watchlist and fictional events | Sidebar, bottom bar, Home market context | Market → Exchange; watchlist, scenarios and news stay with the market |
| Wallet, portfolio and virtual orders | Separate sidebar destination; order history also rendered on Exchange | Market → Portfolio & orders; one order history, with the order ticket retained in Exchange |
| Coach | Sidebar card with AI mentor branding; no dedicated mobile bar entry | Coach in the primary navigation; the existing `/mentor` link also works |
| Finance lab and expense tracker | Sidebar and Home | More → Finance lab, with a contextual calculator shortcut from Home |
| Friends | Sidebar, drawer and Home | More → Friends league for eligible workspaces; old links still explain eligibility |
| Profile | Avatar, sidebar, drawer, bottom bar | More → Profile & settings |
| Help, privacy and administration | Rail footer and signed-out help links | More; authorized administration only appears when granted; signed-out help and privacy stay accessible |
| Notifications | Header bell | Header bell |

Desktop uses the sidebar. Mobile and standalone layouts use the five-item bottom bar. Subpages highlight Learn, Market or More as appropriate and keep their original URLs. The previous mobile drawer and global profile shortcut both sent learners to places already represented elsewhere. With the drawer closed, notifications and the five main destinations are now visible together.

| Desktop | Mobile |
| --- | --- |
| [V1.1 desktop](01-before-desktop.png) | [V1.1 mobile](02-before-mobile.png) · [old drawer](03-before-mobile-drawer.png) |
| [V1.2 desktop](04-after-desktop.png) | [V1.2 mobile](05-after-mobile.png) · [More](06-after-more.png) · [Coach](07-after-coach.png) |

## Coach and learning logic

The V1.1 mentor searched world summaries and then built the first objective at a fixed novice score. Follow-ups joined two raw questions and re-ran the search. The new Coach retrieves reviewed objectives using phrases, exact abbreviations and bounded spelling correction. It holds the resolved topics for a follow-up and prompts for clarification when the evidence is weak. It identifies questions outside its curriculum and explains that boundary. The deterministic coach runs on MarketQuest’s server, and personal learning history and virtual portfolio context are separate opt-ins.

[Actual V1.1 transcript](before-coaching.json) · [Actual review-build transcript](after-coaching.json)

For the same questions, the baseline taught saving habits in response to compound interest, skipped the distinction between ETFs and mutual funds, and answered a question about tidal turbines with stock orders. The candidate explains compound growth, distinguishes how the two funds trade, and declines the unrelated topic. The transcript also includes a fictional calculation, a wrong choice, and a different independent follow-up.

- Review recommendations use prerequisites as suggestions. All four levels are directly accessible. When the syllabus is covered, the next recommendation is a due or weakest retained topic.
- Rotating the order of choices, reopening a lesson and retaking the same assessment cannot create fresh mastery evidence. Daily practice and Academy use the same server-side evidence check. An incorrect answer flags the topic for earlier review while preserving the earned mastery score and XP.
- Academy challenge rotation uses topic mastery. The toughest eligible recommendations rotate across equally mastered topics. Daily practice budgets time per question and prioritizes missed material. An already opened plan keeps its original questions.
- Every objective has an Expert transfer problem. Numerical cases require multiple steps, and scenario cases require applying a principle under a constraint, such as distinguishing real output growth from price growth or diagnosing a gap between profit and cash flow. Academy and Coach both use these reviewed cases.

## Financial checks

The expert loan example previously generated some loans whose stated instalments did not repay principal, and its price-gap answer was constant. The revised case uses consistent principal and instalments, asks for the total-cost difference and explains the fees. Whole-month EMI inputs now reject fractional terms. A zero-value virtual portfolio no longer gives undefined allocation or drawdown percentages. Existing trade settlement still uses integer paise.

Independent checks cover a ₹2,000 principal growing to ₹2,205 at 5% for two years, ₹200 simple interest for the same inputs, a ₹1,102.50 inflation-adjusted price, a 10% CAGR on ₹10,000 to ₹12,100 over two years, a non-amortizing credit card payment, break-even rounding, the difference between accrual profit and cash outflow, the difference between gross and net margin, allocated portfolio exposure, company capitalization after a split and virtual order fees. The 61-objective test checks each level’s choice set and correct answer, Expert transfer cases, and valid prerequisite references. Fictional quotes and virtual trades retain their labeling.

## Verification and release

The quality gate includes lint, TypeScript, the production build, finance and mastery tests, browser navigation and coach journeys, Chromium and WebKit authentication fixtures, and a hosted Vercel review against the existing isolated Supabase project. The isolated check uses synthetic adult and guardian-managed workspaces. It checks the exact review origin, existing wallets and virtual trades, email sign-in, consent, Foundation and Expert replies, out-of-scope questions and zero provider usage. The fixtures are removed after verification.

The Review deployment is protected by Vercel access. Use an existing email/password test account. Production was kept on V1.1 during review, and the adult Gemini pilot keeps its assigned deployment and provider configuration.

After approval, build the exact reviewed commit as an unassigned production candidate against the existing project. Keep production Google sign-in, Gemini and paid integrations disabled and leave SMTP settings alone. No schema migration is needed. Record the current deployment, verify TLS and the build, then promote. Rerun public sign-in, privacy, recovery navigation and install checks on the permanent domain, compare aggregate data snapshots, and confirm the existing daily schedule. Roll back to the recorded V1.1 deployment if a release check fails. Leave learner records in place.

## Limits

The Coach understands reviewed topics and a bounded set of calculation forms. It avoids personalized investment advice, live prices and arbitrary open-ended financial calculations. Expert case pools are finite, and identical prompts can recur as practice without new mastery credit. Conversation context lasts in the open tab, while mastered topics and review progress are saved to the learner’s account. A connection is needed for the signed-in workspace. The saved field guide is available offline.
