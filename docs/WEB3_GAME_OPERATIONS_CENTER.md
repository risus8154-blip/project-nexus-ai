# NEXUS Web3 Game Operations Center

## Purpose
Provide a dedicated workspace for Web3 / GameFi discovery, pre-registration and launch tracking, per-game progression notes, and readiness monitoring for explicitly permitted integrations.

## First version included in the website
- Dedicated **Web3 Games Center** navigation page.
- Browser-local game tracker with HTTPS URL validation, chain, stage, optional launch/deadline, reward notes, per-game manual status, strategy notes and per-game cover artwork.
- Game cover artwork is fetched from the official page's Open Graph / normalized metadata when available, with a direct HTTPS cover-image URL override and a designed fallback when no suitable image is published.
- Automatic cover lookup uses Microlink's free metadata endpoint, with a local daily request cap and graceful fallback when metadata is missing or the provider quota is exhausted. The provider documents a free tier with 25 requests per day and no credit card: https://microlink.io/metadata
- Cover URLs are stored in the browser tracker and included in the proposed user-owned cloud watchlist schema; cloud persistence remains unavailable until that draft schema is separately approved and deployed.
- Filters and counters for watchlist, pre-registration and manually marked playing games.
- Discovery links to GAMES.GG, JRPG, Magic Square Upcoming, and Ethereum.org Gaming.
- Read-only wallet state display using the existing NEXUS wallet connection flow; no transaction signing or key access.
- Explicit automation-readiness panel that reports zero active game automation connectors.

## Current limitations
- The game tracker stores data locally by default. A cloud-sync button is present in the feature branch and becomes usable only after the proposed user-owned database table and RLS policies are deployed.
- Discovery directories are links only. No complete global game feed, launch-date API, pre-registration feed, or source freshness monitor is wired in this release.
- There is no game-specific gameplay agent, 24×7 session runner, automatic sign-up/login, autonomous reward claim, or earnings optimizer connected.
- Manually marking a title as “Playing” is a user-maintained label, not proof that NEXUS is controlling the game.
- Wallet display is read-only. No seed phrase/private key is requested, stored, or used.

## Safety and compliance requirements
1. Only use official public APIs, SDKs, documented integrations, or automation explicitly permitted by the game/publisher.
2. Do not bypass CAPTCHA, anti-bot, anti-cheat, rate limits, region/age restrictions, or identity checks.
3. Do not mass-create accounts, fabricate engagement, farm rewards contrary to platform terms, or use multiple accounts to evade eligibility limits.
4. Keep wallet access least-privilege. Start with public address / balance reads. Any on-chain write, approval, claim, bridge, transfer, or paid action requires a separate explicit user confirmation and a clear transaction preview.
5. Never request, store, transmit, or expose seed phrases or private keys. Do not implement blind signing or unlimited token approvals.
6. Treat game rewards as uncertain: show eligibility, fees, lockups, withdrawal limits, token liquidity and source timestamps where available. Do not promise profit.

## Next implementation phases
1. Add source adapters for game directories and official publisher feeds; record source, observed-at time, canonical URL and verification status.
2. Add a Supabase schema for games, game events, user watchlists, strategy notes and permitted connector capabilities. Require RLS and isolated testing before any live migration.
3. Add a per-game capability registry (discovery-only, read-only, official API action, manual-only) and an allowlist of publishers that explicitly permit automation.
4. Add user-reviewed progression plans and time-budget / reward-risk comparisons. Recommendations must distinguish verified facts from estimates.
5. Only for permitted APIs: add bounded job scheduling with quotas, health checks, pause/kill switch, audit logs, and no wallet-signing capability.
6. Add cloud sync and per-game notifications after the schema and access policies are reviewed.

## Discovery starting points
- GAMES.GG: https://games.gg/
- JRPG directory: https://jrpg.com/games/
- Magic Square upcoming catalogue: https://magicsquare.io/store/upcoming
- Ethereum gaming ecosystem: https://ethereum.org/gaming/
