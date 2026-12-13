# NOVARA Farming prototype

Original NOVARA pixel-art farming module built with React, TypeScript, Vite and Phaser 3. It follows broad cozy-farming conventions without copying another game's code, art, maps, characters, branding or exact UI.

## Implemented crop slice (Staging)
- Four field crops: Sunflower, Potato, Carrot and Wheat.
- Base growth times: 1 minute, 5 minutes, 1 hour and 24 hours respectively.
- Base seed costs: 0.01, 0.10, 0.50 and 5 NOVARA Tokens respectively.
- Fixed shop sale values: 0.02, 0.14, 0.80 and 7 NOVARA Tokens per harvested item respectively.
- Harvest adds produce to storage; it does not automatically mint tokens. Selling to the fixed-price farm shop consumes stored produce and credits the capped NOVARA game pool.
- Tomato is catalogued as a level-13 Fruit Patch plant (5 seed tokens, 2-hour initial growth, 2-token sale value, 3–5 harvests per plant), but Fruit Patch planting/replenishment is not yet active.
- Growth readiness, seed prices, harvest yield and shop sale payouts are server-authoritative. The browser clock is display-only.

## Progression and security
- Farming remains an isolated draft feature branch/PR. Existing Mining, Ludo and Production remain unchanged.
- Reuses NOVARA Telegram session/profile and 18+ attestation.
- Server actions use signed Telegram identity, UUID idempotency keys, transaction locks and server-side eligibility.
- XP uses the slow server-authoritative curve and shared 25 XP UTC daily cap.
- Land upgrades require the matching XP level and NOVARA Token payment; purchases remain disabled until the 45-day recovery economy is fully configured.
- Player-to-player market trades transfer existing NOVARA Tokens; they are separate from fixed shop sales.

## Not implemented yet
- Remaining field crops and their unlock levels/seeds.
- Complete Fruit Patch with all fruit plants, multi-harvest regrowth timers and seasonal rules.
- Greenhouse crops and fruits.
- Gathering tools/resources, crafting recipes, animals, buildings, additional land/plots, NPC task variety, and expanded daily/weekly systems.
- These are staged roadmap items and must not be represented as live until implemented and tested.

## Verify
- `npm test`
- `npm run build`
