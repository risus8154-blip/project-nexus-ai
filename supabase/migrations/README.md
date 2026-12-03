# Recovered Supabase migration history

Recovered on 2026-12-03 directly from the live database table `supabase_migrations.schema_migrations`.

These files are source recovery of migrations that are already recorded as applied in the linked Supabase project. They do not add or execute any database changes.

## Recovered applied migrations

| `20261203162723` | `nexus_game_strategy_reports` | 1035 | `973227174166f1be3d75bbaac69cc3455c73f9c2614c381b98262079ea5d50e4` | 0 |

| Version | Migration | SQL characters | SHA-256 | Rollback statements recorded |
|---|---|---:|---:|
| `20261202235757` | `nexus_server_paper_trading_foundation` | 24064 | `b2a111425f441840e334963b9149d149378040f13bcddea1df32c7e7f5a08d82` | 0 |
| `20261202235909` | `nexus_paper_rpc_invoker_security` | 3857 | `fd08c7afc57cfe5792c2cc5ef87d49e874a08fb8906f40772ef0be6a62b29d31` | 0 |

## Live ledger reconciliation (read-only, 2026-12-03)

The linked production project's migration ledger was checked again using the Supabase read-only migration-list operation. The three migrations tracked here match their corresponding remote versions/names; additional production migration history remains unrecovered:

- `20261202235757` — `nexus_server_paper_trading_foundation`
- `20261202235909` — `nexus_paper_rpc_invoker_security`
- `20261203162723` — `nexus_game_strategy_reports`

A separate read-only catalog inventory observed 66 public base tables (all 66 have RLS enabled), 5 public views, 12 public functions and 81 public RLS policies. This inventory is evidence that the two recovered migration files are not a complete reconstruction of the broader existing public schema. The origin/history of those other schema objects and additional migrations has not yet been reconciled. No SQL was applied, repaired, reset or pushed during this check.

## Important

- The SQL files reproduce the exact recorded `statements` text from the remote migration-history rows, with only a final newline added.
- The remote rows have no rollback statements recorded.
- Run `node scripts/verify-supabase-migration-snapshot.mjs` to verify that the tracked files still match these recovered statement hashes.
- Do not run these files against the production database as fresh migrations. They are historical files corresponding to already-applied versions.
- Before any future `supabase db push`, verify local and remote migration lists agree and confirm the CLI treats these version IDs as applied.
- Never use `migration repair`, reset, db push or schema-changing SQL to make histories agree without a reviewed release plan and explicit approval.
- The original working change scripts remain under `supabase/changes/`; they are not overwritten by this recovery.
- This folder reconstructs the two recorded migration statements only. It does not claim to be a complete schema dump or the full history of every schema object in production.
