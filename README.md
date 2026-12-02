# MarketQuest

For permanent hosting, progress transfer, the scheduled learning session, AI activation and phone installation, use the [Phase 2 deployment guide](docs/PHASE_2.md).

Learn. Practice. Grow.

MarketQuest is a financial literacy adventure for Indian learners. Study in twelve curriculum worlds, plan a hypothetical allowance and practise trading with a ₹1,00,000 virtual wallet. All exchange companies, quotes and events are fictional.

## Run the local demo

Install Node.js 24 and Git. Open a terminal in this repository and run:

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`. The dashboard starts a private guest session. Select **Profile & settings** to choose a nickname, take the starting assessment and set learning preferences. Select **Start learning** to complete a scenario. In **Market simulator**, review and confirm a virtual order and inspect the result in **Portfolio**. **Finance lab** offers fourteen calculators. The local setup needs no API keys or subscriptions.

Progress lives in `.data/marketquest.sqlite`. The HTTP-only cookie identifies a guest for up to 30 days. Clearing the cookie loses access to that guest. A separate browser profile gets a separate learner. Back up the local database using SQLite's backup mechanism if it matters to you. Development and test services use separate databases.

## Test

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

On a machine with system Chromium, set `CHROMIUM_PATH` to its executable to use it for Playwright. To try the optimized build locally with the local-mode environment file, run `npm run start -- -H 127.0.0.1` after building. Use another port if a development server is still running.

## Connect hosted accounts and deploy

1. Configure a Supabase project you control. Apply the numbered SQL migrations in `supabase/migrations` in order, then apply `supabase/seed.sql`. Email/password sign-in, recovery, and account deletion use Supabase Auth. Enable email confirmation and configure an appropriate mail sender.
2. In the hosting environment select Node 24 and the Next.js preset. Set `APP_MODE=hosted`, `APP_ORIGIN` to your exact HTTPS origin, the two public Supabase variables, a server-only TLS `DATABASE_URL` and the server-only Supabase service role key. Set public variables **before building**. Keep paid AI and email dispatch disabled unless authorized.
3. Set the site URL and permitted callback URLs in Supabase Auth for your origin and `/profile`. For Google sign-in, configure the Google OAuth client in Supabase first, then set `NEXT_PUBLIC_GOOGLE_ENABLED=true` and rebuild. Set specific admin UUIDs in `ADMIN_USER_IDS`.
4. Run the checks above. Deploy only after verifying accounts, private data isolation, recovery, deletion and operational/legal requirements in your own staging environment. See [deployment instructions](docs/DEPLOYMENT.md) and [release status](docs/BUILD_STATUS.md).

## Configure optional AI

The default studio assembles lessons from approved references and verified exercises. The offline mentor uses topic matching. For paid generation, configure one provider key on the server, select `AI_PROVIDER=openai` or `gemini`, choose a compatible structured-output model in `AI_MODEL`, set a positive token budget and per-user limit, and explicitly authorize via `AI_PAID_CALLS_ENABLED=true`. An administrator reviews new generated lessons. The learner can continue using approved material during a provider failure. A ChatGPT subscription does not supply API credit. See [AI content system](docs/AI_CONTENT_SYSTEM.md).

## Invite friends

Each adult learner opts into league sharing in Profile. Open **Friends league**, create a private league and share its code privately. A second learner enters the code under **Join with an invitation** before its seven-day expiry. The group can take a weekly quiz, compare simulated budgets and view learning XP. Actual cash, notes and email addresses stay private.

## Troubleshooting

| Symptom                                      | What to check                                                                                                                 |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Node cannot import node:sqlite               | Use Node 24. Check `node --version` in the terminal that starts Next.                                                         |
| Hosted authentication requires configuration | Use `APP_MODE=local` only on a local machine, or configure the hosted Supabase public variables and rebuild.                  |
| Hosted sign-in succeeds but requests fail    | Verify the PostgreSQL URL, trusted TLS certificate chain, migrations and exact app origin.                                    |
| Browser goes back to sign-in                 | Verify email confirmation and the Auth redirect allowlist.                                                                    |
| Quote expired                                | Refresh the exchange quote and review a new order ticket.                                                                     |
| AI stays in studio mode                      | Check authorization, model support, budget, per-user limits, provider kill switch and approved content queue.                 |
| Dev page stays at opening your adventure     | Open localhost directly and allow local WebSocket traffic. The optimized build works independently of development hot reload. |

Read [architecture](docs/ARCHITECTURE.md), [database](docs/DATABASE.md), [test coverage](docs/TESTING.md) and [privacy and legal review](docs/COMPLIANCE.md) for implementation details.

For local multiplayer testing, start the demo and run `npm run seed:demo`. This creates two explicitly labelled practice accounts and reusable Playwright storage states inside the ignored `.data/demo-sessions` directory. Each account has its own initial wallet. Reruns reuse those sessions. Treat the storage state files as private. Run `npm run seed:sql` to regenerate the public curriculum and fictional company seed.
