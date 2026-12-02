# NEXUS Repository Audit and Recovery Plan

Audit date: 2026-12-02
Repository: risus8154-blip/project-nexus-ai
Default branch inspected: main

## Executive summary

The repository is connected and readable. The current default branch contains the website entry point, but it is not yet a complete, reproducible source of truth for the deployed NEXUS system. Do not enable autonomous production edits or deployment until the source inventory and deployment mapping are verified.

## Verified observations

- index.html exists (about 99 KB) and contains the NEXUS website.
- index.html contains an inline reference to the nexus_auth_session storage key.
- supabase-client.js exists (about 1.3 MB), but begins with a saved ChatGPT webpage (DOCTYPE HTML and ChatGPT page metadata), not JavaScript source. Treat this file as contaminated/misnamed. Do not load it as JavaScript, overwrite it with guessed code, or delete it until references and the known-good deployed source are recovered.
- The inspected main tree does not contain supabase/functions/, supabase/migrations/, or package.json.
- A separate seas-foundation branch contains planning/audit documents, but it is not the default branch.
- The owner confirmed that the website is hosted on Cloudflare Pages and that website edits are made through the GitHub repository's `index.html`.
- The self-improvement foundation PR adds CI, a change-report workflow, policy and templates. Its CI checks are baseline checks only, not full browser, integration, database migration, or deployment tests. Run #17 passed the baseline checks and report gate; Resend accepted the email report.
- The Cloudflare monitoring dashboard draft PR now includes a mocked-DOM runtime test harness. GitHub Actions run #4 passed static frontend validation and all five runtime cases. This is not a live browser test.
- A green baseline CI run is not proof that the complete website or Supabase backend is healthy.

## Recovery priorities

### P0 — Preserve production and recover source of truth
1. Keep main unchanged while inventory is incomplete.
2. Export the current deployed website source and compare it with main/index.html.
3. Export deployed Supabase Edge Function source, especially nexus-ai-engine, nexus-airdrop-discovery, and nexus-email-reporter.
4. Export actual applied SQL schema/migrations and identify which migrations are already applied.
5. Verify the Cloudflare Pages project's connected repository, production branch, build command, output directory, and latest deployment status. Hosting provider is confirmed as Cloudflare Pages; the exact Pages project configuration still needs verification.
6. Replace contaminated supabase-client.js only after locating the correct source and confirming whether any page references it.

### P1 — Make builds reproducible
1. Add a package manifest only after identifying actual runtime/build requirements.
2. Add deterministic lint, syntax, unit, and browser smoke tests appropriate to the real code.
3. Add a Supabase migration directory with ordered, reviewed migrations; never generate destructive production SQL from an untrusted model response.
4. Add secret scanning and dependency checks. Never commit API keys, service-role keys, JWTs, wallet private keys, or .env files.

### P2 — Controlled self-improvement
1. AI may research, draft code, create isolated branches, and open pull requests.
2. Each PR must include before/after, reason, expected effect, risk, test evidence, deployment status, and rollback steps.
3. Run tests in isolated CI/staging before merge.
4. Require explicit owner approval for production database/auth/security/wallet/payment/secrets changes and production deployment until safeguards are proven.
5. Deploy only validated changes with versioned artifacts, health checks, monitoring, and tested rollback.
6. Email the owner at meaningful stages: proposal, CI result, approval required, deployment result, and rollback.

## Email workflow configuration and verification

The owner has confirmed that the GitHub Actions repository settings are now configured:
- Actions secret: `RESEND_API_KEY` (value is intentionally not recorded here)
- Actions variable: `NEXUS_REPORT_TO = risus8154@gmail.com`
- Actions variable: `NEXUS_REPORT_FROM = onboarding@resend.dev`

GitHub Actions run #17 passed the baseline checks and PR-report gate. The email job completed and Resend accepted the report (message ID `01a236f2-c244-728b-928d-cf0b6d1d0454`). This confirms provider acceptance, not final inbox delivery. Never place secret values in commits or pull-request text.

## Current readiness decision

NOT READY for autonomous production self-modification or deployment.

Safe capabilities can be enabled incrementally: repository research, code proposals, isolated branches, PR creation, baseline CI, and email notifications. Production SQL, auth, wallet, secrets, and deployment remain approval-gated until end-to-end safeguards are implemented and tested.

## Next required evidence

- Current deployed `nexus-ai-engine` source and all related Edge Functions.
- Current SQL schema/migrations or a Supabase schema export.
- Cloudflare Pages project configuration: connected repository, production branch, build command, output directory, and latest deployment status.
- Confirmation whether the deployed website matches `main/index.html`.

## Current automated test evidence (2026-12-02)

