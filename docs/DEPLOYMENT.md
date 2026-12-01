# Hosting

Local development uses Node 24 and a writable SQLite directory. For local production-build testing, explicitly select local mode and bind next start to loopback. On Vercel, use the Next.js preset, Node 24, npm ci and npm run build. Use hosted mode with Supabase PostgreSQL and Auth. Avoid placing SQLite on ephemeral serverless storage.

Apply all migrations and the curriculum seed to a staging project. Configure the database connection with a trusted CA and TLS. Use a Supabase transaction pooler for serverless connections if available. Supply public Auth URL/key at build time, and set the database URL, service role, admin UUIDs and optional provider keys only on the server. Apply network and secret controls in your hosting dashboard. Use separate production and staging projects.

Set APP_ORIGIN to the exact HTTPS origin. Configure Auth confirmation, recovery redirect and optional Google credentials. Test account creation, verified sign-in, refresh, recovery, sign-out, isolation and deletion with real staging users. Verify all admin operations as an authorized and an ordinary user. Configure human moderation and an operator contact before opening registration.

## Scheduler

An external scheduler can send GET /api/reminders with Authorization: Bearer followed by CRON_SECRET. An hourly or more frequent schedule gives better reminder precision. The application checks each opted-in learner's time zone and quiet hours. A repeated run uses owner/day/kind uniqueness. Email requires EMAIL_ENABLED=true, a verified EMAIL_FROM, RESEND_API_KEY, a hosted adult account and explicit email consent. Protect the cron secret in the scheduler and never place it in the URL. Set a provider budget and check scheduler frequency and timeout limits for the selected hosting tier. Deployment does not provision a paid scheduler.

## Cost planning

| Learners | Local demo recurring service fees | Example monthly AI volume if each learner requests one 2,000-token response per day |
| ---: | ---: | ---: |
| 1 | ₹0 | 60,000 tokens |
| 5 | ₹0 | 300,000 tokens |
| 20 | ₹0 | 1,200,000 tokens |
| 100 | ₹0 | 6,000,000 tokens |

The local estimate excludes existing equipment, electricity and connectivity. Hosted costs depend on current compute, egress, database storage, mail and scheduler quotas. For illustration only, at an assumed blended ₹100 per million tokens, the respective AI estimates are ₹6, ₹30, ₹120 and ₹600 per month. Input/output rates differ, some models bill reasoning and there are separate infrastructure costs. These are scenario calculations, not vendor quotes. Compare actual model and hosting prices before authorizing expenditure. Hosted cost can be zero within approved free quotas with paid integrations off.

No hosted environment, domain, paid model or external email delivery has been provisioned by this build.

Browser reminders use the authenticated inbox while a permitted workspace is open. A browser can display a due reminder once per day outside quiet hours. Closed-tab delivery requires the configured email service. Administrators can pause new league enrolment, suspend a reported league, control AI generation and inspect redacted application errors.
