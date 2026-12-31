# NOVARA NPC Business Operations

## Employment and shifts
NPCs can receive versioned employment contracts with a business, role, wage per shift, shift duration, pay-period rules and active dates. Shift completion is recorded as evidence and is not inferred from a schedule alone.

## Payroll safety
Payroll quotes are calculated only from completed shifts. A quote is a liability proposal, not a payment. Future settlement must verify the business treasury is funded, worker and contract versions are current, shift evidence is unique, period has not already been paid, and an idempotency key is unused. The debit from the business treasury and credit to the NPC must commit atomically. If funds are unavailable, wages remain unpaid; NOVARA is never minted.

## Supplier orders
Supplier orders validate the buyer business, NPC supplier, item, quantity, integer unit price, total, expiry and expected version. Acceptance is a proposal only; it does not reserve stock, transfer goods or pay NOVARA. Delivery settlement must verify supplier inventory, buyer capacity, business treasury, both party permissions, contract/order versions and duplicate-delivery protection in one atomic server transaction.

## Integration gates
This is domain-only source and authored tests. It is not connected to Supabase, Workers, the live wallet, NPC schedule runner, Unreal UI or production inventory. Tests have not been executed in this environment. No database migration, player-data mutation, economy write or production deployment is included.
