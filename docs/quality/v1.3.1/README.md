# MarketQuest 1.3.1 review

This audit compares source trees at the five released commits. The table records feature presence and changes in each release. The last column maps guide coverage to the current implementation and verification route. Browser and service tests cover the candidate. Historical releases were inspected in Git, with the three reported questions also replayed on the V1.3.0 build.

## Historical feature and guide coverage matrix

| Capability | 1.0.0 | 1.1.0 | 1.2.0 | 1.2.1 | 1.3.0 | 1.3.1 guide and verification route |
|---|---|---|---|---|---|---|
| Email login, confirmation, recovery and session | Yes | Yes | Yes | Yes | Yes | Getting started, isolated Auth fixture with mail capture |
| Installation, offline fallback and update | Yes | Yes | Yes | Yes | Yes | Android, iPhone and desktop articles, service worker upgrade check |
| Welcome, choices, spotlight, pause and resume | 16 steps | Context | Five tabs | Same | Same | Restart tutorial, business recommendation, cross-device Auth fixture |
| Dashboard, streak and plan | Yes | Adaptive | Home | Home | Home | Find your way around, goals, mobile and desktop browser flows |
| Academy, 12 worlds and 61 skills | Sequential | Open | Open | Open | Map | World atlas, skill selection, educational-quality suite |
| Levels and placement | Prior lesson levels | Four open levels | Four | Four | Per-topic checks | Optional placement, all 244 skill and level combinations exercised by lesson generation |
| Mastery and achievements | World tests | Topic scores | Evidence | Expert revision | Guided and independent evidence | XP and achievements, once-only grading and delayed recall tests |
| Daily missions and revision | Daily plan | Adaptive | Adaptive | Recent misses | Short practice variation | Daily missions, scheduled plan and saved grade tests |
| Mentor and Finance Coach | Mentor | Mentor | Coach | Corrected calculations | Context and tables | Ask Finance Coach, threads and linked lessons |
| Exchange, charts, events, watchlist and company details | Yes | Yes | Yes | Yes | Yes | Fictional money, Exchange and Quest observation |
| Wallet, positions, order history and journal | Yes | Yes | Yes | Yes | Yes | Portfolio and orders, guest trades, limit cancellation and upgrade |
| Finance lab, calculator plans and expenses | Yes | Yes | Yes | Fixes | Yes | Calculators and expense tracking, saved scenario and diary browser flows |
| Friends leagues, group challenges and reporting | Adult opt-in | Same | Same | Same | Invitations and block | Private leagues and community privacy, two-learner flows and API guards |
| Scenarios, illustrations, adventure and boss review | Scenarios | Scenarios | Scenarios | Scenarios | Interactive adventures | Financial adventures, actual paired decisions, interest graph and atlas |
| Public share, QR and invitation controls | — | — | — | — | Yes | Share MarketQuest, QR dialog and separate invitation controls |
| In-app alerts and phone push | In-app | In-app | In-app | In-app | Adult Web Push | Enable and test, quiet hours, eligibility tests and mocked browser permission |
| Privacy, account security and guardian support | Private mode | Same | Same | Same | Push restricted | Profile, guardian support, isolated guardian Auth fixture |
| Help and offline reference | Yes | Updated | Updated | Same | Updated Help | Search, tutorials, offline guide and support email |
| Authorized administration and operator controls | Yes | Yes | Yes | Yes | Yes | More shows Administration only for authorized operators. Admin and admission checks cover ordinary-user denial. No live administrative actions exercised. |

Earlier navigation destinations moved into five tabs. The former prerequisite lock and outdated Google sign-in instructions are intentionally excluded. Production uses verified email, with Google and Gemini disabled. No original curriculum title disappeared. Role-gated controls require the appropriate authenticated account. A source inventory cannot establish live device receipt or every historical integration.

## Guide source history

Git blob prefixes allow exact comparison. The identical curriculum blob includes the original titles and sequence. Install instructions and the three-topic offline reference had stayed unchanged across the five releases.

| Release | Commit | Help | Onboarding | InstallGuide | lib/onboarding | offline.html | curriculum |
|---|---|---|---|---|---|---|---|
|1.0.0|f729db6|44fd405b|a298b840|e0fa470e|752ecf88|e650b256|6772a9b2|
|1.1.0|ccb6b02|127a2e8c|6a65da88|e0fa470e|5fbf940d|e650b256|6772a9b2|
|1.2.0|f8427fb|a641da91|36398711|e0fa470e|5fbf940d|e650b256|6772a9b2|
|1.2.1|404e3fa|a641da91|36398711|e0fa470e|5fbf940d|e650b256|6772a9b2|
|1.3.0|3e537f5|5d4abcc7|36398711|e0fa470e|17b17cf2|e650b256|6772a9b2|

