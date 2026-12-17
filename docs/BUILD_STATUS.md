# MarketQuest release checkpoint

## V1.2.1 maintenance candidate

Expert certification now uses the fixed eight-day interval set when the
learner reaches Mastery. A recent mistake can bring review forward while the
certification date stays fixed. Existing Expert records and topic access
carry forward. Legacy Mastery records start the interval when the next
evidence is recorded because their prior review date may already have moved.
The release uses the existing schema. Hosted verification and full CI are
release gates.

## Educational effectiveness review

The V1.2 audit exercised 21 scripted synthetic learner journeys, sampled
all 61 objectives across the four difficulty levels, and used six weeks
of controlled dates. The review branch addresses a credit-card payoff
rounding defect, resolved-error revision, access to worked examples,
goal-aware recommendations, selected Coach intents, and same-day guessing
as a route to recorded Expert mastery. Advanced material remains open at
all levels. The findings about question variety and human learning outcomes
remain separate release decisions. Production remains on V1.2.0.

## V1.2 quality candidate

The [V1.2 review](quality/v1.2/REVIEW.md) records the route inventory,
before and after captures, measured behavioral checks, financial tests,
and rollout and rollback plan. Production promotion awaits owner review.

The acceptance update checks that Coach explanations introduce the concept
before the example, separates interest from the ending balance, and adds
compound-interest exercises that progress from a single calculation to
weighing fees and new deposits. Retaking placement cannot raise a topic
beyond Practice or award XP. The release candidate requires the browser and
hosted database checks plus the owner's physical Android check before promotion.

## V1.1 adaptive learning

The optional seven-question placement check and paired world assessments use
the existing assessment and mastery tables. Each objective has its own
recommended difficulty. Every lesson is available directly with a Foundation
through Expert difficulty control. Passing both checks on a topic in a world
assessment can mark it mastered. A correct independent expert exercise can
raise a mastered topic to expert. Hints, mistakes and missed days leave
previously demonstrated mastery intact.

Daily plans use topic scores, revision dates, recent mistakes, chosen example
settings, learning goals and 5–30 minutes of study time. Unopened plans can
adapt after new assessment evidence. Opened and submitted plans retain their
questions. The scheduler uses the same recommendation for reminders.

The isolated authentication fixture exercises a synthetic age-10 guardian
learner and an adult beginner through the authenticated application. It checks
expert investing, foundational banking, a second-device sign-in, separate
daily plans, wallet preservation, private sharing restrictions and consent
withdrawal. The adaptive engine uses offline curriculum. This candidate
requires no new schema migration and is separate from the V1.0 release.

The release also tests a four-week practice sequence, the review intervals for
each mastery level, perfect placement retakes and concurrent submissions.
Simpler or assisted work leaves an expert review date in place. Vercel's
opt-in hosted build check runs against the isolated Supabase project with
Google, Gemini and paid calls disabled. It verifies both acceptance paths,
the fictional trading ledger, retained preferences and trusted guardian
consent, then removes its temporary learners.

Rollback uses the previous Vercel production deployment
`dpl_C2myPCN7YhcibQkiqV7pqX38fdrf`. Leave the schema and learner records in
place. Learners can refresh their tabs to use the rollback build. A V1.1
assessment or lesson already in progress may need the V1.1 build to resume.

## Phase 2 release candidate · 2 December 2026

Based on `9c17024`. The permanent deployment targets a Vercel Node 24 application with Supabase Auth, PostgreSQL and Cron. The [deployment and activation guide](PHASE_2.md) includes account mapping, migrations, mobile installation, provider activation, cost assumptions and a live-site smoke test.

