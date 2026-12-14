# NOVARA Farming clean-install and live-RPC verification status

## Scope

This is a readiness audit, not a claim that a blank Supabase project can currently be bootstrapped from `supabase/changes`.

## Verified against NOVARA-STAGING (2026-12-14)

Project: `hzritlnejleigokmrimy` (Staging only).

- `public.novara_farm_action(bigint,text,integer,text,uuid)` exists.
- It is `SECURITY DEFINER` and pins `search_path` to the empty string.
- `anon` and `authenticated` cannot execute it; `service_role` can.
- Staging contains the expected rate-limit table with a 0..10,000 action-count constraint.
- At the time of inspection, the Staging database had zero Farming profiles, zero rate-limit rows and zero Farming action rows. One existing core player was present; no user records were modified.
- Live schema audit workflow run 49330422692 passed, including schema-only export and the live RLS/RPC privilege assertions.
- Farming Prototype CI run 49330434433 passed.
- PostgreSQL concurrency harness run 49330434682 passed. This harness uses an isolated test implementation; it does **not** execute the live `public.novara_farm_action` function.

## Why a blank-database migration-chain run is not safe yet

1. `supabase/changes/novara_core_schema_preview.sql` is a partial core preview. It creates core player, Telegram binding, points-ledger and challenge objects; it is not a full NOVARA core bootstrap and does not create the complete Mining/token-ledger foundation.
2. `20261213_novara_farming_token_economy.sql` depends on pre-existing core NOVARA objects and player eligibility columns. It cannot be treated as the first migration on an empty database.
3. `20261213_novara_farming_xp_land_progression.sql` modifies the already-existing Farming action function by reading and replacing fragments from `pg_get_functiondef('public.novara_farm_action(...)')`. That patch requires the earlier Farming base function to exist and to match the expected text.
4. Several subsequent changes are forward patches of deployed functions, so alphabetical replay on an empty database is not a substitute for a canonical ordered bootstrap.

## Safe next steps

- Build a complete, versioned NOVARA core + Farming bootstrap from reviewed schema definitions, preserving the existing Mining and wallet contracts.
- Separate base object creation from forward-only function patches; make patch preconditions explicit and fail closed.
- Create a disposable PostgreSQL 17 database from zero and replay the canonical ordered migration set there.
- Run schema assertions, function/grant/RLS checks, and the full Farming regression suite against that disposable database.
- Only after that, design a controlled live-RPC concurrency test with a dedicated synthetic account and guaranteed cleanup. Do not run a high-volume test against real player IDs or the live economy pool.

## Current decision

Clean-install readiness: **NOT VERIFIED / BLOCKED by missing complete bootstrap**.

Live Staging schema/security audit: **PASS**.

Actual live RPC multi-session stress test: **NOT RUN**. The passing isolated harness must not be described as proof of live RPC concurrency safety.

No production deployment or PR merge is authorized by this audit.
