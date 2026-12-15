# NOVARA live database read-only inventory — 2026-12-15

**Purpose:** establish a current factual baseline for NOVARA Farming PR 1.
**Method:** Supabase connected-account project listing, table/migration/extension listing, and read-only PostgreSQL catalog SELECTs.
**Safety:** no DDL, DML, migration, Auth setting, grant, policy, function, or deployment was changed. No row contents or credentials were exported.

## Confirmed project identity

The connected Supabase accounts identify these current projects:

| Project | Account connection | Project ref | PostgreSQL |
|---|---|---|---|
| NOVARA-PRODUCTION | RISUS1 | `elsgnfjsvrbrkbakojno` | 17.12.0.002 |
| NOVARA-AUDIT-PRODUCTION | RISUS1 | `pnhdychwvhbbdcrfxvny` | 17.12.0.002 |
| NOVARA-STAGING | Primary | `hzritlnejleigokmrimy` | 17.12.0.002 |

This resolves the project-ID mismatch for the connected accounts. Older documentation that identifies `wqhtyceefghgubfagcym` as the current primary production project is stale relative to the connected project list. Do not use that old ref for new work without separately reconfirming it.

## Public schema inventory

### NOVARA-PRODUCTION

- Public tables: **10**
- Recorded migrations: **15**
- Views: **0**
- Sequences: **3**
- Constraints: **53**
- Indexes: **28**
- Public routines: **9**
- Non-internal public triggers: **0**
- Public RLS policies visible to the catalog query: **0**
- Public enum types: **0**
- All 10 public tables have RLS enabled; `FORCE ROW LEVEL SECURITY` is false on all 10.

Tables:
- `novara_players`
- `novara_points_ledger`
- `novara_game_challenges`
- `novara_telegram_account_bindings`
- `novara_referral_codes`
- `novara_referrals`
- `novara_token_ledger`
- `novara_game_economy`
- `novara_ludo_matches`
- `novara_ludo_wallet_ledger`

The two Ludo tables still exist in production and were reported with zero rows by the table inventory. They must not be dropped as part of Farming PR 1. Their presence is an explicit dependency/retirement follow-up, not permission to remove them.

Migration history (15):
- `20261207155803 novara_production_core_schema`
- `20261208163025 novara_turnstile_challenge_security`
- `20261210063530 novara_telegram_account_only`
- `20261212081436 novara_hourly_mining_referrals_supply`
- `20261212081437 novara_token_ledger_source_index`
- `20261212094842 novara_revoke_service_role_ddl_privileges`
- `20261212110206 novara_adult_profile_referral_join`
- `20261212110211 novara_referral_graph_serialization`
- `20261212175046 novara_ludo_1v1`
- `20261212175048 novara_ludo_queue_guards`
- `20261212175051 novara_ludo_active_expiry`
- `20261212175053 novara_ludo_turn_timeout`
- `20261212175054 novara_ludo_fk_indexes`
- `20261212175059 novara_ludo_player_eligibility`
- `20261213075419 novara_ludo_retirement`

### NOVARA-AUDIT-PRODUCTION

- Public tables: **2**
- Recorded migrations: **5**
- Views: **0**
- Sequences: **0**
- Constraints: **12**
- Indexes: **6**
- Public routines: **0**
- Non-internal public triggers: **0**
- Public RLS policies visible to the catalog query: **0**
- Both public tables have RLS enabled; `FORCE ROW LEVEL SECURITY` is false.

Tables:
- `novara_security_events`
- `novara_ai_findings`

Migration history (5):
- `20261207160227 novara_production_audit_schema`
- `20261208163029 novara_turnstile_audit_event`
- `20261210063532 novara_telegram_audit_events`
- `20261211082109 novara_remove_legacy_device_audit_events`
- `20261212094857 novara_revoke_service_role_ddl_privileges`

## Important access-control observations

- Production's 9 public routines are owned by `postgres`, marked `SECURITY DEFINER`, and have an empty `search_path`.
- Catalog ACL checks show no `anon` or `authenticated` EXECUTE privilege on these routines.
- Eight routines are executable by `service_role`. `novara_award_tap(bigint, uuid)` is **not** executable by `service_role` in the observed ACL. Do not change this as part of Farming work; compare it with current Worker call sites and the intended legacy API separately.
- The 10 production tables have no direct SELECT/INSERT privileges for `anon` or `authenticated` in the observed checks. The two Ludo tables are the only production tables in this inventory with direct SELECT/INSERT privileges for `service_role`; other gameplay access is mediated through server-side routines.
- Audit tables have direct SELECT/INSERT for `service_role`, and no such direct privileges for `anon` or `authenticated`.
- RLS is enabled but the catalog query returned no public policies. This is consistent with a service-role / SECURITY DEFINER access pattern, but every new Farming table and RPC still requires an explicit grant/RLS design and tests.

## What this inventory does not prove

This is **not** a schema-only SQL dump and cannot restore either database. It does not include full column definitions for every object, full constraint/index DDL, routine bodies for all routines, grants/default privileges on every object, extension installation state for every available extension, storage/auth/vault schemas, secrets, or data. Catalog visibility is limited to what the connected SQL role can see.

A schema-only export and a disposable PostgreSQL 17 restore are still mandatory before PR 1 SQL is authored or applied. Do not create a Supabase branch/project for this without checking cost first; local PostgreSQL tooling was not available in the current execution environment.

## PR 1 decision

**Still blocked.** This live read-only inventory improves project identity and object-count confidence, but does not replace a complete schema-only export or restore test. Continue with a verified export workflow and obtain an isolated restore environment before drafting additive Farming DDL.


## NOVARA-STAGING comparison

A read-only inventory of the connected Staging project (`hzritlnejleigokmrimy`, PostgreSQL 17.12.0.002) returned:

- **39 public tables**
- **72 recorded migrations**
- Farming tables are already present there, including farms, plots, seeds, inventory, Farming token ledger, actions, market, land economy config, XP/delivery/chore progression, fruit plots, tools, gathering, animals, barns/buildings, cooking, fishing, championship eligibility/completion, reward schedules, sale caps, and rate limits.
- The last recorded migration is `20261215001056 novara_ludo_permanent_removal`; no Ludo tables appeared in the returned public table list.

This is a shared NOVARA Staging project, not a disposable database. Its 72-migration history is not evidence that the same migration chain can be replayed from the current `main` branch. No Staging data or schema was changed. Do not use Staging as a restore target or run schema experiments there.

## Environment comparison and consequence

- Production currently has the 10 core gameplay tables and 15 migrations, with no Farming tables.
- Staging has 39 public tables and 72 migrations, including the existing Farming implementation.
- Audit Production has 2 audit tables and 5 migrations.

Therefore PR 1 must be based on a verified Production schema-only export and a separate disposable PostgreSQL 17 restore—not by copying the live Staging state or its migration history into `main`.
