# Security model

Guest sessions use 256-bit random tokens with hashed server storage, expiry, HTTP-only and SameSite cookies, plus Secure on HTTPS. Hosted deployments verify Supabase access tokens on the server. Admin operations require a verified hosted user whose UUID is in the server allowlist. Local guests cannot become admins. Deployment mode fails closed on hosted platforms. Keep local demo servers private.

Parameterized queries, strict order validation and transaction locks protect balances and rewards. Browser roles lack direct write privileges. Server commands scope private operations to the authenticated actor. Private groups require adult eligibility and sharing consent. Invitations expire and can be rotated. There are no public profile directories or direct messages. All user-visible strings use React text escaping. Server errors omit secrets and database details.

Mutation routes check JSON input, request origin and identity, and apply rate limits. Paid requests have separate durable limits. Secrets stay outside the public bundle. The Content Security Policy restricts external origins and framing. Next hydration currently uses inline scripts. Evaluate a nonce-based policy before wider public deployment. The service worker only writes public assets to Cache Storage.

Review production access, database role privileges, backup recovery, request-body limits at the edge, abuse monitoring, hosting logs, the Auth confirmation/recovery configuration and credential rotation before launch. Use the dependency audit and isolate all test databases. No external penetration-test or certification claim is made.

## Owner-only HTTPS preview

Use `APP_MODE=preview` only on an owner-authenticated HTTPS portal. Build and run with the same environment. Set `APP_ORIGIN` to its exact HTTPS origin with no trailing slash. Generate a random 256-bit key, give it privately to the owner, and set `MQ_PREVIEW_KEY_SHA256` to the hexadecimal SHA-256 digest of the key text. Keep the raw key outside Git and URLs. The owner enters it once per new browser session. Existing unexpired game cookies resume their original SQLite profile. A browser without that cookie starts its own profile after authentication.

All game commands require the exact browser Origin plus the configured host. If the TLS terminator replaces Host, list only its exact backend host and port in `MQ_PREVIEW_BACKEND_HOSTS`. Forwarded headers grant no trust. Only the initial state command can create a profile with a valid key. Subsequent requests use the existing expiring, hashed opaque session. Top-level cookies are Secure, HttpOnly and SameSite=Strict. An embedded session uses a Secure, HttpOnly, SameSite=None partitioned cookie so Chrome isolates it under its embedding site. Top-level and embedded sessions can therefore show different progress.

A preview build serves hashed Next.js assets under the same-origin `/marketquest-assets/` path. For configured hosts, framing is limited to the same origin, ChatGPT and Codex. Regular production builds retain their existing frame policy and hosted authentication. Key rotation prevents new sessions with the old key. Existing sessions retain their normal expiry.
