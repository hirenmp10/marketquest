# Working on MarketQuest
Use Node 24 and npm. Keep all progression and financial mutations on the server. Quantities must be positive integers and monetary amounts integer paise. Keep synthetic prices labelled. Never activate paid APIs or external quotes by default. Run lint, typecheck, tests and a production build before handing off a change. Record verified workflows and pending gates in docs/BUILD_STATUS.md.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
