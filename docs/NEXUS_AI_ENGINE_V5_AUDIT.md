# NEXUS AI Engine V5 — Baseline Audit

Status: documentation-only baseline. This file does not replace or deploy the Supabase Edge Function.

## Source supplied

The owner supplied the current V5 Edge Function source in the project conversation. It is intended for:

- Supabase Edge Function: `nexus-ai-engine`
- Runtime entry point: `supabase/functions/nexus-ai-engine/index.ts`
- Auth mode: signed-in user via `withSupabase({ auth: ["user"] }, ...)`

The exact source file should be committed separately after a clean, syntax-verified transfer. Do not deploy this documentation as an Edge Function.

## V5 capabilities described by the supplied source

- Tool-enabled AI chat using a fixed allowlist.
- Web search fallback: DuckDuckGo HTML, then Google News RSS headlines.
- Publisher RSS ingestion for Cointelegraph, CoinDesk and The Block.
- Read-only market snapshot, published airdrop leads, the signed-in user's watchlist and the signed-in user's saved research.
- User-scoped watchlist writes and research writes associated with the authenticated user's verified ID.
- Existing `run_task` workflow retained.
- Explicitly excludes arbitrary SQL, arbitrary table access, exchange order placement, wallet signing and real trading.

## AI provider routing

The supplied V5 source tries these OpenRouter model IDs in order:

1. `openrouter/free`
2. `nvidia/nemotron-3.5-lightning:free`
3. `inclusionai/ling-3.2-flash:free`

The source also contains a Gemini Interactions API path for saved-task generation. In the supplied implementation, tool-enabled chat still requires OpenRouter; Gemini is not a fallback for tool execution.

Free endpoints can still return HTTP 429. A fallback list improves resilience but cannot guarantee continuous free capacity. If all configured endpoints fail, the function should return a retryable service-unavailable response and must not apply partial or speculative changes.

## Security and deployment guardrails for SEAS

1. Never put Supabase service-role secrets or provider API keys in browser code, repository files, logs, prompts or model-visible tool arguments.
2. Keep the production `main` branch unchanged during development.
3. Let autonomous code generation write only to a dedicated development branch.
4. Run formatting, type checks, tests, dependency/security checks and a deployment preview before creating a pull request.
5. Require owner approval before merging or deploying code that changes authentication, RLS, secrets, database schema, wallet access, trading or production configuration.
6. Keep a known-good commit and a tested rollback path.
7. Do not execute generated code with unrestricted shell, SQL, network or secret access.

## Next implementation milestone

Add the exact, syntax-verified V5 source as `supabase/functions/nexus-ai-engine/index.ts`, then add a CI workflow that performs non-deploying checks on pull requests. Only after that should SEAS receive narrowly scoped GitHub branch and pull-request permissions.
