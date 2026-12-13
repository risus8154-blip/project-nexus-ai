# NOVARA Farming prototype

An isolated original pixel-art farming prototype built with React, TypeScript, Vite and Phaser 3. The visual direction is a warm, cheerful farming village with its own palette, layout and hand-drawn procedural scenery. It is inspired by the broad cozy-farming genre, not copied from any other game's assets, code, maps, branding or UI.

## Run locally
- Node.js 22+
- `npm install`
- `npm run dev`

## Build and test
- `npm run build`
- `npm test`

## Prototype controls
Select a garden bed, choose one of five seeds, plant, water, wait for the crop to mature, then harvest. Seed Market and Harvest Basket use local preview-only state. The scene includes subtle original ambient motion (butterflies, a bee and drifting clouds).

## Boundaries and next stages
- No production API, Supabase, Telegram identity, rewards ledger, mining, Ludo or referral calls are made.
- Local coins, inventory and XP are disposable demo state; they are not NOVARA points or rewards.
- Crop growth currently uses the browser clock for prototype interaction only. Production growth must use server timestamps and server-authoritative transactional APIs.
- The current scene is hand-drawn with Phaser primitives; authored character/crop spritesheets, frame animations and an LDtk map pipeline are still future work.
- Telegram SDK integration, server persistence, missions and farm expansion remain future work.
- Existing root project and Cloudflare Worker remain unchanged.