| Check | Observed result |
| --- | --- |
| Production build and regression suite | ESLint, TypeScript, production build, 41 Vitest tests and 15 Playwright tests passed in the cloud workspace. Browser coverage includes daily practice, persisted grading, reopened results, wallet and portfolio, offline guide, preview compatibility, and mobile layouts. |
| Database preservation | An online SQLite backup passed the integrity check. Against a separate TLS PostgreSQL 19 instance, six mapped fixture Auth identities received their original wallets. Verified cash and realized values per owner and counts for 12 identity, ledger, learning and social tables. A repeat import stopped before writing. The original SQLite file remains in its workspace. |
| Hosted account path | Two persistent Chromium profiles, one phone-sized, independently signed in through the Supabase SDK against a synthetic Auth endpoint. The hosted Next.js server verified each token and retrieved the same PostgreSQL account, saved name, balance and XP. |
| PWA | Chromium reported zero installability errors for the production app on a controlled HTTPS origin. The manifest, original icons, four iPhone startup image declarations, public offline guide and responsive navigation were exercised. The iPhone layout and service-worker readiness test also passed in WebKit on a macOS 15 GitHub runner. Physical-device installation remains a release check. |
| Android package | Built a custom-tab debug APK for Android 7+ using platform 35 and Build Tools 35.0.1. Android tools verified the launcher manifest and v2/v3 signatures. APK SHA-256 is `671a75cedb1f1b9e3660ba4260c7b6ea05d31d2f2d991e253a0f50b90c6ce1cb`. Physical-device installation and store release were not performed. |
| Learning automation | Tested opt-out reminders with daily preparation, on-demand recovery, replay-safe grading and XP, learner isolation, numerical answer calculation, simulated event cycles, licensed feed validation, provider fixtures and budgets. Session and tutor data use account-scoped storage. |
| External services | Production domain, hosted confirmation email, remote Cron execution, real AI outputs and authorized market feeds require operator provisioning. Live AI, licensed data, external email and purchases were disabled throughout verification. |

