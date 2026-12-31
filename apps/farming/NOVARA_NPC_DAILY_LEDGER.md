# NOVARA NPC Business Daily Ledger

This module adds a deterministic accounting boundary for NPC-owned businesses.

- Business events are typed and scoped to a business/reference ID.
- Day-close proposals derive revenue and operating costs only from posted ledger evidence.
- Version checks reject stale treasury snapshots; duplicate entry IDs and negative closing balances are rejected.
- A close is a proposal only. It does not post entries, debit/credit NOVARA, pay wages, deliver stock, or mutate a treasury.
- Only a future server-side atomic settlement service may commit a close after re-reading authoritative treasury, inventory, permissions, event status, idempotency keys and versions.

This is a domain foundation, not a live economy integration. No Supabase schema, player wallet, production data, or deployed Worker is changed.
