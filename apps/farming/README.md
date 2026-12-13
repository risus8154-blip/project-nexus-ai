# NOVARA Farming prototype

Original NOVARA pixel-art farming module built with React, TypeScript, Vite and Phaser 3. It uses broad cozy-farming conventions without copying another game's code, art, maps, characters, branding or exact UI.

## Field crop catalogue (Staging)

All costs and fixed shop values are NOVARA Tokens. Harvested crops go to storage; harvesting does not mint tokens. Players can sell to the fixed-price farm shop or list produce on the player-to-player NOVARA market.

| Crop | Unlock XP level | Seed cost | Grow time | Shop sell price |
|---|---:|---:|---:|---:|
| Sunflower | 1 | 0.01 | 1 minute | 0.02 |
| Potato | 1 | 0.10 | 5 minutes | 0.14 |
| Rhubarb | 1 | 0.15 | 10 minutes | 0.24 |
| Pumpkin | 2 | 0.20 | 30 minutes | 0.40 |
| Zucchini | 2 | 0.20 | 30 minutes | 0.40 |
| Carrot | 2 | 0.50 | 1 hour | 0.80 |
| Yam | 2 | 0.50 | 1 hour | 0.80 |
| Cabbage | 3 | 1.00 | 2 hours | 1.50 |
| Broccoli | 3 | 1.00 | 2 hours | 1.50 |
| Soybean | 3 | 1.50 | 3 hours | 2.30 |
| Beetroot | 3 | 2.00 | 4 hours | 2.80 |
| Pepper | 3 | 2.00 | 4 hours | 3.00 |
| Cauliflower | 4 | 3.00 | 8 hours | 4.25 |
| Parsnip | 4 | 5.00 | 12 hours | 6.50 |
| Eggplant | 5 | 6.00 | 16 hours | 8.00 |
| Corn | 5 | 7.00 | 20 hours | 9.00 |
| Onion | 5 | 7.00 | 20 hours | 10.00 |
| Radish | 5 | 7.00 | 24 hours | 9.50 |
| Wheat | 5 | 5.00 | 24 hours | 7.00 |
| Turnip | 6 | 5.00 | 24 hours | 8.00 |
| Kale | 7 | 7.00 | 36 hours | 10.00 |
| Artichoke | 8 | 7.00 | 36 hours | 12.00 |
| Barley | 14 | 10.00 | 48 hours | 12.00 |

These are the documented base crop values used for the initial field progression. Prices are denominated in NOVARA Tokens, not a second coin. Seasonal availability, live seed-shop stock caps/restocking and crop boosts are the next implementation phase. Retired Saltwort and the expired Crystal Leaf chapter crop are not enabled as ordinary crops.

## Live seasonal calendar (Staging)
- Four global seasons rotate Spring → Summer → Autumn → Winter, each lasting exactly seven days.
- NOVARA season clock is anchored to Monday 2026-12-07 00:00 UTC. The next rotation occurs every Monday at 00:00 UTC; all players share the same server-derived date/time.
- The current season, season day, server timestamp, next season and countdown are returned from the database state API and shown in the farm UI.
- The server checks both seed purchases and planting against the season allow-list. Changing a phone clock or timezone cannot bypass this check.
- Seeds already owned are retained when a season ends. Crops already planted continue growing and may be harvested after the season changes.
- Crop season windows follow the public reference crop-season guide, implemented with original NOVARA code. Seasonal weather/events and automatic stock-restocking are not included yet.

## Fruit Patch (catalogue only)
- Tomato: unlock level 13, seed cost 5, first growth 2 hours, base sale value 2, 3–5 harvests per plant.
- Tomato cannot be planted in an ordinary field plot. Dedicated Fruit Patch slots, replenishment and repeated harvest state are not active yet.
- Other fruit types and the full Fruit Patch system remain pending.

## Progression and security
- The server enforces field crop unlock levels, seed prices, individual growth timers, harvest yield and shop sale values.
- Harvest readiness is server-authoritative; browser clock is display-only.
- Signed Telegram identity, 18+ attestation, UUID idempotency and transaction locks.
- XP uses the slow server-authoritative curve and shared 25 XP UTC daily cap.
- Land upgrades require the matching XP level and NOVARA Token payment; purchases remain disabled until the 45-day recovery economy is fully configured.
- Player market trades transfer existing NOVARA Tokens; fixed shop sales pay from the capped NOVARA game pool.
- Farming remains an isolated draft feature branch/PR. Existing Mining, Ludo and Production remain unchanged.

## Still not implemented
- Full Fruit Patch, other fruit types, repeated harvest/regrowth state.
- Seasonal crop availability, seed-shop stock caps and UTC restocking.
- Retired/event crops, greenhouse crops and weather.
- Gathering tools/resources, crafting recipes, animals, buildings, more land/plots, expanded NPC delivery variety, full daily/weekly systems.
- These must not be represented as live until implemented and tested.

## Verify
- `npm test`
- `npm run build`
