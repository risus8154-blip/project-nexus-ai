# Supabase production catalog baseline — 2026-12-03

Status: **catalog inventory captured; restorable schema-only dump not yet complete**.

This document records a read-only catalog inspection of the existing hosted project. It is an inventory checkpoint for migration reconciliation, not a migration and not a backup. No production DDL, data writes, Auth changes, Edge Function deployment, or Cron changes were performed.

## Capture metadata

- Project: `wqhtyceefghgubfagcym`
- PostgreSQL: `17.12`
- Capture time: `2026-12-03 11:12:06 UTC`
- Production project health: `ACTIVE_HEALTHY`
- Public schema: 66 base tables, 5 views, 12 ordinary functions, 81 RLS policies, 328 constraints.
- Every public base table observed in this catalog check had RLS enabled; no public base table with RLS disabled was returned.
- Recorded migration ledger: exactly two entries:
  - `20261202235757 / nexus_server_paper_trading_foundation`
  - `20261202235909 / nexus_paper_rpc_invoker_security`

## Public base tables

```text
ai_experiments
ai_research
airdrop_alerts
airdrop_campaigns
airdrop_discovery_runs
airdrop_research_reports
airdrop_sources
airdrop_task_execution_logs
airdrop_tasks
airdrop_transaction_approvals
asset_symbol_aliases
assets
audit_logs
backtest_runs
data_source_status
exchange_markets
exchanges
market_candles
market_tickers
market_trade_buckets_1s
market_trade_cursors
market_trade_events
model_versions
news_articles
news_asset_links
nexus_agent_creation_requests
nexus_agent_memory
nexus_agent_templates
nexus_agent_worker_map
nexus_agents
nexus_ai_models
nexus_ai_tasks
nexus_ai_worker_logs
nexus_ai_workers
nexus_airdrop_alerts
nexus_airdrop_campaigns
nexus_airdrop_sources
nexus_airdrop_tasks
nexus_approvals
nexus_core
nexus_departments
nexus_security_audit_logs
nexus_task_logs
nexus_tasks
nexus_transaction_approvals
nexus_user_campaigns
nexus_user_task_progress
nexus_wallet_connections
nexus_worker_permissions
orderbook_snapshots
paper_accounts
paper_bot_events
paper_bot_settings
paper_fills
paper_orders
paper_positions
paper_runner_status
pattern_matches
profiles
risk_events
strategies
strategy_versions
user_airdrop_campaigns
user_airdrop_task_progress
user_platform_accounts
user_wallets
```

## Public views

- `v_nexus_cross_exchange_price_summary`
- `v_nexus_exchange_market_coverage`
- `v_nexus_exchange_ticker_feed`
- `v_nexus_orderflow_1m`
- `v_nexus_orderflow_1s_ws`

## Public functions and privilege review queue

The catalog reports 12 public ordinary functions. Five are marked SECURITY DEFINER; two functions are currently flagged by Supabase's security advisor as executable by both `anon` and `authenticated`:

- `handle_new_user()` — SECURITY DEFINER; advisor flags public execution.
- `rls_auto_enable()` — SECURITY DEFINER; advisor flags public execution.

Other SECURITY DEFINER functions observed (not included in the two exposed-function warning count):

- `nexus_claim_worker_tasks(integer, text, integer)`
- `nexus_recover_expired_worker_tasks()`
- `verify_nexus_paper_runner_secret(text)`

Do not change grants or function security mode until trigger dependencies, service-role callers, function owners, and intended invocation paths are reviewed. The separate leaked-password-protection warning is an Auth dashboard setting, not a schema object.

## Existing Supabase security-advisor findings

- Two exposed SECURITY DEFINER RPCs: `handle_new_user()` and `rls_auto_enable()`.
- Leaked-password protection disabled.

These are recorded as findings only. This baseline commit does not alter production security settings.

## What this inventory does and does not establish

Established:
- Current public object names and counts listed above.
- Public table RLS enabled state.
- Migration ledger entries.
- Function SECURITY DEFINER metadata for the 12 public ordinary functions.

Not yet established:
- Complete, executable CREATE statements for all tables, columns, types, defaults, constraints, indexes, policies, triggers, views, functions, extensions, grants, event triggers, storage/auth/realtime objects, and scheduled jobs.
- Provenance of objects not represented by the two migration ledger entries.
- Whether every catalog object can be reconstructed cleanly in a fresh isolated Supabase project.

## Next safe reconciliation steps

