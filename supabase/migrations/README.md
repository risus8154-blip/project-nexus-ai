# Recovered Supabase migration history

Recovered on 2026-12-03 directly from the live database table `supabase_migrations.schema_migrations`.

These files are source recovery of migrations that are already recorded as applied in the linked Supabase project. They do not add or execute any database changes.

## Recovered applied migrations

| Version | Migration | SQL characters | Rollback statements recorded |
|---|---|---:|---:|
| `20261202235757` | `nexus_server_paper_trading_foundation` | 24064 | 0 |
| `20261202235909` | `nexus_paper_rpc_invoker_security` | 3857 | 0 |

## Important

- The SQL files reproduce the exact recorded `statements` text from the remote migration-history rows, with only a final newline added.
- The remote rows have no rollback statements recorded.
- Do not run these files against the production database as fresh migrations. They are historical files corresponding to already-applied versions.
- Before any future `supabase db push`, verify local and remote migration lists agree and confirm the CLI treats these version IDs as applied.
- Never use `migration repair`, reset, db push or schema-changing SQL to make histories agree without a reviewed release plan and explicit approval.
- The original working change scripts remain under `supabase/changes/`; they are not overwritten by this recovery.
- This folder reconstructs the two recorded migration statements only. It does not claim to be a complete schema dump or the full history of every schema object in production.
