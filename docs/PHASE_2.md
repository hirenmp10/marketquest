# MarketQuest on the web and phone

For the current production schedule, Gemini gates and the permanent-domain Android launcher, see [Phase 3 deployment](PHASE_3.md).

## Create the permanent site

1. Create a Supabase **Free** project in your own organization. Choose a nearby region and save its database password in a password manager. Under Authentication, enable email/password, require email confirmation and keep public signup disabled until the friend group is ready. Supabase’s default mail service can restrict eligible recipients. Configure an authorized SMTP service or invite and confirm the test users in the dashboard.
2. In the new project's SQL Editor apply the six files in `supabase/migrations` in filename order, once, then run `supabase/seed.sql`. The hosted migrations protect tables with RLS and restrict client writes. Create the learners in **Authentication → Users** before importing any legacy progress. Keep the application closed to sign-ins until the import finishes.
3. Create a Vercel **Hobby** project in your own account. Connect `hirenmp10/marketquest`, select the Next.js preset, repository root, Node 24, and `release/phase-2` as the production branch in project Git settings. The baseline on `main` may predate the app. An alternative for this exact checkout is the authenticated Vercel CLI with `vercel link` and then `vercel --prod`. Use the assigned production domain shown in the project’s Domains panel.
4. Set the following **Production** environment variables in Vercel. Redeploy the release after setting the public values. Add the production origin as the Supabase Auth **Site URL** and allow its exact recovery URL ending in `/profile`. Use a distinct project and callback list for staging.
5. Open the permanent domain in a signed-out browser. Verify the key-free hosted sign-in form, email confirmation/recovery, a signed-in dashboard and isolation in a second account. Sign into the same account on your phone. For an automated read-only comparison, set `MQ_LIVE_ORIGIN`, `MQ_TEST_EMAIL` and `MQ_TEST_PASSWORD` privately and run `npx playwright install chromium` and `node scripts/verify-hosted.mjs`. The script checks CSS/JS/font responses, hosted authentication, account state and screenshots. Use a dedicated test account for screenshots.
6. Confirm the provider dashboard and site both show HTTPS. Use the stable production domain for installation and Auth redirects. A new deployment-specific URL has a different browser storage origin.

| Variable | Value and scope |
| --- | --- |
| `APP_MODE` | `hosted` |
| `APP_ORIGIN` | Exact permanent HTTPS origin, without a trailing slash |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL from Supabase Connect |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client publishable key or compatible legacy anon key |
| `DATABASE_URL` | Server-only, TLS PostgreSQL connection URI from Supabase Connect, preferably its transaction pooler. URL-encode special characters in passwords. Install the provider CA when required. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase admin credential for account deletion and explicitly enabled email reminders |
| `CRON_SECRET` | Server-only, random 32-byte or longer secret, also placed in Supabase Vault |
| `ADMIN_USER_IDS` | Verified administrator Auth UUIDs only |
| `AI_PAID_CALLS_ENABLED`, `AI_DAILY_BUDGET` | Initially `false` and `0` |

