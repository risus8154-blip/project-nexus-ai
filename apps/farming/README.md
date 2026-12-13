# NOVARA Farming prototype

Original NOVARA pixel-art farming module built with React, TypeScript, Vite and Phaser 3. It follows broad cozy-farming conventions without copying another game's code, art, maps, characters, branding or exact UI.

## Current crop reference alignment
- Field crop entries currently implemented in the prototype: Sunflower (60 seconds), Potato (5 minutes), Carrot (1 hour), Wheat (24 hours).
- Tomato is classified as a Fruit Patch plant (2 hours initial growth, level 13) in the reference catalogue; dedicated Fruit Patch plots and repeat-harvest/regrowth mechanics are not yet implemented.
- Base reference seed prices and fixed shop sell values are stored in `src/game/crops.ts`. NOVARA uses NOVARA Tokens only; no separate Farm Coin is introduced.
- Crop growth readiness is checked by the server. The browser timer is display-only.

## Progression and security
- Farming remains an isolated draft feature branch/PR. Existing Mining, Ludo and Production remain unchanged.
- The game reuses NOVARA Telegram session/profile and 18+ attestation.
- Server actions are tied to signed Telegram identity, idempotency keys and server-side eligibility.
- XP uses the slow server-authoritative curve and 25 XP UTC daily cap.
- Land upgrades require the matching XP level and NOVARA Token payment; purchase stays disabled until the 45-day recovery economy is fully configured.
- Full crop catalogue, fruit patches, greenhouse, gathering, crafting, animals, buildings, expanded land, NPC delivery variety and daily/weekly loops are planned in staged implementation and must not be represented as live until built and tested.

## Verify
- `npm test`
- `npm run build`
