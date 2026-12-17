# MarketQuest · Fictional market review

Review branch `review/fictional-economy` starts at the V1.3.1 maintenance commit `3e86c7d1b7c9f54d4bfb7612157aa9789fe3be82`. This is an isolated simulator experiment. No market data was obtained from an exchange. There is no prediction, recommendation, brokerage or financial prize.

![Same simulated day and scale, normalized to the first close](paths.png)

## What changed

| Area | V1.3.1 inspection | Candidate |
|---|---|---|
| Clock and prices | Server minutes, company and sector waves with a four-event cycle. At the default 180-minute event interval, V3 repeats after 10,080 minutes. Earlier configurations can repeat sooner. | Same server time. Server-only keyed factor paths with shared shocks, company variation and no weekly reset. |
| Candles and volume | Every open was the previous close. Wick size and volume followed the same 24-minute wave. | Reporting gaps, separate wick draws, more shares traded during large moves, varying market depth. |
| Fundamentals | Scenario text and illustrative accounts were only loosely related to the price wave. | The same report feeds the log price, fictional headline, accounts and Coach. Daily curriculum illustrations remain separate exercises. |
| Orders | Market and conditional orders used fixed slippage from the close. No two-sided spread. Limits could remain reserved indefinitely. A one-minute future timestamp was accepted for freshness, although execution used server time. | Bid below ask, depth and size affect fills. Future ticks rejected. Market orders use the current tick. Buy and sell limits compare the actual execution price before fees to the cap or floor. Each limit has 1,440 opportunities including entry. First access after expiry checks missed ticks before releasing unmatched reservations. |
| Portfolio and journal | Transactional ledger, owner and request deduplication, fee-inclusive basis, realized results and learner journal already existed. | Same ledger, reservations, owner locks, journal, private profile, watchlist and reconstruction of past equity from fills. No position or cash reset. Each participant sees the same market at a given server minute in this deployment. Quotes refresh on state reads, not on a stream. |
| Practice | A saved scenario supplied its seed to the browser. | Saved cases advance with signed cursors. Eight new cases use a separate signed practice account. Each choice returns only elapsed data. No replay table, XP, ranking or journal write. |

### How the model works

A keyed SHA-256 stream supplies Gaussian draws via Box–Muller. Within each 2,048-minute block the midpoint between endpoints has conditional mean equal to their average and noise proportional to half the square root of interval length. Endpoints are shared between adjoining blocks. A common volatility multiplier changes over 48-minute intervals. This random-access bridge is a bounded educational approximation with long-horizon mean reversion. It can generate historical candles in logarithmic work per factor without saving a tape or downloading tomorrow's path.

In log space a company's exposure multiplies a common market factor and regime pressure. Sector and idiosyncratic paths enter separately. A 360-minute regime can drift up, down or sideways and can include a broad negative shock that decays. Every 180 minutes, growth, inflation and the policy rate influence demand. Sector conditions and operational events affect sales and commodity-sensitive costs. Interest depends on debt and refinancing. Operating profit less interest and reinvestment gives a simplified cash-flow proxy. The difference between earnings after interest and expectations, cash flow, rates, demand and sentiment affect the price together. For example, strong sales can coincide with squeezed margins and a negative return. The report is a simplified annual scenario, not a full accounting statement. Debt exposure is fixed per company.

The launch close matches the previous provider. Its offset decays gradually. Log prices are clamped and money is rounded to integer paise. The spread varies inversely with simulated volume, and bounded square-root impact increases with quantity relative to depth. A sell receives the bid less impact. A buy pays the ask plus impact. The model does not simulate queues, partial fills, auctions, taxes, actual exchange hours or the effect of a learner's order on other learners.

### Controlled observations

Run `MQ_METRICS=/tmp/mq-study.json npx vitest run tests/economy.test.ts` with Node 24 after `npm ci`. The fixture uses the test-only key in that file, legacy seed 73, transition tick 10,000 and measurement ticks 36,000–57,599. The figure plots the first 1,440 closes indexed to 100. There are 120 consecutive reporting periods, 64,800 candles per model over three companies and 1,200 candidate reports across ten companies. Unless noted below, measurements are for fictional PRSM using one-minute log returns.

| Statistic | Before | Candidate |
|---|---:|---:|
| Mean log return | −0.00000058 | +0.00000391 |
| 1st / 99th percentile | −1.198% / +1.171% | −0.643% / +0.665% |
| Root mean square return | 0.608% | 0.308% |
| Minimum / maximum hourly RMS of minute returns | 0.497% / 0.712% | 0.129% / 0.934% |
| Lag-one correlation of absolute returns | −0.371 | +0.056 |
| Same sector correlation with TERN | −0.341 | +0.365 |
| Cross-sector correlation with KORA | +0.176 | +0.262 |
| Absolute return versus volume correlation | −0.005 | +0.778 |
| Opening gaps / maximum close drawdown | 0 / 30.18% | 120 / 31.44% |
| One-minute / weekly return autocorrelation | −0.357 / 1.000 | −0.0003 / −0.056 |
| Consecutive returns with matching nonzero sign | 28.47% | 49.55% |
| Mean one-minute net return buying after an uptick | −0.562% | −0.409% |
| Mean one-minute net return buying after a downtick | −0.038% | −0.405% |
| Invalid OHLC or volume observations | 0 | 0 |

