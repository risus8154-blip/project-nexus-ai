# Live RLS policy review inventory (read-only snapshot)

**Captured:** 2026-12-03  
**Source:** Supabase `pg_policies` catalog, `public` schema, read-only SELECT.  
**Project:** NEXUS AI production project (catalog inspection only).

## Scope and guardrails

This is a review worksheet, not an executable migration. It records each policy for which a direct `auth.uid()` call was found in either `USING` (`qual`) or `WITH CHECK`. Candidate expressions below only demonstrate the possible planner-friendly scalar-subquery form. They are **not approved SQL**, and no production policy was changed.

- Captured policy rows: **36**.
- Roles, commands, policy names and existing predicates are preserved in this inventory.
- Candidate expression transformation: `auth.uid()` → `(select auth.uid())`.
- For nested `EXISTS` predicates, every occurrence needs behavior and query-plan testing; do not blindly apply the candidate.
- Policies not in this inventory may still use other auth/session functions or be affected by different advisor checks.
- Before/after comparison must include anonymous, authenticated owner, authenticated non-owner, INSERT, UPDATE and DELETE behavior as applicable.
- For UPDATE, test both `USING` and `WITH CHECK`; for cross-table predicates, test linked and unlinked records.
- Record `EXPLAIN (ANALYZE, BUFFERS)` only in a disposable environment with representative data. Never benchmark by running costly plans on production.

## Per-policy inventory

| Table | Policy | Command | Existing USING / qual | Existing WITH CHECK |
|---|---|---|---|---|
| airdrop_alerts | Users manage own alerts | ALL | `((select auth.uid()) = user_id)` | `((select auth.uid()) = user_id)` |
| airdrop_task_execution_logs | Users read own execution logs | SELECT | `((select auth.uid()) = user_id)` | — |
| airdrop_transaction_approvals | Users read own transaction approvals | ALL | `((select auth.uid()) = user_id)` | `((select auth.uid()) = user_id)` |
| nexus_agent_creation_requests | agent_requests_insert_own | INSERT | — | `((select auth.uid()) = user_id)` |
| nexus_agent_creation_requests | agent_requests_read_own | SELECT | `((select auth.uid()) = user_id)` | — |
| nexus_agent_memory | Users manage own memory | ALL | `((select auth.uid()) = user_id)` | `((select auth.uid()) = user_id)` |
| nexus_agent_worker_map | Users manage own worker mappings | ALL | `((select auth.uid()) = user_id)` | `((select auth.uid()) = user_id)` |
| nexus_agents | Users manage own agents | ALL | `((select auth.uid()) = user_id)` | `((select auth.uid()) = user_id)` |
| nexus_ai_tasks | Users manage own AI tasks | ALL | `((select auth.uid()) = user_id)` | `((select auth.uid()) = user_id)` |
| nexus_ai_worker_logs | Users create own AI worker logs | INSERT | — | `(((select auth.uid()) = user_id) AND (EXISTS ( SELECT 1    FROM nexus_ai_tasks t   WHERE ((t.id = nexus_ai_worker_logs.task_id) AND (t.user_id = (select auth.uid()))))))` |
| nexus_ai_worker_logs | Users read own AI worker logs | SELECT | `(((select auth.uid()) = user_id) AND (EXISTS ( SELECT 1    FROM nexus_ai_tasks t   WHERE ((t.id = nexus_ai_worker_logs.task_id) AND (t.user_id = (select auth.uid()))))))` | — |
| nexus_airdrop_alerts | user_alerts_read_own | SELECT | `((select auth.uid()) = user_id)` | — |
| nexus_approvals | Users manage own approvals | ALL | `((select auth.uid()) = user_id)` | `((select auth.uid()) = user_id)` |
| nexus_core | Users manage own core | ALL | `((select auth.uid()) = user_id)` | `((select auth.uid()) = user_id)` |
| nexus_departments | Users manage own departments | ALL | `((select auth.uid()) = user_id)` | `((select auth.uid()) = user_id)` |
| nexus_security_audit_logs | audit_read_own | SELECT | `((select auth.uid()) = user_id)` | — |
| nexus_task_logs | Users insert own logs | INSERT | — | `((select auth.uid()) = user_id)` |
| nexus_task_logs | Users read own logs | SELECT | `((select auth.uid()) = user_id)` | — |
| nexus_tasks | Users manage own tasks | ALL | `((select auth.uid()) = user_id)` | `((select auth.uid()) = user_id)` |
| nexus_transaction_approvals | transaction_insert_own | INSERT | — | `(((select auth.uid()) = user_id) AND (EXISTS ( SELECT 1    FROM nexus_wallet_connections w   WHERE ((w.id = nexus_transaction_approvals.wallet_id) AND (w.user_id = (select auth.uid()))))))` |
| nexus_transaction_approvals | transaction_read_own | SELECT | `((select auth.uid()) = user_id)` | — |
| nexus_user_campaigns | user_campaigns_insert_own | INSERT | — | `((select auth.uid()) = user_id)` |
| nexus_user_campaigns | user_campaigns_read_own | SELECT | `((select auth.uid()) = user_id)` | — |
| nexus_user_task_progress | user_task_progress_insert_own | INSERT | — | `((select auth.uid()) = user_id)` |
| nexus_user_task_progress | user_task_progress_read_own | SELECT | `((select auth.uid()) = user_id)` | — |
| nexus_wallet_connections | wallet_delete_own | DELETE | `((select auth.uid()) = user_id)` | — |
| nexus_wallet_connections | wallet_insert_own | INSERT | — | `((select auth.uid()) = user_id)` |
| nexus_wallet_connections | wallet_select_own | SELECT | `((select auth.uid()) = user_id)` | — |
| nexus_wallet_connections | wallet_update_own | UPDATE | `((select auth.uid()) = user_id)` | `((select auth.uid()) = user_id)` |
| profiles | Users can insert own profile | INSERT | — | `((select auth.uid()) = id)` |
| profiles | Users can update own profile | UPDATE | `((select auth.uid()) = id)` | `((select auth.uid()) = id)` |
| profiles | Users can view own profile | SELECT | `((select auth.uid()) = id)` | — |
| user_airdrop_campaigns | Users manage own airdrop campaigns | ALL | `((select auth.uid()) = user_id)` | `((select auth.uid()) = user_id)` |
| user_airdrop_task_progress | Users manage own task progress | ALL | `((select auth.uid()) = user_id)` | `((select auth.uid()) = user_id)` |
| user_platform_accounts | Users manage own platform accounts | ALL | `((select auth.uid()) = user_id)` | `((select auth.uid()) = user_id)` |
| user_wallets | Users manage own wallets | ALL | `((select auth.uid()) = user_id)` | `((select auth.uid()) = user_id)` |

