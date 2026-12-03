# MarketQuest Phase 3 deployment

The production application remains at [marketquest-two.vercel.app](https://marketquest-two.vercel.app) on Vercel Hobby and the initialized Supabase Free project. Keep the existing database, email verification, Vercel environment values and account identities. This release requires no database migration.

## Daily automation

Vercel calls `/api/reminders` once a day at 13:00 UTC with a production-only `CRON_SECRET`. Hobby cron can start anywhere in that hour, roughly 6:30–7:29 PM in India. The default in-app reminder preference remains 6:00 PM Asia/Kolkata with a 20-minute study target. The scheduler prepares a plan for each onboarded learner's local date even when reminders are off. Opt-in reminders honor local quiet hours. The scheduler does not depend on an open browser or Codex session. [Vercel Hobby scheduling](https://vercel.com/docs/cron-jobs/usage-and-pricing)

Open Quests to recover any missing session immediately. Plans and graded results stay tied to the learner and local date. Sundays include a broader mastery check and a progress summary. The optional economics activity uses explicitly fictional scenarios. The public endpoint rejects requests without the secret. Administrators can inspect `adventures/YYYY-MM-DD` job rows for how many plans were prepared and `adventure-errors/YYYY-MM-DD` for recorded failures. Keep Supabase Cron disabled when Vercel owns the schedule to avoid redundant calls.

The optional hosted release probe uses an isolated learner and removes it on completion. To test a production candidate with the schedule, use the existing deployment command with `MQ_VERIFY_HOSTED_RELEASE=1` and `MQ_VERIFY_SCHEDULER=1` as **build-only** variables. It checks unauthorized access, one authenticated preparation, zero duplicate preparations on retry, saved quiz progress across two sign-ins, and absence of outgoing reminder email. Observe the actual scheduled invocation separately in [Vercel cron settings](https://vercel.com/marketquest/marketquest/settings/cron-jobs).

## Gemini configuration

The stable `gemini-3.1-flash-lite` text model supports structured output and has a listed free tier. Limits vary by model, project and region. Check the assigned project's live RPM, TPM and RPD limits in AI Studio. Google can use free-tier submissions and outputs to improve products. Select an unbilled project and confirm the entire application audience meets the provider's age terms before enabling Gemini. [Model](https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite) · [Pricing](https://ai.google.dev/gemini-api/docs/pricing) · [Rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) · [Terms](https://ai.google.dev/gemini-api/terms)

Use [Vercel Production environment variables](https://vercel.com/marketquest/marketquest/settings/environment-variables). Save the key as **Sensitive** and keep it out of chat and source.

| Variable | First controlled check |
| --- | --- |
| `GEMINI_API_KEY` | Key for a dedicated Gemini project with billing off |
| `AI_PROVIDER` | `gemini` |
| `AI_MODEL` | `gemini-3.1-flash-lite` |
| `AI_GEMINI_FREE_TIER_ENABLED` | `true` after approval |
| `AI_GEMINI_ADULT_AUDIENCE_CONFIRMED` | `true` after the operator verifies the audience requirement |
| `AI_PAID_CALLS_ENABLED` | `false` |
| `AI_MAX_DAILY_REQUESTS` | `1` for the controlled check |
| `AI_MAX_REQUESTS_PER_USER` | `1` for the controlled check |
| `AI_DAILY_BUDGET` | `8000` for the controlled check |

MarketQuest cannot determine the API key's billing status. Both enable flags set at once select offline mode. Free mode has no automatic provider retry and only permits the listed model. The daily token reservation and request ceilings are shared across users’ provider calls. Gemini requests require a hosted learner to have completed onboarding and declared adulthood. The mentor sends free text and at most one previous question only with cloud consent. Optional learner context is limited to skill topics and a fictional portfolio summary. Curriculum and grading still work offline.

After secure setup and authorization, redeploy and test a fresh, unopened daily session on an adult QA account. Confirm an AI source label and metered request, and preserve the generated sample only after review. Use the administrator kill switch to pause live generation. The count shows attempts, and the token total includes conservative reservations where the provider did not report usage. Without credentials, provisioned Gemini requests and additional provider spending are zero.

## Friends, verified email and news

The default Supabase sender restricts delivery to project-team addresses. Keep confirmation and recovery enabled. Configure an existing verified sender under [Supabase SMTP settings](https://supabase.com/dashboard/project/vzdjnezimyxueawurdbc/auth/smtp) for regular email registration. Resend has a free transactional plan with sender-domain verification and quotas. No custom domain or sender was purchased. An alternative for a closed adult group is Google OAuth with explicitly approved test users. Enter a Web client ID and its secret in [Supabase providers](https://supabase.com/dashboard/project/vzdjnezimyxueawurdbc/auth/providers), register `https://vzdjnezimyxueawurdbc.supabase.co/auth/v1/callback` as the Google callback, and enable `NEXT_PUBLIC_GOOGLE_ENABLED` only after verifying age consent, existing-account linking and the group's access policy. Google-managed accounts use Google's recovery. Password accounts still need a working email sender. [Supabase SMTP limits](https://supabase.com/docs/guides/auth/auth-smtp) · [Resend pricing](https://resend.com/pricing) · [Google sign-in setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)

RBI publishes an RSS feed, and its copyright policy places conditions on reproduction and linking. MarketQuest keeps the current licensed metadata and quote adapters disabled while source rights and processing permission are unresolved. Fictional expansion, earnings, inflation, interest-rate and supply scenarios are labelled as simulations. They never set prices or alter settlement math. [RBI RSS](https://www.rbi.org.in/Scripts/rss.aspx) · [RBI copyright policy](https://rbi.org.in/scripts/Disclaimer.aspx)

## Mobile installation

- **Android Chrome** — Open the permanent URL, then use **Profile & settings → Install MarketQuest** when the browser offers installation. Chrome also offers **Install app** or **Add to Home screen** from its menu.
- **iPhone Safari** — Open the permanent URL, tap **Share → Add to Home Screen**, enable **Open as Web App** when shown, then add it. Sign into the same account in the installed browser app.
- **Optional Android launcher** — [Download the version 1.1 debug APK](../android/downloads/MarketQuest-Android-debug.apk). This Android 7+ test launcher opens the permanent HTTPS URL in the browser. It uses the previous debug signing key and does not depend on a preview. Its SHA-256 is `670a7a7d93511b191ecf4851e953071b3f66582a2f29934429f2e114fe972f46`. No app-store publication. Chromium and iPhone WebKit cover the browser behavior. Physical installation requires a device.

## Release evidence

- [Desktop dashboard](phase3/desktop.webp) · [iPhone-size daily session](phase3/mobile-daily.webp). These screenshots use a synthetic browser account.
- In five isolated Chromium Pixel 7 runs using 75 ms latency, 1.6 Mb/s downloads and a 4× CPU slowdown, median dashboard LCP moved from **2.71 s** to **2.46 s**. JavaScript stayed at **155 KiB** and CLS at **0.057**. The interface uses system body text and keeps the existing display font. The result is a lab measurement.
- An observed offline session for a beginner with a savings goal allocated 20 minutes and covered needs versus wants, then asked what reserve covers eight months of ₹201 monthly essentials. The server computes ₹1,608. Its simulated market challenge compared Luma Energy's chart range. A separate optional activity asked whether recovering sales improve cash flow when customers pay later.
- Lint, type checking, a production build, 42 unit/integration tests and 18 Chromium journeys passed. The hosted build validated TLS, rejected an unauthenticated scheduler request, prepared daily content and produced zero duplicate preparations on retry. Two independent sign-ins verified persisted quiz results. The test account was deleted.
- Production provider usage had zero recorded attempts before release. No live AI lesson was generated. No services were purchased, and paid usage remains disabled.
