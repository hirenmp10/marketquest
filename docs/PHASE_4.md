# MarketQuest Phase 4 pilot

Phase 4 is running on the [isolated test site](https://marketquest-auth-test.vercel.app)
from application commit `e484a9a`. Production remains on `316ffd1`. The app
uses the existing schema and curriculum. No migrations are required.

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

## Independent release gates

Gemini 3.1 Flash-Lite has free text input and output. The active RPM, TPM and
RPD allowances come from the owner's AI Studio project. Phase 4 used no live
Gemini credentials or requests. Start with a dedicated unbilled project for
approved adult pilot users, a sensitive `GEMINI_API_KEY` in the isolated
Vercel project and the caps in [the setup guide](PHASE_3.md). Leave paid
generation off. The curriculum and offline mentor run independently.
[Google pricing](https://ai.google.dev/gemini-api/docs/pricing) ·
[Google rate limits](https://ai.google.dev/gemini-api/docs/rate-limits)

Supabase's default sender is limited to project-team addresses. A no-purchase
pilot can use a dedicated Gmail sender with two-step verification and an app
password entered directly into isolated Supabase Auth SMTP. Verify signup and
password recovery at approved external inboxes before applying any SMTP settings
to production. Production Google remains disabled under its existing admission
and OAuth release gates.
[Supabase Auth SMTP](https://supabase.com/docs/guides/auth/auth-smtp) ·
[Google app passwords](https://support.google.com/accounts/answer/185833)
