# NOVARA guarded Worker load harness

This harness is an opt-in **test tool**, not a capacity certification. It sends traffic only when explicitly run by an operator.

## Safety defaults

- Default target is `http://127.0.0.1:8787`.
- Production hostnames (including `workers.dev` and the NOVARA production Worker) are hard-blocked.
- Non-local targets are blocked unless the hostname contains `staging` or `preview` and `NOVARA_LOAD_ALLOW_STAGING=true`.
- GET is the default. POST is blocked unless `NOVARA_LOAD_ALLOW_MUTATIONS=true` is explicitly set.
- No player fixtures are created, no migrations are applied, and no cleanup is attempted by this script.
- The default path is `/api/health`; use a local mock or a deliberately selected low-impact endpoint first. The NOVARA health route calls both primary and audit data services, so do not use it as a high-frequency heartbeat against shared Staging.

## Local smoke run

Install k6 separately, start a local Worker or mock endpoint on port 8787, then run:

```bash
k6 run scripts/novara-worker-load.k6.js
```

## Controlled Staging run

Only after a separate approval for the exact Staging project, route, synthetic identity, write behavior, maximum VUs, duration, and cleanup plan:

```bash
NOVARA_LOAD_TARGET=https://<approved-staging-worker-host> \\\
NOVARA_LOAD_ALLOW_STAGING=true \\\
NOVARA_LOAD_PATH=/api/<approved-route> \\\
NOVARA_LOAD_VUS=10 NOVARA_LOAD_DURATION=30s \\\
k6 run scripts/novara-worker-load.k6.js
```

For a write route, an operator must additionally set `NOVARA_LOAD_ALLOW_MUTATIONS=true`, provide a dedicated synthetic bearer token and JSON body, and verify the fixture lifecycle separately. Do not use a real player's token or data.

## Ramp policy

Start with 1–10 VUs locally. For shared Staging, start at 1–10 VUs and short duration; inspect Worker errors, Postgres CPU/IO, lock waits, pool wait, transaction latency, and audit traffic before increasing. Do not jump directly to 100k VUs. Suggested later gates are 100 → 1k → 10k → 50k → 100k VUs, each requiring explicit capacity approval and a clean prior-stage report. A single k6 process may itself become the bottleneck at high VU counts; use distributed generators and coordinate a vendor-approved test window for larger stages.

The thresholds in the script are starter guardrails, not agreed production SLOs. Record endpoint mix, request rate, p50/p95/p99, error rate, DB time, retries, and resource saturation with every report.
