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
The pure analysis library and deterministic unit tests are implemented in this repository branch. This is a code-level foundation only: no universal crawler, proprietary game-code reader, player-history database, or production UI/worker integration is claimed. Those require supported data sources, terms review, privacy controls, and separate integration work.


## Data refresh guidance
Re-check the source's current publication date, terms, license, and game-mode scope before refreshing a knowledge record; preserve the previous evidence snapshot so strategy changes can be audited over time.
