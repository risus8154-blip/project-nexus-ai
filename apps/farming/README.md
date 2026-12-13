# NOVARA Farming prototype

An isolated React + TypeScript + Phaser 3 prototype. It is intentionally separate from the existing NOVARA Mini App entry point and Worker.

## Run locally
- Node.js 22+
- `npm install`
- `npm run dev`

## Build and test
- `npm run build`
- `npm test`

## Prototype controls
Tap a soil plot, choose one of five seeds, plant, water, wait for the crop to mature, then harvest. The seed shop and harvest bag use local preview-only state.

## Important boundaries
- No production API, Supabase, reward ledger, Telegram identity, mining, Ludo or referral calls are made.
- Local prototype coins, inventory and XP are disposable demonstration state; they are not NOVARA points or rewards.
- Crop timers in this prototype use the browser clock for interaction testing only. Production crop growth must use server timestamps and server-authoritative transactional APIs.
- The existing root project and Cloudflare Worker remain unchanged.

## Architecture notes
Phaser owns the world rendering and plot interaction. React owns the tool panels and local preview state. `EventBus` is the bridge between the two. This follows the high-level separation demonstrated by the Phaser React TypeScript template without copying its source or importing its assets.

LDtk and LibreSprite are content-authoring tools, not runtime dependencies. Add them when the custom map and original spritesheet pipeline is ready.