The two long-only probes buy one share after the observed move and sell one minute later, paying each model's fill costs and 10 basis points per side rounded up. Neither rule earned a positive sample average. Of 716 above-expectation reports, 256 coincided with a falling close. Lag-one volatility clustering is positive but weak. Reporting times are known, actors can replay a signed decision from an earlier branch, and this single fixture cannot rule out exploitable strategies. The cross-sector pair is a proxy, not an estimate across the whole economy. The diagnostics do not establish a match with Indian securities or human learning outcomes.

## Walkthroughs and checks

These are scripted Chromium sessions with local synthetic learners. Each opens the actual Market, changes order size, selects a level, records a reason before each of six holds, checks wallet, orders and XP against the starting state, then asks Coach about PRSM. Screenshots use the separate browser test key and current server clock. No age filter is used.

| Exercise | Exchange | Lab | Replay | Coach |
|---|---|---|---|---|
| Beginner, 375 px. In a recession fixed rent continues even if sales fall. Find the candle body, then consider how much cash is exposed. | [Chart](Foundation-market.png) | [Candle](Foundation-lab.png) | [Recession](Foundation-replay.png) | [Explanation](Foundation-coach.png) |
| Intermediate, 768 px. A thin book can consume a small gain. Compare bid, ask and the estimated large-order price before risking money. | [Chart](Practice-market.png) | [Depth](Practice-lab.png) | [Liquidity](Practice-replay.png) | [Explanation](Practice-coach.png) |
| Expert, 1,440 px. A contract may be priced in. Test that hypothesis against demand and financing costs. A split alone changes units, not total wealth. | [Chart](Expert-market.png) | [Valuation](Expert-lab.png) | [Sector boom](Expert-replay.png) | [Explanation](Expert-coach.png) |

Tests also alternate buys and sells across all eight cases, retry signed inputs, reject owner changes and tampering, reconcile equity at each step and verify exact split and dividend value including odd paise. A ₹1 dividend reduces the quote by ₹1 per share as it credits cash. A 2-for-1 split doubles shares and pays any rounding remainder in cash. These actions are confined to Replay. A fresh run gets a fresh path. Leaving the page ends the practice session. Reflection prompts are self-review and are neither scored nor stored. Academy links use existing assessed knowledge and retention rewards.

The transaction test submits a single request five times concurrently, checks one resulting position and cash plus basis, rejects a future quote and checks expiry releases cash. It also checks opt-in concentration and fee explanations, refusal of a buy signal and the company announcement. Other application tests cover cancellation, sell reservations, private data, progress, onboarding, guides and offline access.

## Operation, preservation and rollback

* No new database schema, cron, external price calls, AI calls or paid products. Each state contains 96 candles for each of ten companies. One latest snapshot and at most 16,384 keyed digests are cached per warm worker. Replay sends a signed history of at most seven observations, with no additional workspace snapshot needed for normal actions. Catch-up work scales with pending order count and unseen minutes. The study is not a concurrency load test or a guarantee of free hosting capacity.
* V4 requires a deployment-scoped random server secret in MQ_V4_SECRET and an immutable MQ_V4_EPOCH UTC epoch minute. Never use the test fixture key outside tests. Keep them stable across workers. The database pins a commitment to both values and the trading rules. A missing key or mismatch pauses the market. Do not rotate a live key or backdate an actual cutover. The isolated review uses a short synthetic history for inspection. Use a separate review login, never a production or Gemini pilot account.
* V1.3.1 and the permanent production and pilot aliases stay independent. To withdraw this review retire its immutable URL. No database reversal is needed. Before any future promotion, reconcile per-owner ledger totals, holdings, open reservations and history, preserve the prior deployment and server settings, and drain open orders or approve a documented transition. Pre-existing limits receive a full V4 window after cutover. Roll back only to a verified V4-compatible deployment. Pause order entry and reconcile before reopening. Keep the V4 provider, commitment, order cursors and live ledger. Never replay settled orders or restore a stale wallet backup over new activity.
* The [SEBI educational price-data circular](https://www.sebi.gov.in/legal/circulars/may-2026/norms-for-sharing-and-usage-of-price-data-for-educational-purposes_101293.html) and [NSE data policy](https://www.nseindia.in/static/market-data/nse-data-policy) were inaccessible from this workspace. No interpretation or regulatory clearance is asserted. Live, transformed, delayed and historical exchange prices are excluded. Any future change requires current official review, licensing rights and confirmed eligibility.
