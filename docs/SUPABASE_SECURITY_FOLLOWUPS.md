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

The live ACL inspection confirms `EXECUTE` is granted to `PUBLIC`, `anon`, `authenticated`, `service_role` and the owner `postgres`. Supabase's linter explicitly reports both functions as callable through the exposed `/rest/v1/rpc/<function>` surface. Their trigger/event-trigger attachments do not by themselves prove that direct RPC access is unavailable; treat the linter finding as a real exposure until separately tested.

**Recommended follow-up:** in a staging project, test auth-user creation and the `ensure_rls` DDL event trigger, then test that untrusted roles cannot invoke either function through PostgREST. Review a narrow `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated` change while preserving the owning role and any necessary service role. PostgreSQL requires EXECUTE when a trigger is created; verify that existing trigger/event-trigger behavior continues after revoking the exposed role grants. Do not change production grants until staging tests and explicit approval are complete.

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

Supabase reports exactly two applied rows in `supabase_migrations.schema_migrations`:

- `20261202235757` — `nexus_server_paper_trading_foundation`
- `20261202235909` — `nexus_paper_rpc_invoker_security`

Their exact recorded SQL strings have now been recovered to `supabase/migrations/`. File SHA-256 values are pinned in `supabase/migrations/manifest.json` and checked by a read-only CI verifier. Both remote rows had one statement and no rollback array entries.

The first recovered migration is not byte-identical to the similarly named `supabase/changes/20261202_server_paper_trading.sql`; the live migration ledger copy is authoritative for the applied version. The second recovered migration matches its similarly named change file. Keep both working change files untouched.

This recovers the two rows that are actually recorded by the remote migration ledger. It does not reconstruct a complete database schema dump or prove all historical manual DDL is represented. No SQL was executed during recovery. Do not run the recovered files against production as new migrations, and do not use `migration repair`, reset or `db push` to force history alignment without a reviewed release plan and explicit approval.

## 5. Current safety boundaries

- No function EXECUTE grants were changed.
- No Auth setting was changed.
- No RLS policy was modified.
- No production database migration was applied as part of this audit.
- The research worker remains public-read-only research using free model inference; it does not access wallets, sign transactions, or place real orders.
