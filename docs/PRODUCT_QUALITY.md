# MarketQuest product quality review

Production is hosted on the existing Vercel Hobby project at [marketquest-two.vercel.app](https://marketquest-two.vercel.app). The database and the single production function region are both in Tokyo.

## Screenshots

All screenshots use anonymous or synthetic test accounts and Chromium device profiles.

| Screen | Before | After |
| --- | --- | --- |
| Desktop dashboard | [Before](quality/before-desktop-home.webp) | [After](quality/final-desktop-home.webp) |
| Pixel dashboard | [Before](quality/before-pixel-home.webp) | [After](quality/final-pixel-home.webp) |
| iPhone market simulator | [Before](quality/before-iphone-market.webp) | [After](quality/final-iphone-market.webp) |
| Desktop Academy | | [After](quality/final-desktop-learn.webp) |
| Hosted account entry | | [Desktop](quality/after-desktop-signin.webp) · [iPhone](quality/after-iphone-signin.webp) |

## Performance

The local dashboard measurements use the production build with an isolated SQLite database, Chromium’s Pixel 7 profile, freshly opened contexts, 75 ms network latency, 1.6 Mb/s download, and a 4× CPU slowdown. Reported values are medians of five runs.

| Local dashboard measure | Before | After |
| --- | ---: | ---: |
| Largest Contentful Paint | 3.25 s | 2.71 s |
| JavaScript transferred | 219 KiB | 155 KiB |
| Workspace response time | 179 ms | 171 ms |
| Cumulative Layout Shift | 0.057 | 0.057 |

The dashboard still exceeds the 2.5 s LCP target in this lab profile. The public signed-out page measured 1.71 s LCP in a separate throttled Pixel run and issued no workspace API calls. These figures do not represent field Core Web Vitals. [Public browser run](https://github.com/hirenmp10/marketquest/actions/runs/47049911646)

A separate Vercel build-runner experiment used the real Supabase connection and 16 read-only statements, three repeats per variant. Median elapsed time was 2,654 ms serial and 444 ms pipelined. This measures database round-trip overhead from the build runner, not the request latency users see in Tokyo. Production state now batches independent reads, reuses the market rules within the transaction, and shares only the current minute’s deterministic public quotes. The daily plan, mentor, news and observation requests can return just their own results.

## Verification

Local lint, type checking, the production build, 41 unit and integration tests, and 16 Chromium end-to-end tests passed. GitHub Actions also passed the public Chromium smoke test and the iPhone WebKit suite on macOS.

| Journey | Evidence |
| --- | --- |
| Landing, sign-in, signup, recovery and session retention | Hosted UI automation with isolated network fixtures at desktop, Pixel 7 and iPhone 13 dimensions. Includes password visibility, confirmation cooldown, explicit resend, reset request, and signed-in reload. A recovery callback regression verifies that the password form remains visible until the replacement password is saved. |
| Real Auth confirmation, password reset and sign-in | Production Supabase accepted signup verification, refreshed a session, verified recovery, rejected the old password and accepted the new one. The isolated test user was removed. Admin-generated links exercised token verification without sending test email. |
| Onboarding, dashboard, Academy, lessons and quizzes | Browser suite exercised profile setup, lesson attempts and XP, daily quizzes, reload persistence and learning navigation. The built hosted release also checked that quiz progress, XP and profile settings persisted across two independent Supabase sign-ins. It removed the temporary learner after testing. |
| Market simulator, portfolio and Finance lab | Browser suite exercised buy, sell, insufficient funds, limit-order cancellation, expense persistence and compound interest. Existing unit and PostgreSQL policy suites also ran. |
| Mentor, quests, private leagues and settings | Browser suite exercised mentor replies, quiz progress, league invitation and revocation, consent, account deletion and protected admin access. |
| Responsive layouts | All 12 workspace routes were loaded at desktop, Pixel 7 and iPhone 13 dimensions before and after. No horizontal document overflow or uncaught page errors were observed. |
| Mobile installation and offline behavior | Browser tests checked the manifest, icons, iOS splash links, service worker, and the offline guide. The cached content excludes private API data. A persistent Chromium Pixel profile reported no PWA installability errors. |

## Changes

- Gave sign-in, account creation, confirmation and recovery clear screens and controls, with a visibility toggle, cooldown and retry handling. Fixed a timing race where the restored session could open the workspace before the new-password form. The account entry screen loads without workspace navigation.
- Added an illustrated entry page, world progress, daily practice and onboarding shortcuts, clearer map progress, readable simulator price ranges, larger mobile chart controls and installation instructions.
- Deferred the browser auth SDK, removed empty database transactions, and eliminated redundant account snapshots. Old clients can still request a full snapshot with daily or mentor results.
- Used targeted mentor context queries only when the learner opts in. Grouped independent reads without changing mutation serialization, grading, position math or market prices.
- Committed Tokyo function placement and server-only Supabase CA binding. The Vercel build verifies TLS and the initialized schema before publishing.

## AI and daily learning

- **Active without credentials:** Daily plans come from approved curriculum, mastery, progress, study goals and recent reviews. The server creates and grades questions and saves the day’s plan and result. Mentor replies use curriculum topic matching and optional learner context. The market is deterministic and synthetic.
- **Implemented and fixture-tested:** OpenAI and Gemini structured generation for the learning studio, daily coaching and mentor. Paid calls require an explicit enable flag, model, key and budget. New Academy drafts require review. Valid generated results can be cached.
- **Production:** Paid calls remain disabled. No live provider key or provider response was tested. Provider credentials, if authorized later, belong in Vercel’s sensitive server-side configuration.

## Remaining limitations

- Supabase’s default sender only delivers to authorized project-team addresses. An approved SMTP configuration is needed before public student enrollment or reliable password recovery for arbitrary addresses. Email verification stays required. [Supabase email delivery limits](https://supabase.com/docs/guides/auth/auth-smtp)
- Browser emulation covers device layouts and installation readiness. Physical Android and iPhone installation, standalone behavior and field responsiveness need device verification.
- The Cloud workspace restricts direct requests to the production app’s hostname. GitHub Actions runs the public smoke check independently of this workspace. See [release verification runs](https://github.com/hirenmp10/marketquest/actions/workflows/ci.yml?query=branch%3Arelease%2Fphase-2).