1. Export a complete schema-only dump from the hosted database using a supported Supabase CLI/pg_dump workflow, with secrets and row data excluded.
2. Capture and separately review non-public schemas and platform-managed objects; do not blindly restore Supabase-managed `auth`, `storage`, `realtime`, `vault`, or extension internals.
3. Compare the export against the repository's recovered migration files and identify which objects are externally provisioned or missing migration provenance.
4. Restore the proposed baseline into a disposable local PostgreSQL/Supabase environment and verify object counts, dependencies, RLS, grants, and function behavior.
5. Only after that comparison, generate a forward-only migration plan. Do not reset production migration history or apply a baseline wholesale to the live project.

## Release status

This document is source-only. Production schema, Edge Functions, Cron, and PR merge state remain unchanged.


## Column and relationship inventory — second read-only pass

A second read-only catalog pass used the hosted project's verbose table inventory. It returned the following aggregate counts:

- **757 columns** across the 66 public base tables.
- **191 foreign-key relationships** reported by the table inventory.
- All 66 tables again reported RLS enabled.
- The largest tables by column count were: `airdrop_campaigns` (37), `nexus_ai_tasks` (27), `paper_orders` (22), `market_trade_buckets_1s` (22), `airdrop_transaction_approvals` (21), and `airdrop_tasks` (20).

Per-table column counts (catalog order):

| Table | Columns | Table | Columns |
|---|---:|---|---:|
| exchanges | 8 | assets | 8 |
| exchange_markets | 13 | market_candles | 15 |
| market_tickers | 12 | orderbook_snapshots | 9 |
| news_articles | 15 | news_asset_links | 5 |
| pattern_matches | 12 | data_source_status | 9 |
| strategies | 9 | strategy_versions | 9 |
| backtest_runs | 15 | ai_research | 12 |
| model_versions | 9 | ai_experiments | 12 |
| paper_accounts | 11 | paper_orders | 22 |
| paper_positions | 16 | paper_fills | 10 |
| risk_events | 8 | audit_logs | 8 |
| asset_symbol_aliases | 6 | market_trade_events | 14 |
| market_trade_cursors | 9 | market_trade_buckets_1s | 22 |
| nexus_wallet_connections | 7 | nexus_ai_workers | 8 |
| nexus_worker_permissions | 5 | nexus_security_audit_logs | 6 |
| nexus_agent_templates | 8 | nexus_agent_creation_requests | 9 |
| nexus_airdrop_sources | 6 | nexus_airdrop_campaigns | 12 |
| nexus_airdrop_tasks | 10 | nexus_transaction_approvals | 15 |
| nexus_user_campaigns | 5 | nexus_user_task_progress | 7 |
| nexus_airdrop_alerts | 8 | profiles | 6 |
| nexus_ai_tasks | 27 | nexus_ai_worker_logs | 8 |
| nexus_ai_models | 15 | nexus_agents | 14 |
| nexus_tasks | 13 | nexus_task_logs | 8 |
| nexus_core | 8 | nexus_departments | 8 |
| nexus_agent_memory | 7 | nexus_approvals | 9 |
| nexus_agent_worker_map | 6 | airdrop_sources | 14 |
| airdrop_campaigns | 37 | airdrop_tasks | 20 |
| user_wallets | 11 | user_platform_accounts | 12 |
| user_airdrop_campaigns | 14 | user_airdrop_task_progress | 14 |
| airdrop_task_execution_logs | 13 | airdrop_transaction_approvals | 21 |
| airdrop_alerts | 11 | airdrop_research_reports | 11 |
| airdrop_discovery_runs | 9 | paper_runner_status | 8 |
| paper_bot_settings | 17 | paper_bot_events | 12 |

**Important limitation:** this is still metadata inventory, not a restorable schema dump. The table-list endpoint does not establish full index definitions, every grant, trigger body, view SQL, function source, extension configuration, or platform-managed object definitions. Do not use this inventory as a migration or restore script.


## Generated client types — 2026-12-03

Supabase's schema type generator was run against the live `public` schema and its output was committed at:

- `supabase/types/database.types.ts`
- Generated output size: 124,005 characters.
- Generator target: project `wqhtyceefghgubfagcym`, schema `public`.
- This is useful for typed Supabase client development and captures table/view row, insert/update, and relationship typing exposed by the generator.

**This is not a SQL schema backup.** Generated TypeScript types do not include executable DDL, index definitions, trigger bodies, grants, policy expressions, view SQL, function bodies, or full extension setup. Keep the full schema-only export as a separate required task.

## Installed extension snapshot

The Supabase extension inventory endpoint reported these installed extensions and versions:

| Extension | Installed version |
|---|---:|
| pg_cron | 1.6.4 |
| pgcrypto | 1.3 |
| uuid-ossp | 1.1 |
| supabase_vault | 0.3.2 |
| pg_net | 0.20.4 |
| pg_stat_statements | 1.11 |
| plpgsql | 1.0 |

The endpoint also listed additional available extensions with no installed version; those are not recorded as installed. Extension availability is not evidence that an extension is enabled.
