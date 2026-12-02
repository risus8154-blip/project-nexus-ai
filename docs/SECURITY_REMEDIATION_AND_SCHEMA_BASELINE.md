# NEXUS Live Database Security Remediation Plan

Audit date: 2026-12-02
Project ref: `wqhtyceefghgubfagcym`
Postgres: 17.12
Audit mode: read-only catalog queries and Supabase security/performance issue reports

## Executive summary

This document is a remediation plan only. It does not apply SQL, change Auth settings, change cron jobs, or deploy Edge Functions.

| Check | Live result |
|---|---:|
| Public tables | 63 |
| Public tables with RLS enabled | 63 |
| RLS policies | 74 |
| Tables with at least one policy | 60 |
| RLS-enabled tables with no policy | 3 |
| Public views | 5 |
| Views configured with `security_invoker=true` | 5 |
| SECURITY DEFINER functions in public | 4 |
| SECURITY DEFINER functions executable by anon | 2 |
| SECURITY DEFINER functions executable by authenticated | 2 |
| Active pg_cron jobs | 16 |
| Worker-runner scheduled jobs | 0 |
| Model-discovery scheduled jobs | 0 |
| Recorded Supabase migrations | 0 |

All table rows are protected by RLS being enabled, but RLS alone does not make a table safe: the actual policies and SQL grants must also be reviewed. No policy was added or modified in this audit.

## 1. SECURITY DEFINER functions exposed to API roles

Supabase's security advisors reported two public-schema functions that are executable by both `anon` and `authenticated`. Both are owned by `postgres`.

### `public.handle_new_user()`

- Returns `trigger`; attached to `auth.users AFTER INSERT` as trigger `on_auth_user_created`.
- Inserts a row into `public.profiles` using the new auth user's ID, email, and display name.
- `SECURITY DEFINER`, owner `postgres`.
- Current function setting: `search_path=public`.
- Current ACL includes EXECUTE for `PUBLIC`, `anon`, `authenticated`, `service_role`, and `postgres`.

### `public.rls_auto_enable()`

- Returns `event_trigger`; attached to database event trigger `ensure_rls`.
- Enables RLS on newly created tables in the public schema.
- `SECURITY DEFINER`, owner `postgres`.
- Current function setting: `search_path=pg_catalog`.
- Current ACL includes EXECUTE for `PUBLIC`, `anon`, `authenticated`, `service_role`, and `postgres`.

### Recommended change for review

The advisor documentation recommends revoking function EXECUTE from `PUBLIC`, `anon`, and `authenticated` when the function is not intended as a public RPC. These two functions are trigger/event-trigger entrypoints, not user-facing RPC features. PostgreSQL checks trigger-function execution privileges when a trigger is created; however, a change must still be tested on a development database before production.

Candidate SQL (NOT EXECUTED):

```sql
REVOKE EXECUTE ON FUNCTION public.handle_new_user()
  FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.rls_auto_enable()
  FROM PUBLIC, anon, authenticated;

ALTER FUNCTION public.handle_new_user()
  SET search_path = '';
```

The search-path tightening is a separate defense-in-depth change. The function body currently schema-qualifies `public.profiles` and uses built-in functions; confirm compilation and trigger behavior on a development branch before applying it.

Do not revoke the worker RPC functions: `nexus_claim_worker_tasks(integer,text,integer)` and `nexus_recover_expired_worker_tasks()` are SECURITY DEFINER but their ACL is limited to `service_role`, and their function bodies check the service role. Their `search_path` is empty.

## 2. RLS-enabled tables with no policies

The following three public tables have RLS enabled but no policies:

- `public.data_source_status`
- `public.market_trade_cursors`
- `public.nexus_ai_models`

This currently means ordinary `anon` and `authenticated` requests have no policy path to rows in these tables; service-role backend access remains separate. Do not add broad read/write policies just to clear the advisor. First determine which pages, Edge Functions, and users need each table. If a user-facing read is required, add a narrow SELECT-only policy to the development branch and test it with anon, user A, user B, and service role.

## 3. RLS performance

Supabase reported 36 policies where `auth.uid()` / JWT helper calls are evaluated in row context. Where the expression is independent of the current row, wrap it as `(select auth.uid())` or the corresponding `(select auth.jwt())` to allow statement-level init-plan evaluation.

Do not run a blind global text replacement. For every affected policy:
1. Capture its exact `USING` and `WITH CHECK` expressions.
2. Preserve its target roles, command, ownership checks, and boolean grouping.
3. Rewrite only row-independent auth helper calls.
4. Compare the before/after policy definitions.
5. Test cross-user isolation and insert/update ownership checks.
6. Re-run Supabase security and performance advisors.

The current policy inventory contains 74 policies across 60 public tables. All 63 public tables currently have RLS enabled.

## 4. Views

All five public views have `security_invoker=true`. This is the correct safer mode for these views because base-table RLS should apply to the caller. Keep this setting when recovering view definitions into the SQL baseline.

## 5. Auth leaked-password protection

Supabase reports leaked-password protection is disabled. Enable it in Supabase Auth password security settings after checking the sign-in method and recovery flow. This is an Auth configuration change and must be tested with a disposable account before production activation. It is not a SQL migration.

## 6. Worker scheduling and model discovery

The live database has 16 active cron jobs, but none is named for the NEXUS worker runner or model discovery. Existing jobs cover exchange ingestion/trades, airdrop discovery, and retention.

The worker runner is a real task executor: it recovers expired leases, claims up to three tasks using service-role-only RPCs, and executes tasks concurrently. It checks for an OpenRouter or Gemini key before claiming work. Do not schedule it until all of these are verified:

