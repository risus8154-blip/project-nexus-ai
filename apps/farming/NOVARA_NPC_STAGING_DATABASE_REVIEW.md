# NOVARA NPC persistence — staging database reconnaissance

**Date:** 2026-12-27
**Environment inspected:** Supabase project named `NOVARA-STAGING` only.
**Project ref:** `hzritlnejleigokmrimy`
**Mode:** Read-only metadata inspection. No SQL DDL, data writes, migration, reset, branch creation or production access.

## Findings

1. The staging project is active and reports PostgreSQL 17.
2. The public schema currently exposes 42 tables in the table inventory.
3. The current schema is centred on the Telegram player identity (`novara_players.telegram_user_id`), mining/referral ledgers, farming, market, wallet and audit/security data.
4. No dedicated NPC, NPC identity, NPC relationship, NPC memory, NPC schedule, population manifest, realm/cell simulation or NPC event-ledger tables were found in the 42-table inventory.
5. The existing farm/world-layout data is player-owned and must not be repurposed as shared-world NPC state.
6. All 42 listed public tables report RLS enabled. The metadata query for `pg_policies` returned an empty result, and the grants query showed explicit `service_role` grants only for a small subset of tables; other listed tables returned no explicit grants for `anon`, `authenticated` or `service_role` in that query. This is not enough to conclude that every access path is secure or broken: inspect migration SQL, functions, default privileges and effective grants before designing new access policies.
7. The migration history contains the existing NOVARA staging core, auth, economy and farming evolution, including retirement/removal migrations for legacy Ludo objects. Do not revive Ludo tables or reuse player/economy tables for NPC persistence.

## Architectural decision

NPC persistence must be additive and separate from existing player/farming/economy records. The NPC primary key must be a stable UUID independent of Telegram IDs. The Android MMORPG identity layer will need a platform-neutral player/account ID; do not bind the 90,000 fictional inhabitants to Telegram player IDs.

Recommended logical separation:
- **Static/canonical content:** realms, settlements, occupations, appearance/name/schedule templates and authored major-NPC dossiers. Versioned content assets; do not store every static line as a hot transactional row.
- **Persistent NPC identity/profile:** stable UUID, generator version/seed, profile version, realm/settlement, household, role and importance tier.
- **Relationship graph:** typed directed edges with evidence event references.
- **Memory/event ledger:** append-only, idempotent event records plus structured memory summaries and retention class.
- **Runtime checkpoint:** location, simulation tier, needs, current activity, last world tick and checkpoint version.
- **Inventory/economy:** separate server-owned tables and transaction procedures only after stock provenance, item conservation and NOVARA accounting are specified.
- **Major-NPC story state:** authored arc flags and player relationship context; never allow dialogue output to write these directly.

## Security requirements before any migration

- Inspect the existing migration SQL and RPC/function access model first.
- Use a private/non-exposed schema for authoritative NPC state where practical; expose only narrow server-mediated operations.
- Keep RLS enabled and define policies based on the actual service/player access model, not a generic authenticated-user policy.
- Do not grant direct client writes to NPC inventory, memories, relationships, story flags, world clock, event ledger or economy.
- Do not put service-role credentials in Unreal/Android clients.
- Require idempotency keys, unique constraints, bounded payloads, append-only audit events and atomic server-side trade commits.
- Ensure player-visible dialogue context cannot expose private NPC memories or other players' private game data.
- Do not run DDL against staging or production until a migration has been reviewed in Git and the owner explicitly approves the database change.

## Next implementation sequence

1. Inspect current SQL migrations and server RPCs to map the actual service-role-only write path and avoid duplicating existing ledgers.
2. Define an additive private NPC schema with stable UUID identities and indexes for realm/cell, household and nearby-NPC queries.
3. Write local migration files and static schema tests only; do not apply them to Supabase yet.
4. Build an offline deterministic population-manifest generator and validators; generate a small reviewed sample before targeting 90,000.
5. Implement event transitions and replay/idempotency tests before wiring Unreal NPC actors.
6. Test only on an isolated disposable staging branch if a database branch is approved and its cost is understood; never touch production player data.

## Explicit non-actions

No database object was created or changed. No player records, balances, farm data, referrals, wallet data, secrets or production systems were modified.