Review free-plan eligibility and current quotas before enabling features. Vercel Hobby is for personal, non-commercial use. Free services can pause, throttle or change terms and provide no uptime guarantee. [Vercel plans](https://vercel.com/docs/plans/hobby) · [Supabase plans](https://supabase.com/pricing)

## Keep existing balances and learning records

The live SQLite backup command uses SQLite's online backup API to include committed WAL records. The importer reads the snapshot in a consistent read transaction. A backup contains private learning, league and session records. Store it privately with restrictive permissions.

```sh
node scripts/backup.mjs .data/marketquest.sqlite /private/path/marketquest-backup.sqlite
node scripts/import-progress.mjs /private/path/marketquest-backup.sqlite
```

For each legacy profile, verify ownership with its learner and match it to the UUID shown in Supabase Auth. An authenticated profile on a new phone cannot safely be inferred from a nickname. An operator can inspect `SELECT id,name,created FROM profiles` locally on the snapshot. Create a **private** JSON object mapping each source UUID to one distinct confirmed Auth UUID. Keep the complete snapshot if ownership is unresolved. Assigning multiple source wallets to one identity would change balances and history.

```sh
node scripts/import-progress.mjs /private/path/marketquest-backup.sqlite /private/path/owners.json
# Set DATABASE_URL securely in this shell for the intended empty, migrated project.
node scripts/import-progress.mjs /private/path/marketquest-backup.sqlite /private/path/owners.json --apply
```

The importer checks the schema, complete one-to-one mapping, destination Auth users and absence of destination progress. It copies learning records, balances, holdings, order history and group relationships in a single PostgreSQL transaction. Existing destination progress stops the import. New hosted identities replace guest sessions. Transient request counters, leases and the old shared mentor cache stay in the archive. Keep the original database and backup until learners verify their hosted progress. Compare per-learner cash, holdings, XP and group membership before opening enrollment.

## Schedule daily learning

In Supabase enable **Cron** (`pg_cron`), **pg_net** and **Vault**. In Vault create secrets named `mq_site_origin` and `mq_cron_secret`. Set the origin to Vercel’s permanent HTTPS origin and the secret to the same value as Vercel’s `CRON_SECRET`. Run `supabase/operations/schedule.sql` in the SQL Editor. The named job makes an authenticated request every fifteen minutes. Inspect Cron job history and the corresponding `net._http_response` HTTP status. A successful cron SQL invocation only establishes that the HTTP request was queued.

Sessions persist for each onboarded learner and local date. The first Quests visit also prepares a missing session. Schedules retry on their next run. Learners get a new lesson, due or weak concept, arithmetic exercise, knowledge check and fictional company challenge. Sunday sessions select a broader review from unlocked material. The answer key stays on the server. Reopening a graded session returns the recorded result. Correct answers earn XP once. A returning learner who completes revision can recover one missed streak day after three active days, at most once per rolling week.

The default reminder time is **6:00 PM Asia/Kolkata** and the default study target is **20 minutes**. Learners can choose 30 minutes. Reminders require opt-in and respect the selected timezone and quiet hours. Device notifications require permission and an open app. Closed-app email requires an adult opted-in account, a verified sender, `EMAIL_ENABLED=true`, `EMAIL_FROM` and `RESEND_API_KEY`. No browser, Codex session or personal computer is required for the hosted cron. [Supabase Cron](https://supabase.com/docs/guides/cron) · [Supabase Vault](https://supabase.com/docs/guides/database/vault)

## Activate an AI provider

1. Pick a provider in its own console. For Gemini, use Google AI Studio, select your own project and inspect the quota, data-use terms, and free-tier availability of a Flash or Flash-Lite model in your region. For OpenAI, create a project-scoped API key, choose a low-cost model that supports structured chat outputs, and set a project usage alert. A ChatGPT subscription does not supply API credits. [Google AI Studio](https://aistudio.google.com/apikey) · [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing) · [OpenAI API keys](https://platform.openai.com/api-keys) · [OpenAI pricing](https://openai.com/api/pricing/)
2. Set server-only `AI_PROVIDER=openai` and `OPENAI_API_KEY`, or `AI_PROVIDER=gemini` and `GEMINI_API_KEY`. Copy an available structured-output model ID from that project into `AI_MODEL`. Model names and free quotas change. Confirm current availability in the console before enabling requests.
3. Set `AI_MAX_REQUESTS_PER_USER=3` and an initial `AI_DAILY_BUDGET=30000` total tokens, or a lower authorized cap. Requests reserve input plus output tokens before going out. Large requests can exceed a small remaining budget and fall back. Only after you authorize usage, set `AI_PAID_CALLS_ENABLED=true` and redeploy. This gate also applies to free-tier calls.
4. Open a new daily session and ask a curriculum question in the Mentor. Inspect the source label and the administrator usage meter. Check lesson drafts in the review queue. Disable calls through the administrator kill switch or the environment flag. Budget enforcement, provider errors and failed validation preserve usable curriculum content. A session already opened stays stable for grading.
5. AI receives the relevant curriculum and question. The optional mentor context adds a learning and simulated portfolio summary. Review provider terms before sending personal information. API keys never belong in a `NEXT_PUBLIC_` variable.

**Estimated operating cost.** No paid calls or purchases were made for this release. A small personal group can target ₹0/month for hosting, database and AI with free plans, within current quotas, and AI disabled. At five learners × one 2,000-token call per day × 30 days, monthly model usage is roughly 300,000 tokens. At an illustrative blended ₹100/million the estimate is ₹30/month. Use current input/output prices and measured cached, input and output volumes for an actual estimate. Email, custom domains, provider taxes and overages are separate.

## Integration audit

| Integration | Implemented behavior | Live status for this release |
| --- | --- | --- |
| AI lessons and quizzes | Official OpenAI and Gemini SDKs, explicit model, structured output and validation. Academy drafts need editorial approval. Daily coaching supplies new explanations, challenge and practice parameters. Code computes numeric answers and rewards. | Transport exercised with fixtures. No provider key or paid call. |
| Mentor, portfolio and news explanation | Generated explanation grounded in approved references, per-user cache, optional simulated portfolio context. Headline explanations require the licensed item to still exist and `NEWS_AI_ALLOWED=true` before AI processing. | Offline references available. Live models and licensed feeds disabled. |
| Adaptive learning, daily quests and assessments | Deterministic curriculum prerequisites, answers and formulas. Runtime selection uses the learner, day, level, mastery, mistakes, preferences, due dates and recent activities. Study sessions, answers and XP persist. | Implemented and exercised in isolated databases. |
| Virtual exchange and business scenarios | Server-authoritative minute quotes, volume, sector movements, earnings, event announcements, charts, limit orders. New markets accept `MARKET_EVENT_MINUTES` of 30, 60, 90, 120, 180 or 360. Existing market rules and balances are preserved. | Synthetic only. No external price sets a fill. |
| News | Licensed JSON metadata, source allowlist, publication times and educational context. Conditions in `.env.example`. | Requires a licensed feed, permission record and credentials if applicable. |
| Economic and licensed quote adapters | HTTPS JSON feeds with separate enable flags, permission records, source names, response limits, timestamp validation and optional server-only tokens. | No live source configured. Set `ECONOMIC_*` or `LICENSED_QUOTES_*` only after confirming rights. |
| Scheduling and notifications | Persistent daily sessions and job records, scheduled settlement, idempotent XP, authenticated cron, quiet hours, opt-in inbox, optional email. | In-process schedule exercised. Hosted cron and email delivery await provisioning. |
| Database and authentication | SQLite local demo, PostgreSQL with RLS and Supabase Auth in hosted mode. Verified Auth identities own all cross-device state. | PostgreSQL migration rehearsal completed. Real Supabase email signup/login/recovery and production synchronization need a project. |

The observations feed has an `items` array. Each item supplies `label`, numeric `value`, `unit` and ISO `asOf` including its timezone. Licensed quotes require positive integer paise and `unit="INR paise"`. No market scraping is enabled.

## Install on a phone

- **Android Chrome:** open the permanent production URL, sign in, choose **Install app** or **Add to Home screen**, then launch MarketQuest from its icon.
- **iPhone Safari:** open the permanent URL, use **Share → Add to Home Screen**, enable **Open as Web App** if shown, and tap **Add**. Sign in to the same Supabase account when prompted. The website and standalone app may maintain separate browser sessions.
- **Laptop:** use the browser’s install action on the permanent origin. The public educational field guide works after the first connected visit. Wallet changes, grading, account information and friend activity require the server.
- **Android debug APK:** install the private debug artifact on Android 7 or later; allow installation from your chosen source if Android prompts. Enter the permanent origin on first launch. The launcher uses a browser Custom Tab with a visible address and a regular browser fallback. It stores only the site address. The Next.js API and database continue to run on the host. Press Back to change the saved site.

For a reproducible APK, install Android platform 35 and Build Tools 35.0.1, a JDK containing the Java compiler, and `zip`. Set `ANDROID_HOME`, then run `android/build-debug.sh`. The output is `android/build/MarketQuest-debug.apk`. Keep the local debug keystore private for same-signature test updates. Store publication would require release signing, store review and separate authorization. Physical install prompts, the iOS launch screen and device login require a device and permanent origin.
