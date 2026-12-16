# NOVARA Farming Wallet and Supabase Reconciliation — 2026-12-16

## Live project inventory (read-only)

- The connected Primary account contains the NOVARA Staging project on PostgreSQL 17.12.
- The connected RISUS1 account contains NOVARA Production and the separate audit project, also on PostgreSQL 17.12.
- Staging reports **48 applied Farming/Championship migration-history entries** and **27 `novara_farm*` tables**. Every returned Farming table has RLS enabled.
- Production reports **zero Farming/Championship migration-history entries** and **zero Farming tables**. Its current schema is not ready for the Farming Worker routes.
- No migration, DDL, data write, branch creation, merge, or deployment was performed during this inspection.

## Shared wallet finding

The intended balance is:

`sum(novara_token_ledger.amount) + sum(novara_farm_token_ledger.delta) + sum(novara_wallet_balance_adjustments.amount)`

The Staging database's live `novara_farm_wallet_adjustment(bigint)` function already returns the Farming ledger sum plus `novara_wallet_balance_adjustment(bigint)`. Its `novara_farm_get_state` RPC then adds that combined adjustment to the base token-ledger sum.

The committed Farming base migration did not match this live contract: it defined `novara_farm_wallet_adjustment` as the Farming ledger sum only. A clean replay from the repository would therefore omit legacy wallet adjustments from the Farming state. The base migration has now been aligned to:
1. Create the shared wallet-adjustment table if it is absent, preserving existing rows when it is present.
2. Define the service-role-only `novara_wallet_balance_adjustment` RPC.
3. Define `novara_farm_wallet_adjustment` as Farming ledger deltas plus the legacy wallet adjustment.
4. Enable RLS, withhold table access from public/anon/authenticated, and revoke structural table privileges from service_role while retaining server-side DML.

The actual Staging table uses an ALWAYS identity column and the expected sequence name; the new migration matches that structure.

## Worker balance correction

- `/api/me` and `/api/mine` now use `novara_farm_wallet_adjustment`, so Farming purchases/sales and legacy adjustments are reflected in the same displayed NOVARA balance.
- `/api/farming/state` continues to use the balance computed inside `novara_farm_get_state`; the Worker does not add the adjustment again. This avoids double-counting.
- Added a runtime contract test for `/api/me` and `/api/mine`, plus a guard that Farming state does not call the adjustment RPC a second time.

## Live security observations

- On Staging, all 27 Farming tables have RLS enabled and **zero** anon/authenticated table DML grants.
- The 25 public Farming SECURITY DEFINER functions returned by the catalog check have no anon/authenticated EXECUTE grants.
- Supabase Security Advisor reports 40 informational `rls_enabled_no_policy` notices. These are currently paired with no anon/authenticated table DML grants, so the tables are not exposed through those roles; keep the server-only RPC model.
- The live Staging `novara_wallet_balance_adjustments` table currently still grants service_role structural privileges. The updated base migration revokes those privileges on a fresh replay, but Staging needs a separate forward migration to remediate its already-applied table. That forward migration is not applied here.
- The performance advisor reported six unused indexes. No indexes were removed because usage data alone is insufficient evidence that they are unnecessary.

## Release and replay gates

1. Production has no Farming schema. The complete Farming migration batch must be reviewed and replayed in a disposable PostgreSQL 17 database before a production release.
2. The repository's core baseline does not yet fully describe every pre-existing wallet adjustment object. Confirm the final schema baseline and table/function history so a truly empty replay is reproducible.
3. Apply a reviewed forward migration to Staging to remove structural privileges from its existing wallet adjustment table, then re-run advisors and RPC tests.
4. Confirm Cloudflare Worker `SUPABASE_URL` points to the intended project before any deployment. The connected Production project currently lacks the wallet adjustment table/function and all Farming schema.
5. Do not deploy or merge until the disposable replay, wallet integration tests, Worker route tests, and Staging E2E checks pass.

## Environment limitation

The current execution environment has no Supabase CLI, `psql`, or local PostgreSQL server. Creating a Supabase development branch can incur charges and was not done. Therefore the existing Staging schema was inspected read-only, but a fresh disposable replay has **not** been claimed or simulated.
