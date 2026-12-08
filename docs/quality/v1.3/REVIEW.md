# MarketQuest V1.3 isolated review

V1.3 builds on educational candidate `f4bcaf2`. The stable production site
continues to serve V1.2.1 while the candidate is reviewed. The five primary
destinations, installed app identity, accounts and existing learning records
carry forward. This candidate requires no paid provider.

## Audit and experience

| Area | Earlier behavior | Candidate |
| --- | --- | --- |
| Academy | Three illustrations repeated over twelve world cards | Twelve original local vector illustrations, optional overview map and a per-world list of unrestricted skills |
| Home | Existing goal-aware recommendation and revision controls | A mission summary distinguishes first practice, regular application, overdue revision and advanced practice. Joined private groups appear for eligible learners |
| Quests | Daily plan, virtual exchange scenarios and progress counters | Two-decision financial adventures, combined boss practice, an interest comparison with keyboard sliders and a readable data table, and a collection derived from earned learning evidence |
| Reminders | Foreground polling could display a browser notification | The existing scheduler can send encrypted Web Push through the registered worker. Foreground polling refreshes the in-app inbox |
| Leagues | Typed invite code and weekly XP ranks | Private revocable links and QR, adult verification checked on the server, optional badge sharing, block and existing report workflow, ranks based on unique learning evidence |
| App sharing | Manual copy of the address | Native share sheet, copy fallback and locally generated QR for the permanent production domain |

Financial adventures use fictional whole-rupee outcomes. An answer changes
only the open adventure. Multi-topic boss practice is an optional rehearsal.
Account XP, mastery and badges still come from the existing server-side
assessments and delayed evidence. An adventure can be replayed freely.

The twelve SVGs in `public/art/worlds/` were drawn for MarketQuest during this
review using original geometry. They contain no external images, scripts or
fonts. Shape motifs represent budgeting, emergency savings, banks, credit,
investment growth, company ownership, statements, charts, diversification,
supply and demand, shops and long-term planning. Adjacent text identifies
each world. The illustrations act as decorative companions to that text.

## Notification behavior and capacity

- Profile has an explicit device permission action and category choices.
  Defaults select only the daily mission, with delivery disabled at account
  creation. Disabling the account switch removes all registered devices.
- An installation supports up to four subscriptions per adult account. A
  subscription cannot be transferred by another account. Signing out
  disconnects the current browser. The authenticated app resynchronizes the
  browser subscription when it opens. Devices inactive for 60 days, or
  rejected by their service with HTTP 404 or 410, are removed.
- Stored keys and endpoint addresses use AES-256-GCM and are bound to the
  subscription owner. Egress uses HTTPS allowlisted browser push services,
  rejects redirects and has a timeout. Generic notification copy contains
  no nickname, balance, lesson title, identity or progress.
- The scheduler reserves one attempt per device and local calendar day,
  with a 20-attempt UTC daily budget and up to five upstream requests in
  parallel. A network timeout can leave delivery unknown. The scheduler
  does not resend an ambiguous result. Vercel's Hobby daily cron checks
  between 18:30 and 19:29 IST and can skip a preferred time or quiet
  period outside the invocation. A settings test is an explicit foreground
  request and reports whether the push service accepted the packet.
- No provider sends to guardian-managed or unverified accounts. Production
  Google sign-in and Gemini remain off. A verified adult has to opt into
  private leagues separately from device notifications. Invite tokens expire
  after seven days, can be replaced or revoked, and do not identify users.
  The link is retained on the browser where it was opened. On another
  device, reopen the original link after sign-in.
- Before migration, the isolated Supabase database contained 13,981,363
  bytes. The schema added three small indexed tables and directly verified
  that browser database roles had no read grants. The app limits push to
  20 attempts a day, about 600 attempts in a 30-day month. At roughly 2 KiB
  per encrypted request that is about 1.2 MiB of application push payload
  and headers per month, before transport overhead. Dashboard month-to-date
  team transfer and spend remain operator figures.
- [Vercel cron limits](https://vercel.com/docs/cron-jobs/usage-and-pricing)
  and [Supabase usage and billing](https://supabase.com/docs/guides/platform/billing-on-supabase)
  describe the applicable free plans.

## Owner acceptance

Use an eligible adult account on the isolated review origin. Open the
candidate in Android Chrome, install from the browser menu and open the
launcher icon. In Profile & settings, check device availability, choose a
category, connect the device and grant permission. Tap **Send a test** and
check the phone's notification tray. Tap the notification to verify its
destination. Tap **Test with the app closed**, close the app immediately,
and look for the test in about 15 seconds. Tap it and verify that the
session restores. The unassigned review build leaves the existing pilot
alias and its clock-driven scheduler untouched. It uses the same delivery
function for this delayed test and scheduled notifications. Repeat on a
supported iPhone installed from Safari when a physical device is available. Desktop or WebKit automation is separate
evidence.

The review requires one tested Android device. If VAPID is absent, create
a distinct key pair for the candidate and a randomly generated 32-byte
base64url storage key. Bind the private values as sensitive environment
variables in an approved deployment environment. Keep them out of chat,
build output and Git. Set `WEB_PUSH_SUBJECT` to the support mailto address
and `WEB_PUSH_PUBLIC_KEY` to the matching public key. Enable
`WEB_PUSH_ENABLED` only after the isolated schema and both keys are
verified. The push subject is a contact address. It does not send mail.

## Production upgrade and rollback

1. Require approval of the exact candidate and physical Android delivery.
   Confirm the policy, scheduler window and current free-tier account usage.
2. Capture the current production deployment ID and aggregate database
   consistency evidence. Apply the two additive SQL files on the existing
   Supabase project. Leave provider flags and the existing domain alone.
3. Build the candidate against the original production project with
   optional providers disabled. Verify auth, mounted routes, the unchanged
   manifest identity, offline guide, worker activation, and saved learner
   activity before moving the alias. Web Push activation can use distinct
   approved production keys after acceptance.
4. If a release gate fails after promotion, remove the push flag and
   restore the last Ready V1.2.1 deployment from Vercel. The same worker URL
   updates in place and the prior worker knows how to clean the public
   guide cache. Keep the additive tables during rollback so subscription
   and block preferences can be recovered safely. Deleting any retained
   auxiliary records needs a separate explicit retention decision.

The educational review remains subject to independent educator review and
human transfer evidence. The synthetic journeys measure product behavior.

## Paired screenshots

The same fresh synthetic learner and browser dimensions were used on both
builds. The phone used the dark appearance at 412 × 870. The desktop used
the light appearance at 1280 × 790. The candidate map is expanded to show
the new world selector.

| View | Educational baseline | V1.3 candidate |
| --- | --- | --- |
| Phone home | [Before](gallery/before-home-mobile.png) | [After](gallery/after-home-mobile.png) |
| Phone Academy | [Before](gallery/before-atlas-mobile.png) | [After](gallery/after-atlas-mobile.png) |
| Desktop home | [Before](gallery/before-home-desktop.png) | [After](gallery/after-home-desktop.png) |
| Desktop Academy | [Before](gallery/before-atlas-desktop.png) | [After](gallery/after-atlas-desktop.png) |
| Adventure worked decision | | [Phone](gallery/after-adventure-mobile.png) · [Desktop](gallery/after-adventure-desktop.png) |

The installed-mode upgrade check used one origin and one browser session.
Switching from the educational build to the candidate replaced the worker's
public cache from v3 to v4. The manifest identity, session, progress, XP,
orders and wallet matched across the upgrade. The public field guide loaded
with the browser set offline.
