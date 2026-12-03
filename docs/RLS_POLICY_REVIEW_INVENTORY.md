# Live RLS policy review inventory (read-only snapshot)

**Captured:** 2026-12-03  
**Source:** Supabase `pg_policies` catalog, `public` schema, read-only SELECT.

## Accuracy note

The previous draft displayed transformed candidate expressions under an "Existing" heading. That was misleading. This corrected version separates exact live catalog expressions from illustrative candidate expressions. Live values below are copied from the read-only catalog; candidate columns are mechanically illustrative only, not approved SQL.

## Scope and guardrails

- Captured policy rows: **36** matching the direct `auth.uid()` inventory query.
- No production policy, grant, function, data or Auth setting was changed.
- Candidate transformation shown for review: `auth.uid()` → `(select auth.uid())`.
- Candidate columns are not a migration and must not be applied without per-policy review.
- Nested `EXISTS` predicates and cross-table ownership checks require isolated behavior tests.
- Preserve each policy's roles, command, permissive/restrictive mode, `USING` and `WITH CHECK` semantics. This worksheet captures roles/command/expressions; policy mode must be included in final migration review.
- Benchmark only in a disposable environment, never on production.

## Per-policy exact catalog expressions and illustrative candidates

| Table | Policy | Command | Existing USING / qual | Candidate USING | Existing WITH CHECK | Candidate WITH CHECK |
|---|---|---|---|---|---|---|
| airdrop_alerts | Users manage own alerts | ALL | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` |
| airdrop_task_execution_logs | Users read own execution logs | SELECT | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | — | — |
| airdrop_transaction_approvals | Users read own transaction approvals | ALL | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` |
| nexus_agent_creation_requests | agent_requests_insert_own | INSERT | — | — | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` |
| nexus_agent_creation_requests | agent_requests_read_own | SELECT | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | — | — |
| nexus_agent_memory | Users manage own memory | ALL | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` |
| nexus_agent_worker_map | Users manage own worker mappings | ALL | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` |
| nexus_agents | Users manage own agents | ALL | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` |
| nexus_ai_tasks | Users manage own AI tasks | ALL | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` |
| nexus_ai_worker_logs | Users create own AI worker logs | INSERT | — | — | `((auth.uid() = user_id) AND (EXISTS ( SELECT 1    FROM nexus_ai_tasks t   WHERE ((t.id = nexus_ai_worker_logs.task_id) AND (t.user_id = auth.uid())))))` | `(((select auth.uid()) = user_id) AND (EXISTS ( SELECT 1    FROM nexus_ai_tasks t   WHERE ((t.id = nexus_ai_worker_logs.task_id) AND (t.user_id = (select auth.uid()))))))` |
| nexus_ai_worker_logs | Users read own AI worker logs | SELECT | `((auth.uid() = user_id) AND (EXISTS ( SELECT 1    FROM nexus_ai_tasks t   WHERE ((t.id = nexus_ai_worker_logs.task_id) AND (t.user_id = auth.uid())))))` | `(((select auth.uid()) = user_id) AND (EXISTS ( SELECT 1    FROM nexus_ai_tasks t   WHERE ((t.id = nexus_ai_worker_logs.task_id) AND (t.user_id = (select auth.uid()))))))` | — | — |
| nexus_airdrop_alerts | user_alerts_read_own | SELECT | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | — | — |
| nexus_approvals | Users manage own approvals | ALL | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` |
| nexus_core | Users manage own core | ALL | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` |
| nexus_departments | Users manage own departments | ALL | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` |
| nexus_security_audit_logs | audit_read_own | SELECT | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | — | — |
| nexus_task_logs | Users insert own logs | INSERT | — | — | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` |
| nexus_task_logs | Users read own logs | SELECT | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | — | — |
| nexus_tasks | Users manage own tasks | ALL | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` |
| nexus_transaction_approvals | transaction_insert_own | INSERT | — | — | `((auth.uid() = user_id) AND (EXISTS ( SELECT 1    FROM nexus_wallet_connections w   WHERE ((w.id = nexus_transaction_approvals.wallet_id) AND (w.user_id = auth.uid())))))` | `(((select auth.uid()) = user_id) AND (EXISTS ( SELECT 1    FROM nexus_wallet_connections w   WHERE ((w.id = nexus_transaction_approvals.wallet_id) AND (w.user_id = (select auth.uid()))))))` |
| nexus_transaction_approvals | transaction_read_own | SELECT | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | — | — |
| nexus_user_campaigns | user_campaigns_insert_own | INSERT | — | — | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` |
| nexus_user_campaigns | user_campaigns_read_own | SELECT | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | — | — |
| nexus_user_task_progress | user_task_progress_insert_own | INSERT | — | — | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` |
| nexus_user_task_progress | user_task_progress_read_own | SELECT | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | — | — |
| nexus_wallet_connections | wallet_delete_own | DELETE | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | — | — |
| nexus_wallet_connections | wallet_insert_own | INSERT | — | — | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` |
| nexus_wallet_connections | wallet_select_own | SELECT | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | — | — |
| nexus_wallet_connections | wallet_update_own | UPDATE | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` |
| profiles | Users can insert own profile | INSERT | — | — | `(auth.uid() = id)` | `((select auth.uid()) = id)` |
| profiles | Users can update own profile | UPDATE | `(auth.uid() = id)` | `((select auth.uid()) = id)` | `(auth.uid() = id)` | `((select auth.uid()) = id)` |
| profiles | Users can view own profile | SELECT | `(auth.uid() = id)` | `((select auth.uid()) = id)` | — | — |
| user_airdrop_campaigns | Users manage own airdrop campaigns | ALL | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` |
| user_airdrop_task_progress | Users manage own task progress | ALL | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` |
| user_platform_accounts | Users manage own platform accounts | ALL | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` |
| user_wallets | Users manage own wallets | ALL | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` | `(auth.uid() = user_id)` | `((select auth.uid()) = user_id)` |

## Mandatory isolated test matrix

| Identity / condition | Required result |
|---|---|
| Anonymous (no JWT) | Preserve baseline access; deny unless an explicitly public policy allows it |
| Authenticated owner | Same authorized rows and writes as baseline |
| Authenticated non-owner | Cannot read, insert, modify, delete or transfer ownership of another user's rows |
| UPDATE | Both old-row `USING` and new-row `WITH CHECK` must remain enforced |
| Cross-table relationship missing | Preserve the baseline denial where an `EXISTS` relationship is required |
| Cross-table relationship owned by another user | Must not grant access |
| Valid same-owner relationship | Must behave identically to baseline |

## Release gates

1. Establish a disposable Supabase project or local Postgres clone with matching roles, grants, policies and representative data. No isolated environment is currently connected.
2. Capture exact policy definitions and baseline behavior.
3. Apply candidates only in isolation.
4. Compare the test matrix and query plans; require no authorization regression and measurable/no-worse performance.
5. Run application tests and Supabase advisors in isolation.
6. Prepare a separate reviewed migration only after successful tests and explicit owner approval.

## Current status

- Production: **unchanged**.
- Candidate SQL: **not applied**.
- Isolated test environment: **pending**.
- Special trigger/event-trigger RPC exposure: **not verified**.
