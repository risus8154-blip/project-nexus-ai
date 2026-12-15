# NOVARA Staging test safety gate

Status: **PREPARATION ONLY — no live write test is authorized by this document.**

## Staging target and current baseline

- Supabase project: `hzritlnejleigokmrimy` (`NOVARA-STAGING`)
- Region: `ap-southeast-1`
- Database: PostgreSQL 17
- Last read-only project status check: `ACTIVE_HEALTHY`
- This is a shared, non-empty Staging database, not a disposable test database.
- Read-only table inventory observed existing player, points-ledger, referral, challenge, and audit records. Do not assume any player or ledger table is empty.
- At the latest economy audit, daily reward schedules, land-economy configs, and daily sale-cap configs were empty/inactive. Fruit timing rows existed but were inactive.
- Existing migration history contains historical duplicate migration names and Ludo retirement history. Never replay a migration merely to repair history or use a guessed SQL source.

## Gate 0 — mandatory before any live Staging test

1. Confirm the exact Staging Worker hostname and prove it is not the Production Worker hostname. Do not infer a hostname from a branch name.
2. Confirm the Worker preview configuration points both primary and audit URLs to the approved Staging project. Do not use Production secrets or Production database URLs.
3. Freeze the test contract: route, HTTP method, request schema, expected response, max VUs, duration, request rate, synthetic account ID, expected rows, and cleanup SQL.
4. Confirm the route's complete call graph and all database side effects, including audit events, idempotency records, rate-limit counters, token/XP/ledger writes, and external API calls.
5. Establish a read-only baseline for the exact fixture identity and affected tables. Record counts and key values without exporting player personal data.
6. Verify the test identity is synthetic, uniquely reserved, and cannot collide with a real Telegram account. Never use a real player's Telegram ID, session token, wallet, or referral code.
7. Verify an independent cleanup procedure against a disposable copy first. Cleanup must target only the exact synthetic fixture IDs and must not use broad date-, status-, or table-wide deletes.
8. Obtain separate explicit user approval for the exact write test and its cleanup plan. A general “continue” instruction is not approval for database writes or load against shared Staging.

## Gate 1 — safe read-only Worker integration

- Start with a local Worker + local mock; no network dependency.
- For shared Staging, first use only a confirmed low-impact read-only route and 1 VU for a short run.
- Do not use `/api/health` as a high-frequency heartbeat: it calls both primary and audit data services.
- Verify response schema, auth failure behavior, CORS, cache headers, and latency.
- Stop immediately on unexpected writes, 5xx spikes, database saturation, lock waits, or any response containing unexpected player data.

## Gate 2 — isolated synthetic write test (not yet approved)

Preferred environment: a disposable Supabase project/database isolated from the shared Staging dataset. Do not create a Supabase branch without cost review/approval; branch creation may incur charges.

If an isolated environment is unavailable, do not run write tests against shared Staging until the user approves the exact synthetic fixture and cleanup plan.

Before running:
- Use one reserved synthetic identity and one run-specific correlation/idempotency namespace.
- Record pre-test counts and fixture keys for every affected table.
- Ensure token issuance, referral payouts, daily reward schedules, sale caps, land prices, and prize-pool accounting remain disabled or are explicitly excluded.
- Set a strict request ceiling and a short duration. No ramp-up or concurrency escalation in this gate.
- Capture only aggregate status, timing, and counts; redact credentials, Telegram IDs, tokens, and payload PII.

After running:
- Stop traffic before cleanup.
- Re-read the exact affected rows and compare against the baseline.
- Clean up only the run-specific synthetic rows using a reviewed dependency-aware order.
- Re-read all affected tables and prove the pre-test baseline is restored, except for explicitly retained non-sensitive test evidence.
- If cleanup is incomplete or ambiguous, stop and report; never broaden deletion to “make counts match”.

## Gate 3 — controlled load

- Not allowed until Gate 0–2 pass and the user separately approves a named target, route, VU ceiling, duration, and time window.
- Start at 1–10 VUs, then evaluate before any increase.
- Monitor Worker errors/CPU, Postgres CPU/IO, connection/pool wait, lock waits, transaction latency, retries, audit write volume, and egress.
- Do not infer support for 1M DAU or 500k concurrent users from local k6, a SQL concurrency model, or a short Staging run.
- Large tests require distributed generators and a capacity-approved window; one k6 runner may itself be the bottleneck.

## Stop conditions

Stop immediately for any production hostname/credential, real-player identity, unexpected token/XP/wallet/ledger change, unexplained audit growth, unexpected migration, 5xx/error threshold breach, DB saturation, or uncertain cleanup.

## Current decision

**Ready for further local and read-only validation only.** Shared-Staging synthetic writes, cleanup, migrations, and load testing remain blocked pending a separate exact approval. Production remains out of scope.
