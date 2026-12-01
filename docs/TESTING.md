# Verification

Run npm ci, npm run lint, npm run typecheck, npm test, npm run build and npm run test:e2e on Node 24. For browser checks install Playwright Chromium or point CHROMIUM_PATH at a compatible local Chromium. The browser suite starts a local production server on port 3191 with an isolated temporary database. It does not connect to your real Supabase account.

Vitest exercises finance formulas, seed reproducibility, OHLC bounds, curriculum generation, content validation, gain/loss accounting, reservations, concurrent orders, idempotency, expiry, mastery and isolated private groups. PGlite runs PostgreSQL migrations and verifies RLS with an authenticated role and a test-only auth.uid() implementation. PostgreSQL policy checks complement SQLite transaction tests. Hosted Supabase Auth and production networking still require staging verification.

Playwright covers real browser interactions and rejected operations. Screenshots are written under the ignored test-results directory for 390, 768 and 1440 px widths. CI runs the checks for pushes and pull requests and retains failure artifacts. A manual release should check phone navigation, keyboard focus, reduced motion, offline reconnect, admin review and delivery of recovery email. Consult BUILD_STATUS for the latest observed results.