- NEXUS Self-Improvement CI run #17: baseline repository checks PASSED; complete PR change-report gate PASSED; Resend API accepted the change report.
- NEXUS Frontend Validation run #4 for the Cloudflare dashboard PR: static HTML/JavaScript validation PASSED; runtime tests PASSED for authenticated success, HTTP/auth error, malformed JSON, network rejection, and missing authentication helper.
- These are CI/static and mocked-DOM tests. A real signed-in browser test, live Cloudflare connector test from the page, full Supabase integration test, and Pages deployment verification remain outstanding.

Never paste secret values into chat or GitHub files. Use the provider's secret manager.


## Live Supabase backend audit (2026-12-02)

Read-only inspection was performed against the connected Supabase project. No SQL, settings, secrets, functions, or production data were modified.

### Project and runtime inventory

- Supabase project is ACTIVE_HEALTHY (Postgres 17.12, region ap-southeast-1).
- Deployed Edge Functions are present, including `nexus-ai-engine` (version 31), `nexus-worker-runner` (version 6), `nexus-model-discovery` (version 7), `nexus-email-reporter` (version 5), and `nexus-cloudflare-readonly` (version 3). The full inventory also includes exchange ingestion functions.
- The database has a substantial live market-data footprint: approximately 793k market candles, 141k order-book snapshots, and 226k market trade events at the time of inspection.
- Core NEXUS tables exist, including agents, departments, worker registry, worker permissions, task queue, worker logs, model catalog, and memory/approval-related tables.
- The Supabase migration-history API returned an empty list. This does not mean the schema is empty; it means the applied schema history has not been captured in the migration ledger available to this audit. Recover a schema dump and reconcile it before creating or applying migrations.

### Worker execution reality

Read-only SQL counts at inspection time:
- Workers: 25 total, 3 active and 22 inactive.
- Agent-worker mappings: 3.
- Agents: 6; departments: 6.
- Tasks: 10 completed, 0 pending, 0 in progress, 0 failed.
- Worker logs: 9.
- Discovered AI model catalog rows: 0.

The deployed `nexus-worker-runner` has a real queue-claim path: it calls service-role-only RPCs, caps a batch at 3, uses worker leases/heartbeats, validates worker-to-agent/department mappings and four explicit permissions, and retries transient failures. The claim/recovery RPCs check `auth.role() = service_role`; database grants confirmed that anon/authenticated cannot execute those two RPCs.

However, the current `cron.job` inventory contains 16 active schedules for exchange ingestion, retention, and airdrop discovery, but no schedule for `nexus-worker-runner` or `nexus-model-discovery`. Therefore automatic recurring worker execution is not evidenced by the database scheduler. The queue is currently empty, so no task was submitted or executed during this read-only audit. Do not describe the multi-agent worker system as continuously running until a scheduler/trigger is configured and an end-to-end task is observed.

### Important implementation findings

1. `nexus-ai-engine` is user-authenticated and verifies the signed-in user. Its legacy `run_task` path claims and completes a task directly through the user-scoped client, without the worker runner's lease, permission, heartbeat, retry, or worker-mapping workflow. Keep this path distinct from the controlled worker queue until both are unified and regression-tested.
2. `nexus-model-discovery` accepts user or secret auth and uses the service-role key to upsert the shared `nexus_ai_models` catalog. The inspected handler does not enforce an owner/admin role before performing that global write. Add authorization/rate-limit tests and restrict this endpoint before exposing it broadly.
3. The model discovery table currently has zero rows. Its deployed code discovers Hugging Face/GitHub entries, but discovery, license validation, model safety review, and actual provider availability are not yet proven by live test.
4. `nexus-worker-runner` depends on `NEXUS_OPENROUTER_API_KEY` and/or `NEXUS_GEMINI_API_KEY`. Secret presence and live provider fallback were not tested; never expose or copy secret values into source control.
5. The email reporter sends to the fixed owner address, but its handler is user-authenticated rather than visibly restricted to an owner/admin identity. Add an authorization and abuse/rate-limit review before treating it as a protected administrative endpoint.

### Security and database advisor findings

- Supabase security checks reported leaked-password protection disabled.
- The linter reports public/anon and authenticated EXECUTE grants on `public.handle_new_user()` and `public.rls_auto_enable()`, both SECURITY DEFINER. The former is a trigger function and the latter is an event-trigger function; verify their trigger attachments and invocation model before changing grants. Do not blindly revoke permissions or alter either function.
- The queue claim/recovery SECURITY DEFINER RPCs have a blank search_path, explicitly check service_role, and are not executable by anon/authenticated according to the live privilege check.
- RLS is enabled on the inspected public tables. Some tables intentionally or otherwise have no policies (including `nexus_ai_models`, `data_source_status`, and `market_trade_cursors`), which means normal API roles have no policy-based access; confirm intended access paths.
- Performance advisors report 58 foreign keys without covering indexes and 43 unused indexes. These are candidates for workload review, not automatic index changes.

