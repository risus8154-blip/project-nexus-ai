# NOVARA clean-schema bootstrap (Staging-derived)

This folder contains the guarded runtime seed SQL used after restoring a fresh
schema-only snapshot of the NOVARA Staging `public` schema.

## Safe validation flow

1. Run the **NOVARA Staging Schema Export Audit** workflow against the dedicated
   Staging Session Pooler secret `NOVARA_STAGING_DB_URL`.
2. The workflow exports only `public` schema objects and ACLs with
   `pg_dump --schema-only --no-owner`. It does not export table rows or object
   ownership.
3. The same workflow restores that snapshot into a disposable PostgreSQL 17
   service database, creates local placeholder roles (`anon`,
   `authenticated`, `service_role`, `supabase_admin`), and validates RLS,
   RPC execution grants, ACLs and the absence of player/token data.
4. It then applies `novara_runtime_seed.sql` and verifies the global economy
   singleton plus six inactive fruit timing configurations.

The guarded **NOVARA Canonical Schema Baseline** workflow exports the current Staging schema, validates a clean PostgreSQL 17 restore with the runtime seed, and commits the schema-only SQL to this feature branch. It runs on relevant feature-branch changes; a manual dispatch also requires the explicit `YES` input.

After the workflow has created the tracked snapshot, run the restore check with:

```bash
bash scripts/test-novara-staging-schema-restore.sh
```

The tracked snapshot path is `supabase/bootstrap/novara_staging_schema.sql`. It is a schema-only export (no player, farm, or token-ledger rows). Refresh it only through the guarded workflow; do not hand-edit it or apply it directly to a live database.

The workflow retains each schema-only artifact for up to 90 days. Generate a fresh artifact from Staging before using it as a current snapshot; retention does not guarantee that an older artifact still matches the live schema.

## Runtime seed contract

- Global NOVARA supply: 10,000,000,000.
- Game pool: 3,000,000,000; initial `pool_used` is zero in a clean bootstrap.
- Referral payouts remain disabled.
- Six fruit timing rows are created at 4,680 seconds for first harvest and
  regrowth; all remain inactive.
- Daily token reward schedules, daily sale caps and land-economy price
  configuration remain empty. The bootstrap must not silently activate them.

All inserts are idempotent and use `ON CONFLICT DO NOTHING`; validation fails
closed if pre-existing values conflict with the expected bootstrap invariants.

## Important boundary

This is a verified **schema snapshot + runtime seed bootstrap** for creating a
clean database from the tracked Staging-derived baseline. It is deliberately
not a replay of the historical `supabase/changes` migration chain; those
historical files remain an audit/history set and are not yet a validated
standalone ordered installer. Refresh the snapshot through the guarded
workflow. Do not run this flow against Production and do not merge/deploy it
without explicit approval.
