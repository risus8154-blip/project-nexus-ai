# NOVARA NPC Persistence: Supabase Staging Assessment and Safe Integration Design

Status: design-only; no database changes have been applied.

## 1. Scope and safety boundary

This document records a read-only inspection of the connected Supabase project named **NOVARA-STAGING** (project ref `hzritlnejleigokmrimy`, region `ap-southeast-1`) on 2026-12-31.

The connected accounts also expose separate projects named `NOVARA-PRODUCTION` and `NOVARA-AUDIT-PRODUCTION`. Neither was queried or modified during this inspection. This work did not execute DDL, migrations, data writes, RPCs, deployments, key changes, or player/economy operations.

The existing pure TypeScript coordinator remains the domain planner. It must not gain direct client-side database access. A future server-side adapter must commit the complete NPC write set in one database transaction.

## 2. Observed staging database facts

- The staging project is `ACTIVE_HEALTHY`, running PostgreSQL 17.12.
- The database contains 84 tables across `auth`, `vault`, `storage`, `realtime`, `supabase_migrations`, and `public`.
- There are 42 tables in `public`; no table name matched NPC, inhabitant, population, life-event, memory, or settlement concepts.
- The existing public game schema contains player, farm, inventory, market, token-ledger, and audit tables. These are established game systems and must not be repurposed for NPC state.
- All 42 public tables have RLS enabled. The Supabase security advisor reported 42 `rls_enabled_no_policy` informational findings. The read-only grants query found no `anon` or `authenticated` table grants; only a small set of tables showed explicit `service_role` grants.
- This is consistent with a server-only access pattern, but it is not proof of every API, function, or role privilege. Keep the existing no-public-client-access posture; do not add broad policies merely to silence the advisor.
- Staging has a substantial migration history through `20261220053254 novara_farming_world_layout_cloud_sync`. The NPC system is not represented in that migration history.

The RLS finding is a review item, not authorization to change policies. Before any future table grant, inspect the exact role grants, Data API exposure configuration, function privileges, and the deployed Worker secret bindings.

## 3. Recommended persistence boundary

Keep the domain planner pure and place the persistence adapter behind an authenticated Cloudflare Worker service boundary. The browser, Telegram Mini App, and Unreal client must never receive the Supabase service-role key or call NPC persistence tables directly.

Recommended request path:

1. Verify the existing NOVARA server session and derive the caller identity from the verified session; never trust a player/NPC owner ID supplied by the client.
2. Load only the NPC snapshots required for the proposed event and their current aggregate versions.
3. Run `planNpcLifeEventAtomicWrite` in the trusted server runtime.
4. Submit the entire write set to one PostgreSQL transaction entry point.
5. The transaction checks every expected version, checks event/idempotency uniqueness, writes every projection and outbox record, and increments versions.
6. Return success only after the database transaction commits. On conflict, reload authoritative snapshots and re-plan; never partially retry individual writes.

Use a single transactional database function or a single server-side SQL transaction. Do not split participant memories, family bonds, social edges, and outbox records into separate REST requests.

## 4. Proposed additive NPC tables

These are a design proposal only; no tables or migrations have been created.

| Table | Purpose | Important constraints |
|---|---|---|
| `novara_npc_population` | Stable identity and canonical/procedural profile for each NPC | Primary key `npc_id`; unique generation identity; origin enum/check; bounded profile JSON; profile version |
| `novara_npc_life_events` | Append-only authoritative event journal | Unique `event_id`; unique `idempotency_key`; positive world tick; immutable event payload; bounded JSON |
| `novara_npc_event_participants` | Participants and per-participant roles for each event | Unique (`event_id`, `npc_id`); FK to event and population |
| `novara_npc_memories` | NPC-owned memories derived from accepted events | Unique (`npc_id`, `event_id`, `memory_kind`); explicit visibility; source event FK; bounded memory payload |
| `novara_npc_family_bonds` | Versioned family/partnership edges | Stable bond ID; reciprocal/role constraints; source event FK; no inferred guardianship |
| `novara_npc_social_edges` | Directional trust, respect, affection, fear, debt and relationship type | Unique (`from_npc_id`, `to_npc_id`, `relationship_type`); bounded metrics; source evidence |
| `novara_npc_aggregate_versions` | Optimistic concurrency versions for NPC, family, social, employment, business and settlement aggregates | Primary key (`aggregate_type`, `aggregate_id`); nonnegative monotonic version |
| `novara_npc_event_outbox` | Transactional handoff to employment, business and settlement owners | Unique (`event_id`, `target_aggregate_type`, `target_aggregate_id`); retry state; bounded payload |
| `novara_npc_simulation_checkpoints` | Versioned regional/settlement simulation checkpoints | Primary key (`scope_type`, `scope_id`); world tick; checkpoint schema version; bounded payload |

