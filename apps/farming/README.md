# NOVARA Farming prototype

Original NOVARA pixel-art farming module built with React, TypeScript, Vite and Phaser 3. It follows broad cozy-farming conventions without copying another game's code, art, maps, characters, branding or exact UI.

## Field crop catalogue (Staging)
All prices are NOVARA Tokens. Harvested crops go to storage; they do not mint tokens automatically. Players can sell to the fixed-price farm shop or list harvested produce on the player-to-player market.

| Crop | Unlock XP level | Seed cost | Grow time | Shop sell price |
|---|---:|---:|---:|---:|
| Sunflower | 1 | 0.01 | 1 minute | 0.02 |
| Potato | 1 | 0.10 | 5 minutes | 0.14 |
| Rhubarb | 1 | 0.15 | 10 minutes | 0.24 |
| Pumpkin | 2 | 0.20 | 30 minutes | 0.40 |
| Zucchini | 2 | 0.20 | 30 minutes | 0.40 |
| Carrot | 2 | 0.50 | 1 hour | 0.80 |
| Cabbage | 3 | 1.00 | 2 hours | 1.50 |
| Beetroot | 4 | 2.00 | 4 hours | 2.80 |
| Cauliflower | 4 | 3.00 | 8 hours | 4.25 |
| Parsnip | 5 | 5.00 | 12 hours | 6.50 |
| Radish | 5 | 7.00 | 24 hours | 9.50 |
| Wheat | 5 | 5.00 | 24 hours | 7.00 |

Values for the initial crop progression are based on publicly documented reference-game crop data. Some later/current seasonal crop data may differ; this first slice is the documented base progression, not a claim that every current reference-game item has been reproduced.

## Fruit Patch
- Tomato catalogue: unlock level 13, seed 5 NOVARA, first harvest after 2 hours, 2-hour replenishment, 3–5 harvests per plant, fixed shop value 2 NOVARA per fruit.
- Tomato is not accepted by ordinary field-plot planting or selling APIs.
- Dedicated Fruit Patch slots, repeated harvest state, seed purchasing and regrowth are not active yet.

## Progression and security
- Server enforces each field crop's XP unlock level, seed price, harvest timer and shop sale value.
- Harvest readiness is server-authoritative; browser clock is display-only.
- Signed Telegram identity, 18+ attestation, UUID idempotency and transaction locks.
- XP uses the slow server-authoritative curve and shared 25 XP UTC daily cap.
- Land upgrades require the matching XP level and NOVARA Token payment; purchases remain disabled until the 45-day recovery economy is fully configured.
- Player market trades transfer existing NOVARA Tokens; fixed shop sales pay from the capped NOVARA game pool.
- Farming remains an isolated draft feature branch/PR. Existing Mining, Ludo and Production remain unchanged.

## Still not implemented
- Full Fruit Patch and complete fruit list, repeated harvest/regrowth state.
- Greenhouse crops and seasonal calendar/weather.
- Gathering tools/resources, crafting recipes, animals, buildings, more land/plots, expanded NPC delivery variety, full daily/weekly systems.
- These must not be represented as live until implemented and tested.

## Verify
- `npm test`
- `npm run build`