The reported stock, business and example prompts all reached the unsupported answer. The last reply also supplied the conversation state, allowing an unrelated question to discard useful inputs. The candidate keeps grounded context, asks for the missing subject and links relevant skills. It consolidates overlapping placement articles and corrects the fixed Money Explorer direction. The 16 stored step numbers remain stable. Six optional tutorials can pause in the current tab. The full welcome tour keeps its existing server-saved revision and resume behavior.

## Curriculum inventory

All skills below are available at Foundation, Practice, Mastery and Expert. Recommendations depend on knowledge and goals. Guardian and adult privacy rules continue to apply to enrollment, sharing and notifications.

### Money Explorer

- 1-1 Needs and wants
- 1-2 Income and expenses
- 1-3 Your first budget
- 1-4 Variable allowances
- 1-5 Opportunity cost
- 1-6 Setting financial goals

### Savings Village

- 2-1 Saving habits
- 2-2 Emergency funds
- 2-3 Simple interest
- 2-4 Compound interest
- 2-5 Inflation and time value

### Banking District

- 3-1 Savings and current accounts
- 3-2 UPI payments
- 3-3 Fixed and recurring deposits
- 3-4 Banking terminology
- 3-5 Fraud awareness

### Credit Kingdom

- 4-1 Loans and EMI
- 4-2 Interest rates
- 4-3 Credit cards
- 4-4 Credit scores
- 4-5 Debt repayment

### Investor Island

- 5-1 Saving versus investing
- 5-2 Asset classes and bonds
- 5-3 Mutual funds and SIPs
- 5-4 Index funds and ETFs
- 5-5 Risk and return

### Stock City

- 6-1 Company ownership
- 6-2 NSE and BSE
- 6-3 Nifty and Sensex
- 6-4 Market capitalization
- 6-5 IPOs and corporate actions

### Business Empire

- 7-1 Revenue and margins
- 7-2 Assets and liabilities
- 7-3 Income and cash flow
- 7-4 Business models
- 7-5 Fundamental valuation

### Trading Arena

- 8-1 Market and limit orders
- 8-2 Bid, ask and liquidity
- 8-3 Volume and candlesticks
- 8-4 Trends and technical limitations
- 8-5 Costs and slippage

### Risk Fortress

- 9-1 Allocation and diversification
- 9-2 Position sizing
- 9-3 Drawdown and volatility
- 9-4 Risk and reward
- 9-5 Bias, leverage and derivatives

### Economics World

- 10-1 Supply and demand
- 10-2 GDP and inflation
- 10-3 RBI and interest rates
- 10-4 Fiscal policy and budgets
- 10-5 Exchange rates and cycles

### Entrepreneur Valley

- 11-1 Customer problems and research
- 11-2 Pricing and unit economics
- 11-3 Customer acquisition
- 11-4 Cash flow and break-even
- 11-5 Startup funding

### Financial Independence

- 12-1 Prioritizing goals
- 12-2 Insurance and tax basics
- 12-3 Retirement planning
- 12-4 Wealth preservation
- 12-5 Lifestyle inflation and responsible investing

## Review evidence

[Read the five before-and-after Coach conversations](coach-transcripts.md) or [browse the full screenshot set](screens/).

- [Welcome](screens/welcome.png) and [personalization](screens/personalization.png) show a synthetic learner restarting the same welcome flow available on first enrollment.
- [Navigation](screens/primary-home.png), [atlas](screens/atlas.png), [recommended skill](screens/lesson.png) and [adventure](screens/adventure.png) show highlighted controls on a simulated phone.
- [Wallet](screens/wallet.png), [notification controls](screens/notification-actions.png) and [sharing](screens/share-app.png) show the optional contextual steps.

The local review passed 97 tests across 18 suites, 28 existing Chromium journeys and three new browser journeys. The updated Coach and tutorial cases passed again after the final wording and context changes. A same-origin Chromium upgrade from V1.3.0 replaced public cache v4 with v5, opened the offline guide without network access, and preserved manifest identity, session cookie, wallet, orders, XP, progress, mastery and profile preferences. The browser tests use synthetic learners. Device layout and standalone signals are emulated. Actual OS installation, keyboard behavior and production notification receipt require physical observation. Auth CI separately exercises first enrollment and a guardian-managed test account using disposable services.
