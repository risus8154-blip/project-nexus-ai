# NOVARA Farming prototype

An isolated original pixel-art farming game module built with React, TypeScript, Vite and Phaser 3. It has its own cozy village art direction and hand-drawn scenery; no Sunflower Land assets, code, maps, branding or exact UI are copied.

## Run locally
- Node.js 22+
- `npm install`
- `npm run dev`

## Build and test
- `npm test`
- `npm run build`

The production build is emitted to the repository-root `/farming` directory, which is served by the existing Worker static-assets binding at `/farming/`. Generated output is ignored by Git and is built by the guarded Staging/Production release workflows.

## Prototype gameplay
- 4x4 farm with five crops: sunflower, wheat, potato, carrot and tomato. Every crop uses the same 24-second growth/harvest timer as sunflower; future fruit and harvestable crop types must use this shared duration too.
- Seed pouch, seed stall, planting, watering, timed growth, harvest basket, NOVARA Token balance and XP.
- Harvest is enabled only after a crop is fully grown and watered.
- Original animated farmer walk cycle, wandering chicken, butterflies, bee and drifting clouds.

## Identity and security
- Uses the existing NOVARA Telegram Web App `initData` -> `/api/session` -> short-lived in-memory session -> `/api/me` flow.
- Reuses the existing NOVARA player profile and 18+ attestation endpoint; it does not create a second identity system.
- No Telegram user ID or service-role key is trusted from the browser. No session token is written to localStorage.
- Local development may run in clearly marked preview mode. Non-development builds require a valid Telegram Web App session.
- Existing Worker API verifies Telegram initData and profile eligibility server-side.

## Not production gameplay yet
- The displayed NOVARA Token balance, seeds, inventory, XP and plot state are still disposable client-side prototype state. They are not durable NOVARA balances or rewards yet.
- Crop timers still use the browser clock. Production growth must use server timestamps and server-authoritative transactional APIs.
- Farming Supabase tables/RPCs, durable token ledger, server-authoritative token issuance/spending, player-to-player item marketplace, atomic trades, durable saving, rate limits, anti-replay/idempotency for farm actions, animal/building progression, missions, crafting and map expansion are not implemented yet.
- Existing root Mini App, Mining, Ludo, referral system, Worker APIs and production database schema remain unchanged by this prototype branch.
- This PR is a draft and is not merged or deployed.

## NOVARA visual and economy direction
- Original cozy pixel-art farming presentation: sunny sky, lush green fields, warm timber, cottage details, friendly wildlife and animated ambient life. It is inspired by the broad cozy-farming genre, not a copy of Sunflower Land assets, maps, branding or exact UI.
- NOVARA Token is the only intended in-game currency. No separate farm coins, gold or secondary currency should be introduced. The current client-side amount is a visual prototype only; do not treat it as a real player balance.
- The future player market must exchange existing player-owned items for NOVARA Tokens using server-authoritative, atomic transactions. No blockchain, cash-out, external transfer or real-money settlement.
