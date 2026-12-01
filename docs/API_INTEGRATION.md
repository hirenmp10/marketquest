# Provider contracts

The browser sends JSON commands to POST /api/game, with an HTTP-only cookie in local mode or a Supabase access token in hosted mode. Clients send choices, order intent and idempotency keys. The server supplies outcomes, executable prices, balances and XP. Invalid schemas return 400, authorization failures 401/403, stale intents 409 and throttling 429.

Supabase integrations use its official JS client for email/password, recovery, Google OAuth, token verification and authorized account deletion. PostgreSQL access uses a dedicated server-side encrypted connection. Exact origins and Auth callback URLs must be configured per deployment.

OpenAI and Gemini adapters use their official Node packages, server-managed keys and per-request structured output. The selected model must support the requested schema and output limit. No paid call is needed by the local application. The mentor uses an approved vocabulary of reference IDs for live retrieval. Market data defaults to the synthetic provider. The replay adapter validates OHLCV and requires a recorded permission reference. A licensed quote contract defines provider, timestamp and delay for a future licensed feed.

The scheduler accepts GET /api/reminders with a secret Bearer header. Email delivery is opt-in with a server-only Resend adapter, a verified sender and an idempotency key. The optional email route has not been exercised with a real recipient. Atomic server-side notices work without email.

Official references checked include the Supabase password guide, selected SDK source declarations and both AI SDK repositories. Reconfirm provider model availability, regional terms and pricing when configuring a live account.

- [Supabase password documentation source](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/auth/passwords.mdx)
- [OpenAI Node SDK](https://github.com/openai/openai-node)
- [Google Gen AI SDK](https://github.com/googleapis/js-genai)
- [Resend email API](https://resend.com/docs/api-reference/emails/send-email)

## Optional news metadata

Leave NEWS_ENABLED false unless your operator has verified permission to show the supplied headlines and metadata. Configure a fixed HTTPS NEWS_METADATA_URL, a NEWS_PERMISSION_RECORD documenting the granted use, comma-separated publisher domains in NEWS_SOURCE_HOSTS, and any server-only NEWS_API_KEY. The metadata API returns a headlines array, each containing headline, source, HTTPS url, ISO published timestamp and a topic of prices, policy, business or currency. The adapter validates the response, limits its size, filters publisher domains and future timestamps, and caches results for 30 minutes. The exchange links to publishers and displays separate educational context. No full article content is imported. Live licensed news needs an operator-supplied feed.
