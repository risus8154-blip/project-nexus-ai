# NOVARA Staging load testing

## Safety model
- The k6 target is hard-coded to `https://novara-staging-mini-game.risus8154.workers.dev`.
- The workflow accepts only a VU ceiling (25, 50, 100, 200, or 300); it cannot accept a URL.
- Requests are read-only GETs to `/api/health` and `/api/public-stats` only.
- No Telegram authentication, mining, wallet, referral, Ludo, farming, or mutation endpoints are exercised.
- Progressive ladder: 10, 25, 50, 100, 150, 200, 250, 300 VUs, filtered to the selected cap. Each step ramps for 30 seconds and holds for 30 seconds, followed by a graceful ramp-down.
- Each VU sleeps one second between requests. This is a concurrency test, not a fixed-arrival-rate/RPS guarantee.
- Automatic early-abort thresholds: HTTP request failure rate >=2% or p95 latency >=4 seconds. These are protective tripwires, not a production SLO.
- GitHub Actions concurrency prevents overlapping runs of this workflow.

## How to run
1. Merge the workflow PR after reviewing it.
2. Open GitHub Actions -> **NOVARA Staging Progressive Load Test** -> **Run workflow**.
3. Start with 100 VUs. If the run remains healthy, repeat at 200, then 300.
4. Do not start another run while one is active. Do not run other heavy Staging tests at the same time.

## Interpreting results
Record completed VU ceiling, requests/sec, p50/p90/p95/p99/max latency, failed requests, checks, and whether the run aborted early. The highest completed stage is only the observed capacity for these two public read endpoints under this test profile. It is not a measure of authenticated game actions, database write capacity, total users, or 500k concurrent-user readiness.

## Stop immediately
Stop testing if Staging health becomes unavailable, error rate rises, latency trips the threshold, or unrelated Staging workflows/users are affected. Do not increase the cap beyond 300 without reviewing Cloudflare and Supabase limits and the preceding run's metrics.
