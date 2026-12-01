# Architecture decisions
Use a Next.js App Router modular monolith with strict TypeScript, React, CSS design tokens, Lucide and schema-validated server commands. Native CSS provides responsive styling without a build-time utility framework. SQLite in Node 24 supplies a transaction-capable local database without an external service. Hosted mode targets Supabase Auth and PostgreSQL. Use Node runtime for server routes. The UI never submits a cash balance, reward or execution price. Use integer paise, explicit order reservations and deterministic historical quotes. Local synthetic content and market data allow the default experience to run with zero provider calls.

## Request lifecycle

A learner's JSON command reaches an App Router handler on the Node runtime. Identity verification selects a verified Supabase subject in hosted mode or a hashed guest session in local mode. Domain functions own the transaction and enforce its rules. The handler returns the learner’s updated workspace state. Optional provider calls run outside ledger transactions. PostgreSQL is the hosted source of truth. SQLite uses the same domain code for the zero-service demo.

Learning, practice, exchange, challenges, moderation, notifications and provider adapters live in lib. Components use server commands for mutations and deterministic calculations for immediate input feedback. Secondary screens are loaded on demand. Durable jobs and review queues live in the database. The application caches only approved public study assets for offline use.

## Technology choices

CSS tokens and native dialogs implement the design system and modal keyboard behaviour. A small purpose-built candlestick renderer supports the synthetic exchange's fixed educational toolset. Recharts displays portfolio equity. Native transitions and reduced-motion styles cover interaction motion. These choices keep the initial mobile bundle and operational dependencies small.
