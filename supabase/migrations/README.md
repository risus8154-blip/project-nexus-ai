# Recovered Supabase migration history

Recovered from the linked production database table `supabase_migrations.schema_migrations` on 2026-12-04.

These files are exact source snapshots of migrations already recorded as applied in the linked Supabase project. They do not execute or add database changes when read from this repository.

## Tracked applied migrations

| Version | Migration | SQL characters | SHA-256 | Rollback statements |
|---|---|---:|---|---:|
| `20261202235757` | `nexus_server_paper_trading_foundation` | 24064 | `b2a111425f441840e334963b9149d149378040f13bcddea1df32c7e7f5a08d82` | 0 |
| `20261202235909` | `nexus_paper_rpc_invoker_security` | 3857 | `fd08c7afc57cfe5792c2cc5ef87d49e874a08fb8906f40772ef0be6a62b29d31` | 0 |
| `20261203162723` | `nexus_game_strategy_reports` | 1035 | `973227174166f1be3d75bbaac69cc3455c73f9c2614c381b98262079ea5d50e4` | 0 |
| `20261204060316` | `optimize_auth_uid_rls_initplans` | 5977 | `bdff70f86658e738fa4a7f50bdfea724dc188202b24b38f9ca339a2ff1acdc90` | 0 |

## Latest production change

The follow-up migration `20261205131500` revokes `USAGE` on the candidate-intake identity sequence from `PUBLIC`, `anon` and `authenticated`; `service_role` retains the required access. This closes the residual sequence-permission path while preserving service-side inserts.


The 2026-12-05 migration `20261205125743` adds the service-only official-source candidate intake queue. It backfills only filtered unverified crypto/Web3 AI-game leads and does not grant gameplay permission, enable signup or configure OAuth. Its local checksum is recorded in `manifest.json`.


The 2026-12-04 migration updates 36 existing RLS policy expressions to wrap row-independent `auth.uid()` calls in scalar `SELECT` expressions. This lets PostgreSQL plan the identity value once per statement rather than reevaluating it for every candidate row.

Only the expression form changed. Table grants, enabled RLS, policy names, policy commands, ownership predicates, and insert/update constraints were preserved. The cross-account isolation checks were rerun after the change.

## Live ledger reconciliation

The linked production project's migration ledger was queried after applying the latest migration. The four versions listed above match the corresponding remote versions and names. Additional production migration history remains unrecovered.

A read-only catalog inventory previously observed 67 public base tables (all with RLS enabled), 5 public views, 12 public functions and 81 public RLS policies. The four tracked migrations are not a complete reconstruction of the broader production schema or its full change history.

## Verification and safety

- Run `node scripts/verify-supabase-migration-snapshot.mjs` to verify that tracked files match the SHA-256 values in `manifest.json`.
- The SQL files reproduce the exact recorded `statements` text from the remote migration-history rows, with only a final newline added.
- The remote rows have no rollback statements recorded.
- Do not run these files against production as fresh migrations. They are historical files corresponding to already-applied version IDs.
- Before any future `supabase db push`, verify that local and remote migration lists agree and confirm that the CLI treats these versions as applied.
- Never use `migration repair`, reset, `db push`, or schema-changing SQL to make histories agree without a reviewed release plan.
- The original working change scripts remain under `supabase/changes/`; they are not overwritten by this recovery.
- This folder is a recovered subset only. Do not claim that it represents the complete production schema or migration history.
