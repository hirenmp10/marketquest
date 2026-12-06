# MarketQuest V1.0 release candidate

Production uses the existing [MarketQuest website](https://marketquest-two.vercel.app).
The [isolated adult pilot](https://marketquest-auth-test.vercel.app) handles
consented Gemini testing and approved Google sign-in. Keep the two Supabase
projects, domains, OAuth clients, and secrets separate.

## What changed

- All 61 Academy objectives have their own worked example. Variable-allowance
  questions assess planning for lower months. The business lesson distinguishes
  gross profit from gross margin.
- The scheduler prepares daily practice for returning learners with saved XP even
  if their original profile predates the welcome tour. It preserves their preferences.
- The savings and credit calculators return zero months for a completed goal
  or cleared balance. They check for an insufficient payment while money is owed.
- Market chart prices stay readable on narrow screens. The sign-in form keeps
  its reserved space during session checks and announces the status.
- Production OAuth now fails closed at the workspace API. The server checks
  the method only after Supabase verifies the access token. If production Google
  is enabled, all workspace sessions are checked against the current private
  adult admission policy, including existing accounts and automatic links.
  Existing password sign-ins continue with production Google disabled.

The release uses the existing schema. There are no changes to stored learner
progress, trade settlement, wallets, or account IDs.

## Test evidence

- Lint, type checks, 61 unit and integration tests, a production build, and
  19 Chromium browser scenarios passed for the mobile candidate. Browser coverage includes
  desktop and mobile navigation, lessons and assessments, quiz grading and
  reward replay, mentor fallback, virtual buys and sells, limit orders,
  calculators, private leagues, settings, and data privacy.
- The loopback GoTrue, PostgreSQL and Mailpit fixture covered 11 authentication
  and onboarding scenarios, including confirmation and resend, failed sign-in,
  recovery, registration and wallet deduplication, relinking rejection,
  onboarding resumption on a second device, logout, and account deletion.
  This verifies the flow using test inboxes.
- The owner confirmed that the isolated Android app opens without browser
  controls. In an installed Chromium window, the loopback Auth fixture passed
  confirmation, session restoration, logout, keyboard and compact layout
  checks, Academy XP, virtual trading and a cross-origin PKCE return using a
  test identity provider. Live Google return on a phone still awaits a
  participant. The iPhone CI suite covers WebKit browser behavior.
- The pilot automatically ran on December 5, 2026 at 19:09:29 IST. It added
  zero duplicate plans after the earlier manual check prepared four. Production
  automatically ran at 19:23:23 IST. Its returning learner had saved XP but lacked
  the old onboarding flag, so that run reported zero new plans. The release
  candidate corrects the eligibility check and has a regression test. Both checks
  used the clock-specific job record. Neither had a matching error record.
- The isolated adult pilot previously passed real Gemini generation, verified
  key binding, consent and revocation, quota tracking, cache reuse, and
  duplicate prevention. Production continues using reference-guided learning.
- A targeted scan covered 360 versioned text blobs for common credential
  patterns and service-role tokens. It found no recognizable credentials.
  Rotate any confirmed exposed credential in its provider console, replace its
  secure binding and verify the replacement before revoking the old value.

## Installation

On Android, open the intended site in Chrome and choose **Install app**. If
Chrome shows **Add to Home screen** first, choose **Install** when offered.
Launch the new icon from the app drawer and confirm Profile & settings shows
**Running as an installed app**. A Chrome shortcut opens a browser tab. The
legacy 1.1 APK also shows browser controls because it opens a Custom Tab. Use
the installed web app for V1.0. Sign in with the same account to restore your
progress.

On iPhone, open MarketQuest in Safari, tap **Share → Add to Home Screen**,
enable **Open as Web App** if offered, and tap **Add**. Open it from the home
screen and sign in. Account changes and trading require a connection. The
public field guide is available offline after the first online visit.

A Trusted Web Activity is a free option for distributing an APK later.
It needs a dedicated release signing key and a matching Digital Asset Links
statement at `/.well-known/assetlinks.json` on the target HTTPS origin.
Chrome shows browser controls when origin verification fails or when the user
navigates outside a verified origin, as during Google sign-in. Any TWA APK
needs an Android test that covers the verified launcher, the return from Google
to MarketQuest in the same browser session, and upgrades signed with the same
release key. The old debug signer should not be used to establish origin trust.

## Production integration gates

The release candidate can serve the existing password accounts while these
checks are completed. Publish the final `v1.0.0` tag after the required hosted
authentication flows pass.

1. **Confirmation and recovery passed.** Production Gmail SMTP delivered a
   signup confirmation and a recovery message to the authorized external
   inbox. The recipient confirmed the signup and used the reset password to
   sign in. The temporary account and its associated workspace were removed,
   and email confirmation remains required. Keep the app password in
   [Supabase Auth SMTP](https://supabase.com/dashboard/project/vzdjnezimyxueawurdbc/auth/smtp).
   [Supabase SMTP](https://supabase.com/docs/guides/auth/auth-smtp) · [Google app passwords](https://support.google.com/accounts/answer/185833)
2. **Google is disabled in production.** Confirm the exact verified email,
   adult eligibility, acceptance date and production privacy notice version
   for each approved learner, including existing accounts that will keep
   access. Apply the private admission schema after review, check grants, and configure
   the Before User Created hook. Use the production Google Web client and
   callback at `https://vzdjnezimyxueawurdbc.supabase.co/auth/v1/callback`.
   Allow `https://marketquest-two.vercel.app/?oauth=google` in Supabase.
   Keep the public button off while verifying provider-side rejection, an
   approved new learner, and automatic linking to the original verified
   learner account. Check that its wallet and progress are preserved. Pilot
   consent applies only to the pilot.
   [Supabase Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
3. **Gemini is pilot-only.** The provider is pinned to the isolated origin and
   database. Production activation requires an approved adult-only application
   scope in eligible Free Tier regions, explicit current consent, and a
   separate unbilled server key. Keep the offline curriculum available and
   paid calls disabled.
   [Production Gemini safeguards](PHASE_4.md) · [Google terms](https://ai.google.dev/gemini-api/terms)

## Maintenance and rollback

Keep the existing daily Vercel schedule at 13:00 UTC. Inspect the
`vercel-cron/adventures/YYYY-MM-DD` record for the clock invocation and the
`adventure-errors/YYYY-MM-DD` record if it is missing. A zero prepared count
can indicate that the day’s plans already exist. Keep Supabase backups and
access tokens in secure tooling.

Before every deployment, note the current production deployment ID and check
the exact project and domain. Rebuild and verify an unassigned candidate,
then promote it. For the mobile candidate the current production rollback target is
`dpl_ECBbUjgjBZRRMF956SFG1JtEkGoP`. Roll back the application deployment through
the existing Vercel project, verify the public domain and recheck password
authentication and cron registration. Stored learner data stays in Supabase.
