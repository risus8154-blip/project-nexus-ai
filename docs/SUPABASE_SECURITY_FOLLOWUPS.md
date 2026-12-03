# Supabase Security and Performance Follow-ups

Read-only audit refreshed: 2026-12-03 05:14 UTC  
Project: `wqhtyceefghgubfagcym`

This document records the live Supabase linter findings and database metadata observed on 2026-12-03. It is an audit note, not an applied security change or migration.

## 1. SECURITY DEFINER function grants

Supabase's security linter reports two public-schema functions as executable by `anon` and `authenticated` roles:

| Function | Returns | Security | Observed attachment |
|---|---|---|---|
| `public.handle_new_user()` | `trigger` | `SECURITY DEFINER`, `search_path=public` | `auth.users` AFTER INSERT trigger `on_auth_user_created` |
| `public.rls_auto_enable()` | `event_trigger` | `SECURITY DEFINER`, `search_path=pg_catalog` | DDL event trigger `ensure_rls`, event `ddl_command_end`, tags CREATE TABLE / CREATE TABLE AS / SELECT INTO |

Both functions have no arguments. The first inserts a profile row from the newly-created Auth user. The second enables RLS on newly created public tables.

The linter sees inherited EXECUTE privileges for `PUBLIC`, `anon` and `authenticated`. Since these routines are trigger/event-trigger routines rather than normal RPC functions, the intended mitigation should preserve trigger invocation while removing unnecessary direct EXECUTE grants. Do not assume that a direct RPC invocation will succeed merely because the linter sees the grant.

**Recommended follow-up:** create a reviewed SQL change that revokes unnecessary direct EXECUTE privileges from `PUBLIC`, `anon` and `authenticated`, while preserving any required owner/service-role privileges. First test Auth user creation and the DDL event trigger in a staging project. Do not apply to production until the tests and explicit authorization are complete.

## 2. Supabase Auth leaked-password protection

The security linter reports Supabase Auth leaked-password protection as disabled. Supabase can block passwords found in known breach data.

**Recommended follow-up:** enable the Auth leaked-password protection setting after confirming the application's password UX and recovery flows. This is an Auth setting and must be tested before changing production.

## 3. RLS policy performance

The performance linter reports 36 `auth_rls_initplan` warnings. These policies may reevaluate `auth.uid()` / `current_setting()` per row.

The general Postgres optimization pattern is to wrap stable calls with a scalar subquery, for example:

```sql
(auth.uid())       -- current pattern in some policies
(select auth.uid()) -- planner-friendly init-plan pattern
```

This is a query-planning optimization, not a reason to weaken row ownership checks. Each policy needs a before/after behavioral test and query-plan review. Do not perform a bulk rewrite without preserving its exact predicates.

## 4. Migration history reconciliation

Supabase reports two existing applied migration-history records:

- `20261202235757` — `nexus_server_paper_trading_foundation`
- `20261202235909` — `nexus_paper_rpc_invoker_security`

The repository contains related SQL under `supabase/changes/`, but there is no formal `supabase/migrations/` directory in the current main branch. Recover the exact applied SQL, ordering and checksums before creating a versioned baseline. Do not rerun historical SQL or apply a reconstructed baseline automatically.

## 5. Current safety boundaries

- No function EXECUTE grants were changed.
- No Auth setting was changed.
- No RLS policy was modified.
- No production database migration was applied as part of this audit.
- The research worker remains public-read-only research using free model inference; it does not access wallets, sign transactions, or place real orders.
