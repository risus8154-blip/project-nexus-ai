# NOVARA Farming World — Master Crop & Fruit Catalogue

**Catalogue audit date:** 2026-12-14  
**Environment:** NOVARA-STAGING / feature branch only  
**Authority:** Client catalogue `apps/farming/src/game/crops.ts`, server RPC `novara_farm_action` / `novara_farm_fruit_action`, and Staging `novara_farm_crop_seasons(crop_id)`.

## Rules applying to every player

- XP level controls whether a crop/fruit is unlocked; it does **not** change its seed price.
- Seed prices and shop sell prices are fixed per item, regardless of player level.
- The early Farming base migration's starter price map is superseded by `20261213_novara_farming_complete_field_catalogue.sql`, which installs the complete fixed 23-crop server price/unlock maps. `tests/novara-farming-seed-catalogue-parity.test.mjs` checks every field crop and all six fruits against the client catalogue and rejects XP-level price multipliers.
- Field crops yield one inventory item per harvest. Harvesting itself does not directly mint NOVARA; players receive NOVARA only when a permitted sale settles.
- Field crop harvest requires watering and the full growth timer.
- Planting and watering award 1 XP each. Field harvest awards 2 XP for Carrot and 1 XP for every other field crop.
- Fruit Patch has 4 plots. Each planting yields 3–5 harvests; the configured first-harvest and regrowth timers are 1 hour 18 minutes. Fruit harvesting currently awards no XP in the server RPC.
- Fruit timing configuration is present in Staging but all six fruit rows are inactive. Fruit planting remains fail-closed until the economy audit approves activation.
- Seasons below are the server's current season allow-list. A crop can be bought/planted only in its listed seasons.

## Field crop catalogue — 23 crops

| Crop | Unlock level | Seed price (NOVARA) | Harvest sale price (NOVARA) | Growth time | Seasons | Harvest XP |
|---|---:|---:|---:|---:|---|---:|
| Sunflower | 1 | 0.01 | 0.02 | 1 min 18 sec | Spring, Summer | 1 |
| Potato | 1 | 0.10 | 0.14 | 6 min 30 sec | Summer, Autumn, Winter | 1 |
| Rhubarb | 1 | 0.15 | 0.24 | 13 min | Spring | 1 |
| Pumpkin | 2 | 0.20 | 0.40 | 39 min | Autumn | 1 |
| Zucchini | 2 | 0.20 | 0.40 | 39 min | Summer | 1 |
| Carrot | 2 | 0.50 | 0.80 | 1 hr 18 min | Spring, Autumn | 2 |
| Yam | 2 | 0.50 | 0.80 | 1 hr 18 min | Autumn | 1 |
| Cabbage | 3 | 1.00 | 1.50 | 2 hr 36 min | Spring, Winter | 1 |
| Broccoli | 3 | 1.00 | 1.50 | 2 hr 36 min | Autumn | 1 |
| Soybean | 3 | 1.50 | 2.30 | 3 hr 54 min | Spring, Autumn | 1 |
| Beetroot | 3 | 2.00 | 2.80 | 5 hr 12 min | Summer, Winter | 1 |
| Pepper | 3 | 2.00 | 3.00 | 5 hr 12 min | Summer | 1 |
| Cauliflower | 4 | 3.00 | 4.25 | 10 hr 24 min | Summer, Winter | 1 |
| Parsnip | 4 | 5.00 | 6.50 | 15 hr 36 min | Winter | 1 |
| Eggplant | 5 | 6.00 | 8.00 | 20 hr 48 min | Summer | 1 |
| Corn | 5 | 7.00 | 9.00 | 26 hr | Spring | 1 |
| Onion | 5 | 7.00 | 10.00 | 26 hr | Winter | 1 |
| Radish | 5 | 7.00 | 9.50 | 1 day 7 hr 12 min | Summer | 1 |
| Wheat | 5 | 5.00 | 7.00 | 1 day 7 hr 12 min | Spring, Summer, Autumn, Winter | 1 |
| Turnip | 6 | 5.00 | 8.00 | 1 day 7 hr 12 min | Winter | 1 |
| Kale | 7 | 7.00 | 10.00 | 1 day 22 hr 48 min | Spring, Winter | 1 |
| Artichoke | 8 | 7.00 | 12.00 | 1 day 22 hr 48 min | Autumn | 1 |
| Barley | 14 | 10.00 | 12.00 | 2 days 14 hr 24 min | Spring, Autumn | 1 |

## Fruit Patch catalogue — 6 fruits

| Fruit | Unlock level | Seed price (NOVARA) | Harvest sale price (NOVARA) | First harvest | Regrowth | Harvests per planting | Seasons |
|---|---:|---:|---:|---:|---:|---:|---|
| Tomato | 13 | 5 | 2.00 | 1 hr 18 min | 1 hr 18 min | 3–5 | Spring, Autumn |
| Lemon | 20 | 8 | 3.20 | 1 hr 18 min | 1 hr 18 min | 3–5 | Summer, Winter |
| Blueberry | 25 | 10 | 4.00 | 1 hr 18 min | 1 hr 18 min | 3–5 | Spring, Winter |
| Orange | 30 | 12 | 4.80 | 1 hr 18 min | 1 hr 18 min | 3–5 | Spring, Summer |
| Apple | 35 | 15 | 6.00 | 1 hr 18 min | 1 hr 18 min | 3–5 | Autumn, Winter |
| Banana | 40 | 18 | 7.20 | 1 hr 18 min | 1 hr 18 min | 3–5 | Summer, Autumn |

## 30% timer calculation

All 23 field-crop growth timers were increased from their previous values by exactly 30%. All current base durations multiply cleanly to whole seconds. Fruit timing uses the existing 3,600-second minimum baseline increased by 30% to 4,680 seconds for both first harvest and regrowth.

## Economy audit boundary

This catalogue is a consistency reference, not an approval to activate token rewards or fruit production. The daily direct-sale cap has no active configuration, fruit timing remains inactive, and no signed 24-hour maximum-net-earnings audit exists yet. Therefore no 45-day land-upgrade prices are certified or activated. Player-to-player market transfers are transfers, not new system-wide token issuance. Recalculate land recovery only after enforceable daily issuance/sale limits and a full 24-hour Staging simulation across levels and seasons.