## Mandatory isolated test matrix

| Test identity / condition | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| Anonymous (no JWT) | Must remain denied unless an explicitly public policy allows it | Must remain denied unless explicitly public | Must remain denied | Must remain denied |
| Authenticated owner | Same rows as baseline | Only own rows satisfying all checks | Only own rows; new row state still satisfies WITH CHECK | Own rows only where command permits |
| Authenticated non-owner | Must not read another user's rows | Must not insert with another user's owner ID | Must not modify another user's rows or transfer ownership | Must not delete another user's rows |
| Cross-table relationship missing | Deny where existing EXISTS predicate requires relation | Deny | Deny | Preserve baseline |
| Cross-table relationship belongs to another user | Deny | Deny | Deny | Deny |
| Valid cross-table relationship owned by same user | Match baseline | Match baseline | Match baseline | Match baseline |

## Release gates

1. Create/use a disposable Supabase project or local Postgres clone with the same relevant schema, roles, grants, policies, and representative test data.
2. Capture exact current policy definitions and baseline behavior before candidate changes.
3. Apply candidate changes only in the isolated environment.
4. Compare all matrix cases and query plans; require no authorization regression and measurable/no-worse performance.
5. Run the complete application test suite and Supabase advisors on the isolated environment.
6. Only then prepare a separate reviewed migration for explicit owner approval. No production deployment is authorized by this document.

## Status

- Production: **unchanged**.
- Candidate SQL: **not applied**.
- Isolated environment: **not connected / pending**.
- RPC exposure: **not verified**; special trigger/event-trigger functions remain subject to separate isolated verification.
