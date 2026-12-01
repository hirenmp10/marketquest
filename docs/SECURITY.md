# Security model

Guest sessions use 256-bit random tokens with hashed server storage, expiry, HTTP-only and SameSite cookies, plus Secure on HTTPS. Hosted deployments verify Supabase access tokens on the server. Admin operations require a verified hosted user whose UUID is in the server allowlist. Local guests cannot become admins. Deployment mode fails closed on hosted platforms. Keep local demo servers private.

Parameterized queries, strict order validation and transaction locks protect balances and rewards. Browser roles lack direct write privileges. Server commands scope private operations to the authenticated actor. Private groups require adult eligibility and sharing consent. Invitations expire and can be rotated. There are no public profile directories or direct messages. All user-visible strings use React text escaping. Server errors omit secrets and database details.

Mutation routes check JSON input, request origin and identity, and apply rate limits. Paid requests have separate durable limits. Secrets stay outside the public bundle. The Content Security Policy restricts external origins and framing. Next hydration currently uses inline scripts. Evaluate a nonce-based policy before wider public deployment. The service worker only writes public assets to Cache Storage.

Review production access, database role privileges, backup recovery, request-body limits at the edge, abuse monitoring, hosting logs, the Auth confirmation/recovery configuration and credential rotation before launch. Use the dependency audit and isolate all test databases. No external penetration-test or certification claim is made.
