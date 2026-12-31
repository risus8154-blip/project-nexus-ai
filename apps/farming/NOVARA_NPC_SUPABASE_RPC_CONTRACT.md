# NOVARA NPC Supabase RPC contract

Status: implementation contract only. The RPC functions described here do not yet exist in the connected database and no database migration has been applied.

## Worker integration

`worker/npc-life-event-persistence.js` is a server-only adapter around the existing Worker-owned `supabaseRpc` helper. It deliberately contains no Supabase key handling and must never be imported into browser code. The adapter makes two calls:

1. `novara_npc_get_life_event_snapshot` — read the authoritative snapshot for the event participants and relevant domain aggregates.
2. `novara_npc_commit_life_event` — submit the complete validated write set to one database transaction.

Do not add a public HTTP route that accepts arbitrary NPC snapshots or write sets from a player. The future orchestration entry point must create/validate event proposals in trusted server code, load snapshots through the server adapter, call the pure domain planner, then commit its output.

## RPC signatures

Expected PostgREST function signatures:

```sql
public.novara_npc_get_life_event_snapshot(
  p_event_type text,
  p_subject_npc_id text,
  p_related_npc_ids text[],
  p_world_tick bigint
) returns jsonb

public.novara_npc_commit_life_event(
  p_write_set jsonb
) returns jsonb
```

These signatures are a transport contract, not executable migration SQL. Implement both functions only after the schema, role privileges and SQL tests have been reviewed.

## Snapshot RPC response

Success:

```json
{
  "ok": true,
  "snapshot": {
    "aggregateVersions": {},
    "lifeHistoryByNpcId": {},
    "family": {},
    "social": {},
    "familyFacts": {}
  }
}
```

The function must:
- Validate event type, tick and participant count (1–8).
- Load only requested NPCs and relevant family/social/domain aggregates.
- Return the same TypeScript shape expected by `NpcLifeEventAggregateSnapshot`.
- Return no private memories for non-participants and no unrelated player data.
- Return a stable unavailable/invalid response without leaking SQL text.

## Commit RPC response

Success: `{"ok":true,"status":"committed"}`

Conflict: `{"ok":false,"code":"version_conflict"}`

Duplicate: `{"ok":false,"code":"duplicate_event"}`

Invalid: `{"ok":false,"code":"invalid_write_set"}`

The commit function must execute all writes in one PostgreSQL transaction and independently validate the write set. Never trust the TypeScript planner as the only integrity boundary.

## Required database transaction

1. Validate JSON structure, event vocabulary, participant IDs, event ID, idempotency key, tick, payload size and relationship bounds.
2. Verify all referenced NPCs exist and are eligible for the event.
3. Compare-and-swap every expected aggregate version. Lock affected version rows in a deterministic sorted order to reduce deadlocks.
4. Insert one immutable event row and participant rows under unique event/idempotency constraints.
5. Insert participant-owned memories with explicit visibility and source-event references.
6. Apply family and social projections with bounded metric values and source-event references.
7. Insert employment/business/settlement outbox rows with unique event-target keys.
8. Increment every changed aggregate version.
9. Return committed only after the transaction succeeds; any error rolls back every projection.

A retry of the same idempotency key must not duplicate memories, bonds, social edges or outbox records. A stale version must return a conflict so the caller reloads and re-plans; do not retry individual writes.

## Privileges and RLS

- Keep all NPC tables RLS-enabled.
- Do not grant direct table access to `anon` or `authenticated`.
- Revoke function execution from `PUBLIC`, `anon` and `authenticated`; grant only to the trusted Worker role after verifying the actual Data API exposure and role model.
- Prefer `SECURITY INVOKER`; do not use `SECURITY DEFINER` as a shortcut around RLS.
- If the Worker must use a service-role key, keep it in Worker secrets only and never expose it to web or Android clients.
- Validate every RPC argument server-side and keep database error details out of HTTP responses/logs.

## Current limitations

The RPCs are not deployed, so the adapter cannot persist or load live NPC state yet. It is not wired to a route and cannot be invoked by players. The TypeScript coordinator remains the authoritative pure planner. Database schema creation, RLS/grants, function deployment, staging integration tests and population seeding remain separate gated tasks.
