# MarketQuest Phase 4 pilot

The [permanent production site](https://marketquest-two.vercel.app) serves the
approved Phase 4 application at `ab2428c`, Vercel deployment
`dpl_8fkiLT5NAkq9KEaiedgEFC8omnvk`. The [isolated test site](https://marketquest-auth-test.vercel.app)
is the only origin eligible for live Gemini. Both use the existing schemas.
No migration was required.

## Learning and simulation

Daily Quests uses learning goals, practice time, streaks, mastery and the results
of the last three sessions. Learners revisit missed or due topics with new
examples, including variable monthly allowances and loan repayment in INR.
Questions and grading stay on the server. The existing Sunday assessment and
daily award rules continue to apply. Existing daily plans keep their original
questions.

The Market simulator explains fictional event pressure, compares operating
margins and shows how a hypothetical loss would affect the value of a position.
Learning streaks and mastery appear in Quests. Private leagues show how many
members finished both parts of the weekly learning challenge.

## Verification

| Measurement | Baseline | Pilot release |
| --- | ---: | ---: |
| Pixel 7 sign-in layout shift | 0.160 | 0.000 |
| Pixel 7 sign-in LCP, median | 716 ms | 748 ms |
| Hosted first authenticated workspace request | 1,164 ms | 701–1,012 ms |
| Hosted median of five repeated workspace requests | 393 ms | 421–516 ms |

The mobile test used three fresh Chromium contexts per release, 75 ms latency,
1.6 Mb/s downloads and 4× CPU slowdown against separate loopback hosted builds.
The initial workspace timing includes provisioning a disposable learner. Hosted
measurements used the same pilot domain and database and Vercel runners in
different regions. Warm latency showed no measured improvement.

CI passed lint, type checking, the production build, 50 unit/integration tests,
18 Chromium browser scenarios, the admission test, Chromium and WebKit Auth
fixtures, iPhone WebKit and the isolated public-site smoke check. Native
installation on physical phones was outside the automated test.
[GitHub checks](https://github.com/hirenmp10/marketquest/actions/runs/47492387772/attempts/2)

Vercel registered /api/reminders on the isolated release at 13:00 UTC. The live
unauthenticated call returned 401. An authenticated invocation created four
plans, including a disposable learner's new curriculum plan, and sent zero
emails. A repeat created zero plans. The disposable Auth account and wallet were
removed after the test. The pooler handshake validated its certificate with
TLS 1.3. Production job records show automatic executions on December 3 and 4.
The first timer-driven execution on this isolated release remained pending at
verification.

[Pixel sign-in](phase4/mobile-sign-in.webp)

[Adaptive daily practice](phase4/mobile-daily-practice.webp) ·
[Fictional market scenario](phase4/mobile-market-scenario.webp). The screenshots
use disposable test data.

## Isolated Gemini verification

Gemini is restricted to the isolated Vercel origin and Supabase project.
The server checks the signed-in identity against the current adult admission
list. Each cloud action requires a fresh opt-in to the Gemini disclosure.
Mentor messages, conversation history, account identifiers and the learner's
portfolio stay within MarketQuest. Gemini gets selected public references and
an approved teaching style. Daily sessions send curriculum topics and coarse
study settings. The application calculates INR amounts and grades quizzes.

Use a dedicated unbilled AI Studio project. Save `GEMINI_API_KEY` as a sensitive,
server-only variable on the isolated Vercel project. Use these build and runtime
settings for the isolated candidate:

| Setting | Verified isolated pilot value |
| --- | --- |
| `AI_PROVIDER` | `gemini` |
| `AI_MODEL` | `gemini-3.1-flash-lite` |
| `AI_GEMINI_FREE_TIER_ENABLED` | `true` |
| `AI_GEMINI_ADULT_AUDIENCE_CONFIRMED` | `true` for the isolated adult admission list |
| `AI_GEMINI_UNBILLED_CONFIRMED` | `true` only after checking the project |
| `AI_PAID_CALLS_ENABLED` | `false` |
| `AI_GEMINI_MAX_RPM` | `10` rolling requests per minute |
| `AI_GEMINI_MAX_TPM` | `100000` conservatively reserved rolling tokens per minute |
| `AI_MAX_DAILY_REQUESTS` | `300` per project day |
| `AI_MAX_REQUESTS_PER_USER` | `20` per learner day |
| `AI_DAILY_BUDGET` | `600000` tokens |
| `NEXT_PUBLIC_GEMINI_PILOT` | `true` in the isolated build |

The model metadata returned input and output ceilings of 1,048,576 and
65,536 tokens. MarketQuest caps the output at 1,250 tokens, checks project
request and token ceilings before sending, and resets its project request
counter on Pacific time. The learner request limit and shared token budget
reset at midnight IST. A 15-second spacing rule gives other learners a
chance to use the shared capacity. Provider quota errors pause new calls
for a minute. Mentor replies can be reused for 30 days with consent and
current admission. Cache hits use zero new Gemini quota.

The operator reported 15 RPM, 250,000 TPM, and 500 RPD on the Free Tier
in Default Gemini Project. The isolated build matched the operator's
fingerprint before deployment `dpl_D65S9f1xvmMaTdKbdBoDugMfT2jq` was assigned.
Repeat the key match before using a rotated key. The authenticated Google
`keys.lookupKey` API requires project IAM and an OAuth identity. Alternatively,
compare a SHA-256 fingerprint from the project owner with the server-only
secret in the isolated build using `MQ_GEMINI_EXPECTED_SHA256` as a build-only
input. The probe logs only whether the values matched.
[Google pricing](https://ai.google.dev/gemini-api/docs/pricing) ·
[Google rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) ·
[Google terms](https://ai.google.dev/gemini-api/terms)

The isolated hosted build probe runs with `MQ_VERIFY_GEMINI_PILOT_BUILD=1`
as a build-only variable. It uses disposable identities and removes them
after testing. It verifies admission, current consent, revocation, live
mentor and daily calls, app caching, the minute limit, adaptive revision,
independent numerical checks and idempotent grading. Its test data is
reserved for the isolated project. In the higher-limit build, parallel
identical mentor requests generated once, the repeat used the cache, and
the mentor and daily calls metered 352 and 423 tokens.

Daily preparation always uses the offline curriculum in the free Gemini
pilot. An admitted learner can opt into Gemini for an unopened plan. The
ready-to-use plan stays available during quota exhaustion or provider
failure. The scheduled-job table records the first successful Vercel clock
request for each date at `vercel-cron/adventures/YYYY-MM-DD`. Compare it with
the Vercel cron window (18:30–19:29 IST). The existing `adventures/YYYY-MM-DD`
row can include earlier manual checks.

## Production rollout and rollback

The approved rollout preserved the current production project and staged
the candidate with domain assignment skipped before promotion. Use
`NEXT_PUBLIC_GOOGLE_ENABLED=false`, `NEXT_PUBLIC_GEMINI_PILOT=false`,
`AI_GEMINI_FREE_TIER_ENABLED=false`, and `AI_PAID_CALLS_ENABLED=false` for
the first production release. Leave the production Google provider disabled.
Use the existing production database. No migration or transfer of pilot
accounts, consent or keys is required.

Verify TLS, build output, authenticated workspace and session persistence,
curriculum mode, daily grading, and the cron registration before assigning
the permanent domain. Retain the current deployment ID from Vercel before
promotion. If validation fails after promotion, roll back to
`dpl_WUSQiKS2YZfVeSbFziACUrcyrvVC` on the existing production project, then
verify the permanent domain and cron registration.

Supabase's default sender is limited to project-team addresses. A no-purchase
pilot can use a dedicated Gmail sender with two-step verification and an app
password entered directly into isolated Supabase Auth SMTP. Verify signup and
password recovery at approved external inboxes before applying any SMTP settings
to production. Production Google remains disabled under its existing admission
and OAuth release gates.
[Supabase Auth SMTP](https://supabase.com/docs/guides/auth/auth-smtp) ·
[Google app passwords](https://support.google.com/accounts/answer/185833)

### Gate for production Gemini

The verified pilot key belongs to the Default Gemini Project identified by
the operator. Its SHA-256 matched the Vercel value inside an isolated build.
The AI Studio Free Tier limits supplied by the operator were 15 RPM, 250,000
TPM and 500 RPD, with billing setup inactive. The key stays in the isolated
project. Provider billing status comes from AI Studio.

Production currently has no private admission policy or approved-learner
table, and the compiled provider gate accepts only the isolated origin and
Supabase project. Before changing the production gate:

1. Confirm an adult-only invite audience and permitted Free Tier regions for
   the Gemini-enabled client. If the public education site is likely to be
   accessed by minors, keep the provider on a separate adult-only client.
2. Approve and review the private production admission tables and active
   consent policy using a production-like copy first. Grant only the access
   needed for the gated service. Record production approvals separately from
   pilot approvals. Preserve existing identities, credentials and learning data.
3. Configure a dedicated unbilled key through the target project's sensitive
   environment settings. Verify its project and fingerprint before deployment.
   Keep the paid-provider switch and production Google sign-in disabled.
4. In an unassigned build, verify allowlisted adults, declined and revoked
   consent, unapproved sessions, user-data exclusion, concurrency, quota
   limits, the provider backoff, and the offline scheduler. Verify production
   origin and Supabase bindings separately. Obtain rollout approval before
   assigning an adult production domain.
5. To pause cloud generation, use the operator kill switch and redeploy
   with the provider flag off. Keep the offline scheduler and public
   email/password access available. Rehearse Vercel rollback before rollout.

[Gemini age and regional terms](https://ai.google.dev/gemini-api/terms) ·
[Google Cloud key ownership lookup](https://docs.cloud.google.com/api-keys/docs/reference/rest/v2/keys/lookupKey)
