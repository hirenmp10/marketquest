# MarketQuest release checkpoint

The credential-free demo runs on Node 24 with SQLite. The production build served the dashboard and opened the first academy lesson in Chromium on this cloud machine. The application implementation is in commit `5c4d276` on the local `work` branch. Hosted deployment and live provider validation are pending.

## Delivered workflows

| Area | Available in this build |
| --- | --- |
| Academy | 12 progressive worlds, 61 objectives, quizzes with explanations, spaced review, graded world assessments, XP, levels and mastery badges. |
| Paper trading | ₹1,00,000 starting cash, ten fictional companies across eight sectors, seeded OHLCV, market and limit orders, reservations, cancellation, portfolio equity, allocation and a decision journal. |
| Personal finance | Fourteen interactive calculators, saved hypothetical scenarios and a private practice expense diary. |
| Friends | Adult opt-in leagues with expiring invitation codes, learning leaderboards, weekly quizzes, shared budget simulations, member removal and moderation. |
| Content and operations | Offline lesson studio and mentor, optional structured AI generation with editorial review, budget controls, administrator audit records, authenticated reminder scheduling and optional licensed headline metadata. |
| Client | Responsive dashboard and navigation, light and dark themes, application manifest and a public offline learning guide. |

## Executed checks

- A clean npm ci completed. ESLint, strict TypeScript and the optimized Next.js build passed.
- All **36 Vitest checks** passed, including PostgreSQL migration and RLS behavior, deletion, trading invariants, duplicate requests, concurrent orders, mastery, group isolation, reminders and provider adapters.
- All **10 Playwright checks** passed against a production build. These covered onboarding, grading, XP persistence, buy and sell orders, insufficient funds, limit order cancellation, expense recording, private two-user league activities, membership revocation, offline navigation and account deletion.
- Dashboard screenshots were inspected at 390, 768 and 1440 pixels. A separate check verified secondary workflows at 360 pixels after correcting horizontal overflow in portfolio totals.
- Running the local account seed twice produced two separate ₹1,00,000 practice wallets. Applying the public SQL seed twice preserved the reference data.
- The npm audit reported zero known vulnerabilities in the installed dependency tree at verification time. SDK tests used fixtures, with paid calls disabled.

## External release gates

1. Configure a staging Supabase project, apply the migrations and seed, and verify actual signup, confirmation, Google OAuth, recovery, access revocation and deletion. Local policy checks used embedded PostgreSQL.
2. Supply a deployment origin, a trusted PostgreSQL connection and a scheduler secret through the host's environment settings. Validate a hosted multi-user session. The setup guide includes the commands.
3. If external content is desired, select and authorize a model, set a spending limit and review its output. Licensed news, outbound email and live model calls each require operator configuration. Live exchange quotes remain disabled pending data rights.
4. Complete the operator, privacy, age eligibility, financial education and content reviews before opening public registration. An active browser session can show opted-in reminders. Closed-tab delivery requires configured email.

The next release task is a staging acceptance run with two real test accounts. No repository changes are needed to use the local demo.
