# NOVARA canonical schema baseline manifest

**Baseline ID:** `novara-staging-schema-2026-12-15`  
**Purpose:** reproducible clean-install snapshot for a disposable/new NOVARA database.  
**Source:** NOVARA Staging project only (`hzritlnejleigokmrimy`).  
**Production:** not used, modified, or deployed by this baseline process.

## Inputs

| File | Git blob SHA | Role |
|---|---|---|
| `novara_staging_schema.sql` | `9b709bc6194bef799dce609d3520b36bea59cf58` | PostgreSQL schema-only export of the Staging `public` schema, including ACL statements; no table rows or ownership |
| `novara_runtime_seed.sql` | `de86224ae67965f003b950ed11970e9eca7a80dc` | Guarded runtime configuration seeds applied after schema restore |

The schema export reports source server PostgreSQL **17.12** and `pg_dump` **18.7**. The clean restore target is disposable PostgreSQL **17**.

## Verified restore contract

The clean restore workflow creates local placeholder Supabase roles, restores the schema-only SQL, applies the runtime seed, and fails closed unless all checks pass:

- At least 35 public tables are restored; every restored public table has RLS enabled.
- The Farming action RPC remains `SECURITY DEFINER`, has an empty `search_path`, is not executable by `anon` or `authenticated`, and remains executable by `service_role`.
- Every public `SECURITY DEFINER` function has an empty `search_path` and is not executable by `anon` or `authenticated`.
- Rate-limit table access and explicit service-role ACLs match the expected contract.
- Player, farm and token-ledger tables contain no exported player/economy rows.
- Runtime seed creates the 10B total supply / 3B game pool singleton, six inactive 4,680-second fruit timing rows, and leaves daily reward schedules, daily sale caps and land-economy pricing unconfigured.

## Evidence

- Canonical baseline export + PostgreSQL 17 restore + runtime seed: [workflow run 49425218550](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49425218550) — **PASS**.
- Independent Staging schema/RLS/RPC audit + PostgreSQL 17 restore: [workflow run 49425218525](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49425218525) — **PASS**.
- The restore assertion reported **41 public tables with RLS** and **38 hardened public SECURITY DEFINER functions**.
- The source-level migration inventory remains a static audit only. The historical `supabase/changes/` chain is **not certified for clean replay**; see `MIGRATION_DEPENDENCIES.md` and `docs/NOVARA_FARMING_MIGRATION_DEPENDENCY_AUDIT.md`.

## Operating rules

1. Refresh this baseline only through the guarded Staging-only workflow.
2. Always restore into a disposable PostgreSQL 17 database before accepting a refreshed snapshot.
3. Apply runtime seeds only after the schema restore succeeds.
4. Preserve historical SQL files as history; do not blindly replay them over this snapshot.
5. Never apply this bootstrap to a live Staging or Production database as a shortcut.
6. Do not merge the Farming PR or deploy Production without explicit user approval.