- Confirm the intended secret/header authentication path. The deployed function is marked `verify_jwt=true` and uses `withSupabase({ auth: "secret" })`.
- Confirm the scheduled request can authenticate without putting a key in source or logs.
- Confirm a strict task allowlist, permission checks, task caps, timeout/lease/heartbeat behavior, and retry policy.
- Add a dedicated runner cron only after the request is tested with no eligible tasks and with a synthetic task on a development database.
- Add concurrency and cost limits; do not run multiple overlapping schedules.
- Add a separate model-discovery schedule only after validating its provider/network budget and write permissions.

No cron job was added or changed.

## 7. Migration baseline and Supabase CLI v3

The migration-history API currently returns zero recorded migrations. The generated `supabase/database.types.ts` file is a useful type contract, but it is not a complete SQL schema dump and cannot recreate the database.

Before introducing migrations:
1. Obtain a schema-only dump from the live database using a supported Supabase CLI/pg_dump workflow.
2. Include tables, sequences, constraints, indexes, functions, triggers, policies, grants, views, and extension dependencies where appropriate.
3. Exclude all row data, secrets, auth users, Vault contents, and provider credentials.
4. Reconcile the dump against the 63-table catalog and five view definitions.
5. Test restoration on a disposable development database.
6. Establish a baseline migration only after a successful schema-only restore and advisor review.

Supabase CLI v3 changes commands to target local by default and requires explicit remote targeting for hosted operations. Pin a known CLI version in CI and use explicit remote flags only in a separately approval-gated deployment workflow.

## 8. Verification matrix before any production change

| Test | Expected result |
|---|---|
| Auth user signup | Profile trigger still inserts exactly one own profile |
| Trigger permission | Anon/auth cannot invoke trigger-only RPCs |
| New public table creation in dev | `ensure_rls` event trigger still enables RLS |
| User A reads own records | Only User A's rows |
| User A attempts User B access | Denied / zero rows |
| Anonymous reads public market data | Only explicitly public tables/views |
| Service role worker claim | Only eligible, permitted tasks claimed |
| Anon/auth worker claim RPC | Denied |
| Worker run with empty queue | No task state changes |
| Worker run with synthetic task | Lease, heartbeat, result, and audit log consistent |
| Auth leaked-password protection | Compromised password rejected; recovery flow remains functional |
| Schema-only restore | Objects and policies match source inventory |
| Supabase advisors | No new critical findings; reviewed warnings documented |

## Safety and deployment status

- Read-only audit only; no production database changes were made.
- Candidate SQL is documentation, not an executable migration.
- No cron schedule, Auth setting, role grant, RLS policy, or function was changed.
- This PR must remain draft until a development database and complete schema baseline are available.
- Production changes require explicit owner approval and a rollback plan.


## 9. AI engine, worker runner, and model-discovery source review

The live Edge Function source was retrieved read-only and reviewed. No functions were invoked or redeployed.

### AI Engine

- Deployed function version: 31.
- Gateway `verify_jwt` is false, but the handler uses `withSupabase({ auth: ["user"] })`, explicitly requires `ctx.authMode === "user"`, and calls `ctx.supabase.auth.getUser()` before proceeding. This is an application-level user-auth check; verify it with negative tests for missing, invalid, and expired sessions before relying on it.
- OpenRouter free tool-calling route is attempted first; Gemini Interactions API is the fallback.
- Tool use is bounded to five rounds and four calls per round.
- The source says Gemini requests use `store: false`.
- The engine uses caller-scoped reads/writes; the admin client is documented as restricted to research inserts with `user_id` derived from the verified caller.
- Provider keys were not read. Actual OpenRouter/Gemini success, model availability, and fallback behavior are not proven by source inspection.

### Worker Runner

- Deployed function version: 6; `verify_jwt=true`.
- Uses `withSupabase({ auth: "secret" })` and requires a Supabase admin client.
- Checks for at least one provider key before it recovers or claims tasks.
- Calls the service-role-only expired-lease recovery and task-claim RPCs.
- Caps batch size at 3 and lease duration at 600 seconds; claimed tasks run concurrently.
- OpenRouter model retries fall back to Gemini if configured.
- No worker-runner cron job exists, so the endpoint is not currently scheduled by pg_cron.
- Do not create a schedule until the exact secret/API-key/Authorization header requirements are confirmed against the deployed gateway and a development test.

### Model Discovery

- Deployed function version: 7; gateway `verify_jwt=true`.
- Uses `withSupabase({ auth: ["user", "secret"] })`.
- Retrieves model/repository metadata from Hugging Face and GitHub, then upserts to `public.nexus_ai_models` using the existing unique constraint on `(model_name, provider)`.
- The table currently has zero rows and no client RLS policies; service-role backend writes are separate from user-facing access.
- No model-discovery cron job exists.
- The source does not establish that every discovered model is actually callable, free, safe, or suitable. License, API availability, provenance, model quality, and security status must be verified before a model is activated.

### Current capability verdict

The code contains real provider fallback and a bounded worker execution path. That is stronger than a chatbot-only stub, but it is not yet proof of reliable autonomous operation. Live provider execution, scheduled task processing, model discovery persistence, retry/recovery behavior, and multi-worker concurrency still require controlled development tests. No production task was created or executed during this review.


## 10. Development environment availability

Supabase currently reports zero development branches for this project. A development branch can incur hourly compute and other usage charges. To preserve the user's ₹0-first requirement, no branch was created and no paid test environment was started.

This means:
- GitHub static validation and Deno type-checks can run now.
- Database integration tests for trigger revokes, RLS changes, worker claim/recovery, and cron authentication cannot be truthfully marked passed yet.
- Before any such test, obtain the exact branch cost and use an already-approved zero-cost isolated environment if available. Do not silently create a billable branch.
- Production remains unchanged while this environment gap exists.
