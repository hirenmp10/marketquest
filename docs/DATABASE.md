# Persistence and isolation

SQLite with WAL and foreign keys serves the local demo. A request acquires an in-process queue and opens BEGIN IMMEDIATE before reading funds, checking reservations or granting learning credit. SQLite also locks across processes. Hosted mode uses postgres.js, verified TLS and PostgreSQL transactions with an advisory transaction lock. This simple lock prioritizes correctness at student-project scale. Measure contention before increasing traffic. Use owner-level locks and consistent cross-owner lock ordering in a later scaling change.

Apply 001_core, 002_rls, 003_learning and 004_hosted in order through a trusted administrator. 001 and 003 are shared SQL and run idempotently on local startup. The hosted-only migrations enable RLS, revoke browser DML grants and install an Auth deletion trigger. The server connection needs authority for the listed operations. The only granted private browser read is an authenticated learner's own profile. All other access goes through validated server operations.

| Domain | Records and invariants |
| --- | --- |
| Identity | Profiles, preferences, adult/social consent records and expiring hashed guest sessions. Hosted authentication validates the bearer token with Supabase. |
| Academy | Worlds, objectives with reviewed references, versioned lessons with embedded quiz data, assignments, attempts, concept mastery and due dates. XP has a unique owner/event pair. |
| Exchange | Wallets in paise, per-symbol positions and aggregate cost basis, orders with their fill quantity, execution price, fee and time, watchlists and private journals. An owner/request ID is unique. Reservations derive from pending orders. |
| Analytics | Mark-to-market equity and allocation derive from actual fills and the seeded historical quote function. The replay scenario catalogue has independent seed, start tick and study objective. |
| Practice and social | Saved hypothetical plans, daily activities, private leagues, memberships, expiring codes, quiz participation, shared simulated budgets, reports and suspended leagues. |
| Operations | AI usage, generation leases, mentor reference cache, notices, scheduled-run summaries, runtime settings, rate limits and administrative audit records. |

Reference data is safe to seed in production. Curriculum seed conflicts preserve edited references. Integration tests create isolated development accounts and scenarios. Financial amounts use integer paise throughout order accounting. A wallet begins with 10,000,000 paise. Account removal cascades owned private records. Review backup retention and deletion policies separately.

The seed contains 12 worlds, 61 reviewed objectives and 10 synthetic companies. Regenerate it with npm run seed:sql after editing the curriculum. Mastery assessments, attempt scores, private fictional expense entries, expiring group activities, moderation exclusions and redacted application error categories are persisted alongside the domain records. The portfolio equity chart rewinds actual fills over its 96-minute display window.
