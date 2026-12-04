# NEXUS Upstream Repository Integration Plan

Updated: 2026-12-04

## What was integrated into the website

The NEXUS sidebar now includes an Integrations Hub containing the 40 upstream projects requested by the owner. It provides searchable repository cards, the upstream GitHub URL, purpose, current NEXUS connection status, deployment requirement and a suggested next step. It is a repository/integration catalogue, not a claim that all upstream software has been cloned, installed or deployed.

## Verified current NEXUS runtime

- Static website assets are served through Cloudflare Workers.
- Supabase provides authentication, Edge Functions and managed PostgreSQL.
- Supabase Cron and PostgreSQL-backed task tables are the current scheduling/queue baseline.
- Playwright is used for browser validation in GitHub Actions only. This does not mean that a remote production browser or unattended game bot is running.
- The repository also contains a provider-adapter source module, but this catalogue does not claim LiteLLM or Portkey is deployed.

## Current catalogue status

- 2 connected: Supabase and PostgreSQL.
- 1 CI-only: Playwright.
- 37 not connected: the rest are candidates, separate-server requirements, local/GPU-host tools or deferred options.

The catalogue derives connection states from the repository/runtime inspected on 2026-12-04. It must be updated when an integration is genuinely deployed and tested.

## Recommended layering

1. Keep Cloudflare Assets + Supabase as the free/serverless baseline.
2. Do not migrate the frontend to Next.js or add FastAPI until a workload requires them.
3. Evaluate one agent framework first (LangGraph or Pydantic AI); CrewAI, Agno and ElizaOS are alternatives/specialised runtimes.
4. Keep Supabase Cron + PostgreSQL queue at current scale. Choose Temporal or Hatchet only when an independently hosted worker service is justified.
5. Evaluate LiteLLM as the model gateway candidate; Portkey is an alternative. Ollama is local-only; vLLM needs a GPU host.
6. Keep Playwright for CI. Do not add Puppeteer, Selenium, Browser Use and Browserless as parallel browser stacks without a specific requirement.
7. Keep PostgreSQL queue. NATS and RabbitMQ are alternatives; Redis and Valkey are optional caching/queue systems, not automatic database replacements.
8. Add Qdrant only if a measurable vector-search workload requires a separate vector service.
9. Keep Web3 tools read-only by default. Any wallet-signing, value-moving or game-play actions require separate, explicit authorisation and publisher permission.
10. Add Prometheus, Grafana, OpenTelemetry, Sentry, Docker or OpenBao only when a supported host, maintenance plan and cost/security review exist.

## Not done / not claimed

No 40-repository clone, dependency installation, container deployment, third-party account creation, external API secret configuration or new paid service has been performed. The current dashboard links to upstream projects and accurately distinguishes live integrations from future infrastructure work.

## Validation

The catalogue has automated checks for 40 unique IDs/numbers, all 10 categories, HTTPS GitHub URLs, status labels, search filtering and the current runtime description. The page is exercised by the existing NEXUS frontend validation and hosted browser smoke-test workflows.