Avoid one giant JSON row per NPC for all mutable life state. Keep identity/profile, append-only events, owner-scoped memories, relationship edges, versions, outbox, and coarse simulation checkpoints separately addressable. Index for the access patterns actually used (settlement + NPC ID, participant + world tick, NPC memory recency, pending outbox, and checkpoint scope); validate indexes with measured query plans before adding more.

## 5. Atomic transaction contract

The eventual transaction entry point must accept a validated, bounded write-set and perform all of the following atomically:

- Lock or compare-and-swap every expected aggregate version, including every participant NPC, family, social, and any employment/business/settlement aggregate.
- Reject missing, stale, negative, or duplicate versions.
- Insert the canonical life event and participant rows using unique event and idempotency constraints.
- Insert every participant's private memory derived from that event.
- Apply family and social projections with source-event references.
- Insert all required domain outbox rows.
- Increment all affected aggregate versions.
- Commit all changes together or roll back all changes.

The operation must be idempotent under retries. A duplicate key is a duplicate result, not a second event. A version mismatch returns a conflict so the caller reloads and re-plans. Never mark an outbox item delivered in the same transaction that merely queues it.

For outbox consumers, use at-least-once delivery with an idempotent consumer keyed by outbox ID/event ID. Consumer effects belong to their owning domain service and must have their own transaction and version checks.

## 6. Supabase access and RLS plan

The existing staging schema is server-only in its current observed grant posture. Preserve that principle:

- Keep NPC tables out of direct browser, Telegram Mini App, and Unreal client access.
- Enable RLS on every new table.
- Do not add `anon` or `authenticated` grants or policies for NPC persistence.
- If the Worker continues to use the Supabase Data API, explicitly grant only the minimum required privileges to the server role after checking the project's Data API exposure settings. Supabase's current default for new public tables is not to expose them automatically.
- Revoke function execution from `PUBLIC`, `anon`, and `authenticated` and grant it only to the intended server role.
- Prefer an invoker-rights transaction function with narrowly granted table/function privileges. Do not introduce `SECURITY DEFINER` as a permission workaround.
- Never place service-role credentials in browser bundles, mobile builds, logs, PR text, or source control.
- Do not add blanket `auth.uid()` policies: NOVARA's current identity path is a verified Telegram-backed server session, not necessarily a Supabase Auth user identity.

Before implementation, inspect the current Worker-to-Supabase request helper and secret bindings, then verify whether the transaction can be called through the existing backend safely. If not, use a private server-side connection path rather than exposing NPC tables to clients.

## 7. Population and simulation scaling

- Keep the 900 authored major-NPC layer distinct from the 89,100 individually generated population records.
- Do not seed all 90,000 NPCs until generation manifests, stable IDs, content validation, memory retention, and rollback/reconciliation have been reviewed.
- Do not render or tick 90,000 full actors at once. Persist full identity and important events; use near-player detailed simulation and deterministic region/settlement checkpoints for distant populations.
- Store durable life events and high-value memories; derive routine schedule/need changes from deterministic ticks and periodic checkpoints rather than writing every small state change every frame.
- Partition/index by settlement or region only after real query volume and storage measurements justify it.

## 8. Required gates before a staging migration

1. Review the current Worker Supabase client helper, environment bindings, and route authorization.
2. Produce exact SQL migrations with constraints, indexes, RLS, grants, function privileges, and rollback notes.
3. Run migrations only on a disposable or isolated staging branch/database first; do not use production.
4. Add integration tests for concurrent marriage, duplicate retries, stale participant versions, outbox replay, partial-failure rollback, and memory privacy.
5. Verify with SQL that a transaction either writes every projection or none; inspect grants and RLS using both service and untrusted roles.
6. Run Supabase security/performance advisors and inspect query plans.
7. Obtain explicit approval before applying any migration to the connected NOVARA-STAGING project. Production remains a separate approval gate.

## 9. Current implementation status

- `npcLifeEventAtomicCoordinator.ts` is still a pure planner plus adapter interface.
- No Supabase persistence adapter has been implemented or connected.
- No NPC schema, RLS policy, grant, migration, seed, checkpoint, or outbox row has been created.
- No production or audit-production database has been queried or changed.
- Tests in the NPC branch are authored but were not run in this environment.
