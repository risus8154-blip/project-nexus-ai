# NEXUS Game Intelligence & Strategy Engine

## Purpose
A pre-play research and planning layer that compares progression routes before a game session. It converts traceable mechanics and observations into ranked estimates and scenario comparisons.

## Accepted evidence
- Official rules, public documentation, and documented APIs.
- Publicly released source code only where the license permits the intended analysis and reuse.
- Licensed datasets, public leaderboards/statistics where access and reuse are permitted.
- Public community guides and user-owned observations.

Public availability alone does not grant permission to copy, index, or reuse content. Private server source, private player records, hidden endpoints, leaked code, access-controlled resources, proprietary-client decompilation, and anti-cheat internals are out of scope.

## Analysis
1. Validate source identity, timestamps, license/terms, and evidence references.
2. Normalize documented mechanics: duration, XP, reward value, cost, risk, and publisher permission.
3. Aggregate permitted public observations with sample sizes and observed outcomes; correlation is not proof of causation.
4. Rank permitted activities by estimated XP/hour and reward/hour, adjusted for cost, risk, and confidence.
5. Compare multi-step progression scenarios before gameplay.
6. Keep estimates and low-confidence results clearly labeled; no outcome is guaranteed.

## Safety boundary
NEXUS is a strategy research tool, not a cheat engine. It must not recommend exploits, anti-cheat evasion, CAPTCHA/2FA bypass, rate-limit evasion, unauthorized gameplay automation, or hidden API access. No third-party game action is executed by the strategy engine. Read-only analysis does not imply permission to execute a plan.

For Splinterlands, current terms prohibit automated players in specified competitive modes and restrict third-party assistance during active battles. NEXUS therefore keeps its integration read-only and excludes active-battle analysis or advice. Re-check the publisher's current terms and exact game-mode rules before expanding any integration.

## Implemented on main
- Deterministic game-knowledge normalization and strategy ranking.
- Authenticated `nexus-game-strategy` Edge Function actions: `analyze`, `list`, and `research`.
- User-scoped strategy report storage and account-derived ownership.
- Games Center strategy UI.
- User-triggered official-source research for configured active registry entries.
- Official-source fetch protections: HTTPS/domain allowlist, no embedded credentials, redirect rejection, 8-second timeout, 256 KB response cap, text-only content types, and bounded excerpts.
- Official-source evidence records can be inserted into the strategy form; users must still validate and enter numeric mechanics. NEXUS does not infer XP/reward values from prose.

## Current source scope and limitations
The registered Splinterlands research scope is its official Terms of Service and public API documentation. This is not a general web crawler, not a private game-code reader, and not a player-history collector. No automatic background scraping is scheduled.

A public MIT-licensed Splinterlands JavaScript SDK has been identified as a possible future code-analysis source. It is a third-party client library, not the full proprietary game source and not yet integrated into NEXUS. Before any ingestion, verify the repository owner, exact license and notices, intended use, file allowlist, and publisher terms. Exclude authentication, credential storage, wallet, signing, transaction, battle submission, and gameplay-action modules. Any future code analysis must remain static/read-only and must not be used to automate play.

## Deployment and verification — 2026-12-04
- Supabase `nexus-game-strategy` Edge Function: ACTIVE version 2, platform JWT verification enabled.
- No new database migration was required for the official-source research action; the existing strategy report table and registry are used.
- PR #66 (official-source research feature) merged as `053025e6e6a1a8c74e878031bf3f6a5b0bb3c87b`.
- PR #67 (desktop/mobile live-browser assertion for the Research official sources control) passed frontend validation, self-improvement CI, and hosted desktop/mobile Chromium smoke test, then merged as `dee06e0f92650d60e5783133fb99a4002801e441`.
- The live browser smoke test confirms the hosted NEXUS page renders the official-source research control on desktop and mobile.
- A successful build or smoke test does not prove an authenticated user session. Signed-in research, strategy save/load, and multi-user browser isolation still require a real user-authenticated test.

## Remaining manual verification
The user must sign in to NEXUS, explicitly consent to the read-only game monitoring/research workflow, and submit a strategy report to verify the complete authenticated browser path. Do not request or collect passwords, API secrets, wallet keys, or signing credentials in chat.

## Refresh and audit
Before refreshing any evidence, re-check its publication date, terms, license, and game-mode scope. Preserve prior evidence snapshots so strategy changes remain auditable.

## Pinned third-party SDK static review
A narrow `code_review` action is being added for the public MIT-licensed `steem-monsters/splinterlands-js` SDK. It fetches only pinned Git blob IDs for the LICENSE, package metadata, and one card metadata file (`src/classes/card_details.js`). It verifies the Git blob IDs and MIT metadata before static analysis. The review rejects network, credential, wallet/signing, transaction, battle, and gameplay-action surfaces; source is never executed or stored.

The SDK is third-party client code, not the complete game client/server source and not an official publisher endorsement. Its current initial findings are limited to card rarity-level ceilings and ability-by-level metadata. These findings must be rechecked against current official documentation and must not be treated as live XP/reward or competitive battle advice.


## Pinned third-party SDK static review — deployment update
The authenticated `code_review` action is now implemented and deployed in Supabase Edge Function `nexus-game-strategy` version 3 (JWT verification enabled). It fetches only the three pinned Git blob snapshots for the MIT LICENSE, package metadata, and `src/classes/card_details.js`; it verifies each returned blob identity and checks both package metadata and license text before static analysis.

PR #69 merged as `78925b3789abbe356bb71e08978d975ce7f65c18`. Deno tests for the source allowlist and blocked code surfaces pass; full Edge Function type-check passes; frontend validation, self-improvement CI, and hosted desktop/mobile browser smoke test pass. The main-branch smoke test verified the new Games Center button is present in the live Cloudflare-hosted site.

The first analysis scope is limited to card metadata, rarity-based level ceilings, and ability-by-level metadata. The SDK is third-party MIT client code, not complete or official game source. It does not inspect account data, active battles, private histories, hidden endpoints, wallet/signing/transaction methods, or execute gameplay. Findings are static evidence only and must be cross-checked with current official game documentation.

A real signed-in invocation of `code_review` and account-specific save/load still requires a user-authenticated browser session; this has not been claimed as tested.
