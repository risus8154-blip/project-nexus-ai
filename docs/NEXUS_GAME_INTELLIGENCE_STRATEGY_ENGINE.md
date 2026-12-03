# NEXUS Game Intelligence & Strategy Engine

## Purpose
Build a pre-play research and planning layer that can compare progression routes before any game session. It turns traceable knowledge into ranked estimates, scenario comparisons, and a list of low-efficiency activities to review.

## Inputs and lawful sources
The engine accepts supplied, traceable records from:
- Official game rules, public documentation, and documented APIs.
- Publicly released source code where its license permits analysis and reuse.
- Licensed datasets and public leaderboards/statistics.
- Public community guides and user-owned gameplay observations.

It does not access private server source, private player records, hidden endpoints, stolen/leaked code, access-controlled resources, or anti-cheat internals. It does not decompile proprietary clients or evade technical restrictions. A source being publicly reachable does not automatically grant permission to copy or reuse it; source-code analysis must respect its license and applicable terms.

## Analysis
1. Normalize evidence and reject unknown, stale, future-dated, or untraceable sources.
2. Normalize documented mechanics such as action duration, XP, reward value, cost, risk, and whether the action is publisher-permitted.
3. Aggregate public player observations with sample sizes and observed success rates. Correlation is not treated as proof that a strategy caused success.
4. Rank permitted activities by estimated XP/hour and reward/hour, adjusted for cost, risk, and observed outcomes.
5. Compare user-defined multi-step scenarios before gameplay.
6. Label confidence low until there are enough traceable observations; estimates are not guarantees.

## Output
- Ranked progression candidates.
- Estimated XP/hour and reward/hour.
- Cost and risk indicators.
- Sample size and confidence.
- Unpermitted or unverified activities clearly blocked.
- Scenario totals for time, XP, rewards, and costs.
- Evidence and limitations accompanying every report.

## Safety boundary
This is a strategy research tool, not a cheat engine. It never recommends exploits, anti-cheat evasion, CAPTCHA/2FA bypass, rate-limit evasion, unauthorized automation, or hidden API access. Third-party gameplay automation remains separately gated by current publisher permission for the exact game mode and action. Read-only analysis and planning do not imply permission to execute a plan.

## Current implementation status
The deterministic analysis engine, tests, authenticated cloud endpoint, and Games Center UI are implemented in the feature branch. The cloud database table and Edge Function are now deployed to the linked Supabase project. The website UI is still pending PR merge and production deployment. No universal crawler, proprietary game-code reader, or private player-history source is claimed.


## Data refresh guidance
Re-check the source's current publication date, terms, license, and game-mode scope before refreshing a knowledge record; preserve the previous evidence snapshot so strategy changes can be audited over time.


## Cloud integration (feature branch)
The follow-up feature branch adds:
- An authenticated Edge Function endpoint at `nexus-game-strategy` with `analyze` and `list` actions.
- User identity is verified with `ctx.supabase.auth.getUser()`; the database row owner is always derived from that verified identity, never accepted from request JSON.
- Strategy reports are stored in `nexus_game_strategy_reports`, keyed by (user_id, game_slug). The proposed table has RLS enabled, no browser-role policies, and service-role-only grants; the endpoint filters every list by the verified user ID.
- The Games Center receives a strategy panel to submit traceable evidence and mechanics, analyze them, and load saved reports.
- The schema was also validated in disposable PostgreSQL CI and then applied to hosted Supabase as migration `20261203162723_nexus_game_strategy_reports`.

## Current limitations
This is the first cloud-backed analysis workflow, not yet an automatic game-source crawler. Users currently provide structured evidence and mechanics. The next safe step is a source-ingestion adapter for official public documentation and public/licensed datasets, with HTTPS host allowlists, bounded responses, freshness checks, source attribution, and per-game terms/license review. It will not access private server code, private player records, hidden endpoints, or bypass anti-bot controls.

## Deployment state
Supabase production: Edge Function `nexus-game-strategy` ACTIVE version 1 with platform JWT verification enabled; `nexus_game_strategy_reports` migration applied. The frontend remains on the feature branch until PR #64 is merged and the production Cloudflare build is verified. An authenticated end-to-end save/load using the user's own signed-in browser session remains unverified until the user signs in and submits a strategy report.


The cloud report API is intentionally separate from the existing discovery Cron: user-triggered analysis is authenticated and account-scoped, while public news discovery remains a separate read-only feed collector. No automatic crawler is scheduled by this change.
