# MarketQuest authentication and account audit

The audit starts at `d3e45bf` on `release/phase-2`. Changes are kept on the separate `audit/auth-account-management` review branch. Production remains at [marketquest-two.vercel.app](https://marketquest-two.vercel.app). This work changes authentication behavior and existing error messages while preserving the interface layout, controls and styling.

## Production observations

- Vercel reported a ready production deployment. The live Supabase Auth Site URL is `https://marketquest-two.vercel.app` and the exact password-recovery path `https://marketquest-two.vercel.app/profile` is allowed.
- Email signup and confirmation are enabled. Supabase uses its restricted default sender with a configured limit of two emails per hour and one-hour verification links. Custom SMTP and Google sign-in are disabled. Application and Auth settings were inspected read-only. The sampled production invocation window contained no suitable login traffic for a timing comparison.
- Production accounts, wallets, RLS policies, provider settings and data were preserved. All write tests used disposable accounts and a fresh PostgreSQL database. There was no production promotion.

## Corrections

| Finding | Correction |
| --- | --- |
| A rejected session left a signed-in workspace visible, and late responses could overwrite the current view during an account change. | Clear private state on hosted 401, sign-out or an SDK identity change. Discard stale responses and queued work. Do not automatically replay a financial action. |
| Provider outages could look like session expiry. | Preserve the session on retryable Auth errors and return a retryable service error. Keep verifying hosted identity on the server for each request. |
| Sign out ignored provider errors and used the provider’s default global scope. | Report failures through the existing status UI and sign out the current device. Other device sessions can remain usable. |
| The sign-in form relied on React state for the email and browser-native submission defaulted to GET before hydration. | Read the email from the submitted form so silent autofill works, and use POST for native form submission so credentials stay out of the URL. |
| Used or expired links could send a learner back to the sign-in form without explanation. | Reuse the existing status field for safe link messages. Invalid recovery stops at a new reset request and removes rejected tokens from the address bar. |
| Hosted account deletion repeated a database deletion after Auth had already removed the profile through the existing database trigger. | Use the Auth-triggered cascade for hosted accounts. Keep the isolated guest deletion path. |
| The disabled Google path used the implicit OAuth flow. | Prepare a PKCE-only Google initiation and callback using `/?oauth=google`. Keep email links usable across devices. Leave the button hidden and provider disabled. |

## Isolated verification

Run `scripts/run-auth-audit-fixture.sh` after installing dependencies and Playwright. It creates temporary loopback GoTrue, PostgreSQL and Mailpit services and removes them when done. Browser and application writes go only to these services. `MQ_ENGINE=webkit` selects WebKit when installed. The existing [CI workflow](../.github/workflows/ci.yml) runs the fixture on the audit branch.

The fixture exercised browser signup, the age-and-consent checkbox, real SMTP submission to the local mail sink, unconfirmed and incorrect password rejection, confirmation resend and cooldown, duplicate signup, expired and reused confirmation links, remembered sessions, refresh, hosted 401 handling, device-local logout, a real recovery-message link, rejection of invalid and reused recovery links, and hosted deletion. Successful tests reached the registered learner’s authenticated dashboard.

Independent desktop and phone-sized contexts verified one wallet on concurrent first use, the ₹1,00,000 starting balance, no XP inflation on onboarding or re-answering, and shared wallet, portfolio, orders, completed lessons, badges, XP, preferences, expenses, journal, league membership and daily results for one identity. A second identity had its own ₹1,00,000 wallet and could not access or modify the first learner’s pending order, completed lesson or private expense. The fixture verified unauthorized administration and cascaded deletion. The existing integration suite separately tests RLS and guest workflows.

The sign-up checkbox records user intent in the interface. It does not independently verify age or prevent a direct call to Supabase’s signup API. Hosted authorization uses verified Supabase identity, and adult-only features continue to use the recorded profile setting. Provider-side admission policy is an additional requirement before enabling broader registration or OAuth.

## External approval and setup

Confirmation and recovery messages were captured from a real isolated GoTrue SMTP transport. Delivery to an external inbox and spam classification require an approved production sender. Use [Supabase SMTP settings](https://supabase.com/dashboard/project/vzdjnezimyxueawurdbc/auth/smtp) with an approved verified sender. Resend offers a free plan with sender domain verification and quotas. An existing Google SMTP sender is another supported option for a small private group, subject to its account and deliverability limits. Keep email verification enabled. [Supabase SMTP guidance](https://supabase.com/docs/guides/auth/auth-smtp) · [Resend pricing](https://resend.com/pricing)

Google activation requires approval for the button and account-admission policy. Configure a Google Web OAuth client against the Supabase callback `https://vzdjnezimyxueawurdbc.supabase.co/auth/v1/callback`. Use an allowlisted test group, register `https://marketquest-two.vercel.app/?oauth=google` in Supabase’s redirect list, and verify claims, email identity and linking in a dedicated Supabase project before enabling it. Supabase links identities using verified addresses, and MarketQuest continues to use the verified user UUID for ownership. The tests in this audit cover the PKCE client setup. Actual Google consent, linking and existing-account continuity need the authorized isolated provider. [Supabase Google OAuth documentation](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Supabase identity linking](https://supabase.com/docs/guides/auth/auth-identity-linking)

Use provider settings for credentials. A physical-device run remains needed for the installed PWA, Android launcher and browser implementations inside third-party apps. Production promotion requires approval.

## Performance sample

One loopback Chromium run measured sign-in LCP at **336 ms**, the password request at **311 ms**, sign-in through dashboard readiness at **667 ms**, remembered-session restoration at **992 ms**, reload through a refresh response at **232 ms**, reload through dashboard readiness at **349 ms**, and the logout request at **83 ms**. These are isolated lab timings. Production login latency and field Core Web Vitals remain unmeasured for this patch. Credential submission and session refresh were distinct requests, and remembered-session reopening made no new password request.

Local lint, strict TypeScript, production compilation, **44 unit and integration tests**, **18 Chromium E2E tests**, and **9 hosted authentication fixture checks** passed.