GitHub Actions verified the release on clean Linux and macOS runners at commit `786bfce`. Both jobs passed, including the full Chromium suite and the additional WebKit mobile test. [CI results](https://github.com/hirenmp10/marketquest/actions/runs/46916590178)

## Owner-only HTTPS preview on 2 December 2026

The preview release builds on commit `772353a`. It serves the existing SQLite game through an authenticated preview mode. A new browser enters the owner's key to create its own session. The server requires the configured HTTPS Origin and checks the backend Host independently of forwarding headers.

**Asset audit.** The baseline HTML referenced existing Next.js files. The preview build now gives its CSS, fonts, initial scripts and lazy chunks a same-origin application path under `/marketquest-assets/`. There is no base path or middleware intercept. The HTML has private, no-store caching. The service worker caches only the public offline guide, manifest and icons. Against the rebuilt server, eight JavaScript files, one stylesheet and nine fonts returned HTTP 200 with the expected MIME types and bodies identical to the build files.

**Initialization and frames.** The baseline local identity check rejected the preview hostname before a session could start. The baseline CSP also denied all framing. In preview mode an anonymous request now reaches the key prompt. Successful initialization verifies cookie persistence. A timeout or a non-JSON gateway response now offers a retry, and the initial HTML includes a reload link if hydration stalls. Configured preview hosts allow the ChatGPT and Codex embedding origins. Browsers can keep distinct sessions in the embedded and top-level views.

**Live verification boundary.** Cloud reported an active workspace and an HTTP portal on port 3000. The detached production server bound to `0.0.0.0:3000`. Both workspace interfaces served the dashboard and returned the expected 401 key challenge under the public Host and Origin. An outbound HTTPS CONNECT to the actual portal returned 403 from the workspace proxy. Chromium also failed before receiving the portal document. The live gateway's header rewriting, delivery of subresources, allowed frame ancestry and signed-in browser flows remain unobserved here. The original external CSS failure could not be attributed conclusively.

**Regression results.** ESLint, TypeScript, the production build, all 39 Vitest checks and all 13 Playwright checks passed. Chromium exercised a TLS-terminating proxy with a replacement backend Host and a temporary SQLite database. It rendered the styled ₹1,00,000 dashboard, loaded the Academy, graded a quiz, executed a virtual purchase and sale, updated holdings, calculated compound interest and resumed earned XP after a reload. The same run exercised a simulated ChatGPT parent with a partitioned cookie, an invalid key, and recovery after a non-JSON 503 response. Screenshots show the production build in this HTTPS fixture. Row digests for all 38 tables in the workspace database matched their pre-audit values.

## Baseline release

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

## Hosted sign-in and workspace startup

- The hosted sign-in page has separate sign-in, registration, and password recovery actions. Signed-out browsers do not request workspace state. The dashboard loads only when needed, and the initial state request skips its empty action transaction.
- Local Chromium checks at 390 and 1440 pixels verified sign-in, registration and recovery navigation with no signed-out workspace requests.
- Vercel production logs recorded warm workspace requests of roughly 10 to 38 seconds before the regional change. Production functions are configured for Tokyo to match the existing Supabase region. Compare post-deployment authenticated request durations once traffic is available.

## Product quality overhaul

The [product quality review](PRODUCT_QUALITY.md) contains the browser coverage matrix,
before-and-after screenshots, performance measurements and release limitations.
The deployed Supabase CA trust configuration and Tokyo function placement are defined
in source. The optional hosted release probe isolates and removes a temporary learner
while checking protected workspace access and progress shared across two sessions.

## Phase 3

[Production operations, secure Gemini setup, and mobile downloads](PHASE_3.md).

- The release adds a separate Gemini free-tier gate, adult-audience confirmation, per-user and global request ceilings, and explicit per-message mentor cloud consent. Provider keys and paid generation remain disabled in production until authorized.
- Daily preparation has a source-controlled Vercel Hobby schedule and an authenticated job record. Local tests prepare the next local date, retry without duplicates, and preserve the previous graded result.
- Android launcher version 1.1 is pinned to the permanent production origin. Android Build Tools verified its v2 and v3 debug signatures. Browser install readiness and physical installation are separate checks.
- Hosted candidate checks passed for TLS, scheduler authorization, prepared content, idempotent retry and two independent sign-ins. The automatic Vercel clock tick is a separate observation.
- Phase 3 passed lint, TypeScript, a production build, 42 unit/integration tests and 18 Chromium journeys. Controlled mobile dashboard LCP was 2.46 s median. The deployment guide includes screenshots and the measured configuration.

## Authentication audit candidate

See the [authentication audit](AUTH_AUDIT.md) for the isolated GoTrue, PostgreSQL and SMTP verification, corrections, and remaining production approval gates. The audit changes are isolated from the production release branch.

### Google admission pilot

`supabase/operations/auth-admission.sql` is an opt-in operator script for an isolated Supabase pilot. Install it and select `public.mq_before_user_created` in Authentication → Hooks → Before User Created before allowing new pilot accounts. Record adult eligibility and consent to the applicable privacy notice privately before adding a learner. Revoke or reapprove entries when applicable. The hook covers new Auth users. Existing account sign-in and automatic Google identity linking follow separate provider paths and require dedicated pilot checks. Keep Google disabled in production pending live acceptance checks and an approved admission policy for those paths.

Google's Testing audience can exempt basic OpenID Connect scopes from its test-user list. Use the isolated project and the Auth hook to enforce admission for new accounts. Verify consent and identity linking for existing accounts separately before enabling the public provider. In Supabase Authentication → URL Configuration, add the isolated app's exact `/?oauth=google` redirect. The production redirect is `https://marketquest-two.vercel.app/?oauth=google`; retain the existing recovery URL. Google redirects to the Supabase project's `/auth/v1/callback`.

The [Google OAuth pilot runbook](GOOGLE_OAUTH_PILOT.md) covers the loopback GoTrue test and hosted pilot requirements. The admission policy denies new accounts when the active privacy notice version is missing or differs from the recorded consent.

The pilot workspace now waits for an explicit Google PKCE exchange before fetching learner data. A failed callback keeps the sign-in page open even if the browser has a previous session. The isolated browser regression exercises a delayed successful exchange and a failed callback with a session already stored. Live Google linking still requires the approved learner to complete the provider flow.

### Pilot onboarding and guide

New hosted profiles start with a server-owned onboarding marker. Profiles created before this change can start the tour from Help & User Guide. Saved steps and learning preferences live in the learner's existing preferences record. A revision check prevents stale devices from overwriting a newer step. The tour does not place trades or award XP. The guide is searchable from sign-in and the authenticated workspace.

The pilot keeps the sign-in page in a session-checking state until the first authenticated snapshot resolves. If Google redirects to the Site URL without the callback marker, the originating browser still recognizes a pending Google return. Approved registration, denial, and the existing learner's stored account and wallet were checked in the isolated database. The existing learner's Auth identity still needs a successful Google link before production rollout.

The first two onboarding steps now occupy their own welcome and personalization screens. The guided tour uses a responsive spotlight on live interface controls and ends in the Academy. Existing saved step IDs remain valid. The isolated pilot database confirmed that Google linked to the original learner ID and that the rejected attempt left no Auth user, profile or wallet. The Auth log attributes the rejection to the admission hook.

## Phase 4 isolated release

Phase 4 builds on `316ffd1`. Daily practice now uses recent mistakes, spaced-review
dates, mastery, goals, study time and streaks. New questions include variable
allowances and total EMI cost. The simulator explains price pressures and a
hypothetical portfolio move, and private leagues show combined learning activity.
The Help & User Guide covers all three features. No database migration is needed.
Saved daily plans, financial records, accounts and onboarding preferences retain
their existing representation.

Gemini uses the server-side Flash-Lite adapter. The free-only gates, per-learner
and project limits, structured output checks, local fallback and cloud consent
all apply. The project ceilings default to two attempts per minute and 12 per
learning day and can be lowered to match the AI Studio allocation. Keep the
provider off until the isolated project has an unbilled key, confirmed current
limits and approved adult testers. Production Google and public confirmation
and recovery email delivery have independent release gates.

Check [Phase 3 operations](PHASE_3.md) for the existing free-provider and
scheduler setup. Keep the pilot and original production projects separate.

### Phase 4 Gemini pilot verification

The [Phase 4 report](PHASE_4.md) defines isolated deployment settings, live test
fixtures, the first clock-driven scheduler check and the production rollback.
Free Gemini requires the active adult admission list and current per-request
consent. The application sends selected public curriculum content.

## V1.0 candidate

See the [V1.0 release report and rollback instructions](V1_RELEASE.md) for
the content review, browser and authentication evidence, APK verification,
scheduler results and remaining production authentication gates.

The mobile release review found that the legacy Android APK launches a
Custom Tab. The supported V1.0 installation uses the web app manifest.
The review distinguishes an install prompt from a standalone launch, tests
the screen layouts at compact phone through desktop widths, and checks keyboard
navigation in the mobile menu. A real desktop Chromium app window persisted
the local learner session and theme after relaunch and opened the offline
guide. A physical Android and iPhone install and the hosted Google return
still need device verification before production promotion.

## Educational quality review

The `review/educational-quality` branch follows the V1.2.1 maintenance
release. The [verification report](quality/educational-quality/VERIFICATION.md)
records the 21 paired browser journeys, curriculum checks and simulated
learning progression. The linked learner evaluation is ready for independent
educator review. These education changes remain isolated from production.

## V1.3 isolated review

The [V1.3 review and rollback runbook](quality/v1.3/REVIEW.md) describes the
artwork, learning adventures, private leagues and device notifications.
Physical Android review acceptance was recorded on 8 December 2026 at
17:04 IST. The closed app received the delayed notification, and opening it
restored the existing session at the intended destination.

The Connect device action saves the selected notification opt-in and the
device together. Automatic renewal preserves preferences and requires an
existing opt-in. Notification category rows are tested at 320 and 1280 pixels.
Production preflight validates the VAPID key pair, protected subscription
tables and scheduler configuration. It uses read-only SQL and sends no push.

## 12 December 2026 · Isolated fictional economy review

Separate from V1.3.1 at 3e86c7d. Node 24 lint, typecheck and the Next production build passed locally. All 100 Vitest tests across 19 suites and all 34 Chromium workflows passed. See [engine audit, return study, learner walkthroughs and rollback](quality/economy/README.md). The 375, 768 and 1440 px runs are scripted and do not establish learning effectiveness. No live providers, production data changes or migration. Hosted test-project reconciliation and GitHub checks are separate gates reported against the exact review commit. The official data-policy pages could not be retrieved. Real exchange data remains excluded and production promotion requires separate approval.

## 17 December 2026 · V1.4 isolated approval checks

V1.3.1 stays independent at 3e86c7d. The compatible simulator fallback is 758ea6e. See [fictional labels](quality/economy/labels/README.md). New local tests exercise tied timestamps across 131 reservations, key and epoch mismatch, retries and asset preservation. Nine hundred and sixty reference candles across ten symbols are compared by digest during isolated build checks. Hosted benchmark timings include the build region to database round trip. The 160 ms computation target is a cooperative yield, not a database timeout.

Before first activation, configure MQ_V4_SECRET as a random server-only secret and MQ_V4_EPOCH as an immutable UTC minute. Pin the marketPin HMAC of the approved configuration and existing trading rules in settings under market_v4_commitment only once. Automatic provisioning is restricted to the explicit isolated bootstrap. Missing or inconsistent settings pause trading. Never regenerate on deploy. Verify the same digest from both deployments before accepting orders. No production activation is authorized.

Rollback uses the compatible deployment only. Pause new submissions, retain the active database, epoch, secret and rules, and compare owner balances, positions, orders, reservations, order_checks, same-minute quotes and equity. Preserve post-cutover fills. Switch only to the approved V4-compatible deployment, validate against the same database and resume remaining work from the committed cursors. Never use the V1.3.1 application for a live V4 ledger, replay settled trades, overwrite the commitment, or restore an older wallet snapshot. If the check fails, hold trading until continuity is recovered.