All of these observations are findings, not production changes. Authentication settings, SQL grants/policies, indexes, and function authorization remain approval-gated.

### Preview deployment evidence

Cloudflare's GitHub bot reported preview build status `Failed / Not deployed` for earlier commits associated with PR #1 and PR #2. Those comments refer to earlier commit SHAs, not necessarily the current PR heads. Current-head preview status and failure logs have not been verified. PR #3 has no corresponding preview status in the comments inspected. Do not infer a successful preview or production deployment from GitHub CI alone.

### Next engineering sequence

1. Capture and version the live schema/functions without changing production.
2. Determine why the earlier Cloudflare preview builds failed; verify the latest head for each PR.
3. Restrict model discovery and email reporting to an owner/admin authorization model, with rate limits and audit logs.
4. Decide on one task execution path; preserve worker leases, permission checks, retries, and audit logging.
5. Add a controlled scheduler for the worker runner only after a safe non-production or no-op validation path is available.
6. Test model-provider fallback using a harmless non-sensitive prompt only after confirming the required secrets are configured; do not print secrets.
7. Add regression tests and a rollback plan before any production security or scheduling change.


### Runtime log sample (last 24 hours at audit time)

Supabase unified function-edge logs show that the exchange-ingestion schedules are actively calling the deployed functions:
- Most exchange ingestion endpoints recorded roughly 1,430–1,438 HTTP 200 requests in the 24-hour sample.
- Airdrop discovery recorded 97 HTTP 200 requests.
- The worker runner recorded 2 HTTP 200 requests (average execution about 17.9 seconds). This proves the endpoint was invoked successfully, not that it processed a task; the task queue was empty at the database snapshot.
- The AI engine recorded 5 HTTP 200 and 6 HTTP 204 responses; provider success/fallback is not proven by these HTTP statuses alone.
- Cloudflare read-only connector recorded 5 HTTP 200, 2 HTTP 404, and 1 HTTP 500 responses in the sample. These failures need request-level correlation before remediation.
- Email reporter recorded HTTP 200, 401, and 204 responses.
- Sporadic HTTP 500s were also recorded for Coinbase, HTX, KuCoin, Upbit, and MEXC ingestion, while the bulk of their calls succeeded. Investigate these individual failures from detailed logs before changing ingestion behavior.
- Average request times varied by exchange; Coinbase averaged about 21 seconds in the sample, so timeouts and cron overlap deserve monitoring.

### Recovered source and static type-check evidence

A separate draft source-recovery PR now contains all 20 live Edge Function entrypoints, a version/hash manifest, a README, a credential-pattern scan, and a Deno type-check workflow: https://github.com/risus8154-blip/project-nexus-ai/pull/4

The first Deno type-check run found four source-level type errors across Coinbase, Kraken, Binance market ingestion, and OKX. These were corrected only on the isolated recovery branch. Latest GitHub Actions push run #7 and pull-request run #8 both passed the source inventory/credential-pattern check and Deno type-check across all 20 functions. This is static/type-check evidence, not a live deployment test. No production functions were changed.


The source-recovery PR also now contains `supabase/database.types.ts`, generated from the live public schema (type definitions only; no row data and not a replacement for a SQL schema dump). Its CI checks all 20 recovered Edge Function entrypoints and the generated database types with Deno. Latest completed push and pull-request validation runs both passed. The PR includes an owner email-report job using the existing GitHub Actions Resend secret/variables.


### Detailed security catalog audit (2026-12-02)

A fresh read-only catalog check confirmed:
- 63 public tables; all 63 have RLS enabled.
- 74 RLS policies across 60 tables.
- Three RLS-enabled tables have no policies: `data_source_status`, `market_trade_cursors`, and `nexus_ai_models`. No broad policy was added; service-role backend access is separate from client RLS access.
- Five public views are configured with `security_invoker=true`.
- Four public SECURITY DEFINER functions exist. The worker task-claim and expired-lease recovery RPCs are restricted to `service_role` and use an empty search path. Two trigger-only functions (`handle_new_user()` and `rls_auto_enable()`) are also executable by PUBLIC, `anon`, and `authenticated`; they are attached to the auth-user-created trigger and the `ensure_rls` event trigger respectively. Candidate revokes are documented, not executed.
- Supabase reports 36 RLS auth-initplan performance findings and leaked-password protection disabled.
- Sixteen active cron jobs exist; none schedules the NEXUS worker runner or model discovery.
- The separate remediation plan is documented in [PR #5](https://github.com/risus8154-blip/project-nexus-ai/pull/5).

The current database catalog is therefore safer than a blanket “RLS off” diagnosis: RLS is enabled everywhere in public, and the important remaining work is narrow function EXECUTE permissions, policy intent/performance, Auth password protection, and worker scheduling. Production changes remain approval-gated.
