# NOVARA NPC Businesses, Production and Trade Negotiation

## Domain batch
- NPC-owned business records identify an owner, settlement, shop type, open state, version and per-item stock/buy capacity/prices.
- Player-facing quote generation validates stock or buy capacity and computes integer NOVARA totals. Quotes are read-only, time-bounded and tied to a business version.
- Production recipe validation checks inputs/outputs, skill and duration shape. It does not consume inputs, create outputs, reserve stock or pay wages.
- NPC-to-NPC trade supports version-checked counter-offers and acceptance proposals with expiry. Negotiation does not settle assets.

## Required authoritative integration
A server transaction must re-read current business and inventory versions, validate permissions, stock, capacity, NOVARA balance, price limits, quote expiry, idempotency key and concurrency under an atomic transaction before any transfer. Client quote values are display-only. NPC-to-NPC trades require the same escrow/settlement controls and cannot create NOVARA or items.

## Production and payroll
A future production scheduler must reserve ingredients atomically, persist a versioned order, advance deterministic work, and commit outputs only after completion and recipe revalidation. Wages are liabilities/quotes until an approved payroll transaction debits a funded business treasury and credits the worker. No implicit currency creation.

## Scope and validation
These modules are pure domain scaffolding and authored tests. They are not connected to Supabase, Cloudflare, Unreal, live inventories or wallet services. Tests were not executed in this change batch. No production deployment, migration, player-data change, balance change, secret change or PR merge is included.
