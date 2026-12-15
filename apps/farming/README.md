> **Clean-main extraction status (2026-12-15):** This branch currently contains only the Farming frontend and its assets. The main-branch NOVARA Worker does not yet implement the `/api/farming/*` endpoints, and the Farming SQL migration chain is not included. Therefore, the UI is a non-production preview and cannot yet authenticate or perform live Farming actions on this branch. Do not add a Mine launch link or deploy until the backend extraction and database migration gates are complete. Feature descriptions below document the reviewed prototype/source branch, not live functionality on this clean integration branch.

# NOVARA Farming prototype

Original NOVARA pixel-art farming module built with React, TypeScript, Vite and Phaser 3. It uses broad cozy-farming conventions without copying another game's code, art, maps, characters, branding or exact UI.

## External farming-game graphics/code review
The following public projects were reviewed as technical references. NOVARA does not import their source files, sprite sheets, maps, branding or proprietary presentation.

| Reference | Useful techniques reviewed | Reuse decision |
|---|---|---|
| [Seasons Gone](https://github.com/elliotfontaine/untitled-farming-sim) | Crop atlas frame selection, maturity/condition cues, animal idle/wander animation, resource-driven crop data | MIT code license is present. No third-party art was copied; asset provenance is separate. Concepts are independently implemented in Phaser. |
| [Godot Farming](https://github.com/dongyu-games/godot-farming) | Seven-frame crop growth, tile autotiling, harvest feedback and resource-driven crop definitions | Project code is GPL-3.0 and PNG art is CC BY-SA 4.0. No code or art imported; only broad techniques reviewed. |
| [Farmland](https://github.com/Adrigarsu/farmland) | Directional character/tool animation, layered world tiles, nature props and interiors | No project LICENSE file was found; the referenced Sprout Lands pack has separate distribution terms. No code or art imported. |
| [Fazenda Asclepio](https://github.com/marlon-agents/Fazenda-asclepio-) | Seasonal terrain/prop palettes, weather particles, ambient light, day/night mood, mobile touch UI | No repository LICENSE file was found during review. No code or assets imported; seasonal presentation was treated as a design reference only. |

The latest independently authored Phaser improvement adds a pulsing gold marker to visually mature crops. This cue never changes server-side harvest eligibility. Existing NOVARA seasonal tree palettes, drifting weather particles, ground dressing and night ambience are also original project implementations.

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

## Fruit Patch (Staging implementation)
- Four dedicated orchard beds, separate from the 16 field plots.
- Six fruits: Tomato (Lv 13, seed 5, sale 2), Lemon (Lv 20, seed 8, sale 3.2), Blueberry (Lv 25, seed 10, sale 4), Orange (Lv 30, seed 12, sale 4.8), Apple (Lv 35, seed 15, sale 6), Banana (Lv 40, seed 18, sale 7.2).
- Every fruit uses the shared 24-second first-growth and replenishment timer. Each planting is assigned 3–5 harvest cycles server-side; the player plants and waters once, then harvests repeatedly until the plant is exhausted.
- Fruit seed purchase and planting are restricted by the global server season and XP unlock level. Out-of-season planting is rejected even if the client clock is changed.
- Fruit seeds and harvested fruit use the existing NOVARA seed/inventory tables. Harvesting adds items only and does not mint NOVARA Tokens. Fixed-price shop sales and player-to-player market trades use the existing NOVARA token ledger.
- Fruit Patch actions are idempotent, session-bound, server-timed and isolated from the ordinary field plots.

## Gathering, tools and crafting (Staging implementation)
- Three gathering resources are supported: Wood (Axe), Stone (Pickaxe) and Fiber (Sickle).
- Tools are bought only with NOVARA Tokens: Axe 10, Pickaxe 12 (XP Level 2), Sickle 8 (XP Level 3). Each starts with 20 durability; one gathering trip consumes one durability. Repair restores up to 5 durability for 2 NOVARA Tokens.
- Each resource allows five server-counted gathering trips per UTC day. Yield is 1–2 Wood, 1–2 Stone, or 1–3 Fiber. Daily limits reset at 00:00 UTC.
- Gathering awards 1 XP per successful trip through the shared 25 XP/day cap; crafting awards 1 XP, or 2 XP for a Sturdy Crate. No token rewards are minted by gathering or crafting.
- Recipes: 3 Wood → 1 Plank; 3 Stone → 1 Stone Brick; 2 Fiber → 1 Rope; 4 Planks + 2 Rope → 1 Sturdy Crate (XP Level 10).
- Resources and crafted goods are held in the existing NOVARA inventory and can be listed on the player-to-player NOVARA market. They are not sold to the fixed-price shop in this first slice.
- Worker endpoints require a signed Telegram session; database actions are server-authoritative, UUID-idempotent, per-player transaction-locked, and service_role-only. Crafting validates all ingredients before consuming any, preventing partial inventory loss.
- No secondary currency is introduced. Tool purchase/repair debits the existing NOVARA Token ledger.

## Animal Yard (Staging implementation)
- Three original livestock types: Happy Hen (chicken, 25 NOVARA, XP Level 1), Cloud Sheep (75 NOVARA, XP Level 7), and Meadow Cow (100 NOVARA, XP Level 10). Each farm may own up to 10 animals.
- Feeding consumes farm-grown crops: chicken 1 Sunflower (available from Level 1), sheep 2 Wheat/Corn, cow 3 Wheat/Corn. For sheep and cows, Wheat is consumed first, then Corn.
- Each feeding starts a server-authoritative 24-hour production timer. The player must collect the product before feeding again.
- Product yields: one Egg per chicken cycle, one Milk per cow cycle, and one Wool per sheep cycle.
- Feeding and collection award 1 XP each through the shared 25 XP/day cap. Animal products are inventory items and can be traded on the NOVARA player market.
- Animal purchase debits NOVARA Tokens. Feeding consumes crops; there is no separate feed currency. Animal production never mints NOVARA Tokens.
- Signed Telegram identity, UUID idempotency, per-player transaction lock, server-side UTC timestamps, RLS-enabled animal table and service_role-only RPC access.
- Animal breeding: mature female + mature male of the same species, 50 NOVARA, seven-day baby maturation and seven-day parent cooldown. Baby animals cannot be fed or produce until mature.
- Animal health: mature livestock receive one deterministic daily health check; seasonal fever risk is about 1.5% per UTC day. Sick animals cannot feed or collect until treated with 1 Fiber and 50 NOVARA (25 with a Veterinary Clinic).
- Feed Mill: one batch consumes 2 Wheat + 1 Corn and produces 3 animal-feed bags. Feed bags can be fed to livestock or listed in the player market.
- Specialist buildings: Feed Mill, Veterinary Clinic, Poultry Coop, Dairy Shed and Wool Loft, each with three levels. Building XP gates are 12/25/40; NOVARA costs are 400/1,200/3,000. Poultry/Dairy/Wool buildings reduce their matching animal production cycle from 24h to 18h, 12h and 8h.
- Barn progression: five levels; each upgrade adds five animal spaces (10 to 30 total). Upgrade XP gates: 15, 25, 40, 60; NOVARA costs: 500, 1,500, 3,500, 7,000. Purchases are atomic and server-authoritative.
- Breeding and barn upgrades are UUID-idempotent, protected by per-player transaction locks, and do not mint NOVARA Tokens.

## Progression and security
- The server enforces field crop unlock levels, seed prices, individual growth timers, harvest yield and shop sale values.
- Harvest readiness is server-authoritative; browser clock is display-only.
- Signed Telegram identity, 18+ attestation, UUID idempotency and transaction locks.
- XP uses the slow server-authoritative curve and shared 25 XP UTC daily cap.
- Land upgrades require the matching XP level and NOVARA Token payment; purchases remain disabled until the 45-day recovery economy is fully configured.
- Player market trades transfer existing NOVARA Tokens; fixed shop sales pay from the capped NOVARA game pool.
- Farming remains an isolated draft feature branch/PR. Existing Mining and Production remain unchanged; retired multiplayer gameplay has been removed.

## Still not implemented
- Seed-shop stock caps and UTC restocking, fruit boosts and greenhouse systems.
- Seasonal crop availability, seed-shop stock caps and UTC restocking.
- Retired/event crops, greenhouse crops and weather.
- Animal sale, remaining buildings, more land/plots, expanded NPC delivery variety, and remaining full daily/weekly systems.
- These must not be represented as live until implemented and tested.

## Quality upgrade integrations (preview branch)

- Phaser 3 Rex UI is registered as a scene plugin and provides the in-canvas Meadowbrook label.
- A Kenney CC0 Tiny Farm tile is used as a low-opacity ground texture so the original NOVARA art remains visible.
- PathFinding.js computes an A* walking route for the roaming courier NPC; this is client-only visual behaviour.
- Howler.js plays original local plant, water and harvest sound effects after successful actions.
- LDtk authoring conventions and a defensive JSON entity reader are included; the existing Phaser scene stays active until a reviewed map export is available.
- Sunflower Land is a broad gameplay reference only because its repository has no reuse licence. Colyseus is documented as a future option but is not installed because it requires a separately hosted Node.js room server.

- Full repository and licensing decisions: `TOOLING_AND_ASSETS.md` and `THIRD_PARTY_NOTICES.md`.

## Verify
- `npm test`
- `npm run build`

## Crop visual growth and crop-specific silhouettes
- Field plots render nine presentation stages from a visible seed through a harvest-ready mature plant. The gameplay harvest clock remains separate and server-compatible; this visual progression never grants early harvest access.
- Mature field crops have distinct hand-drawn Phaser silhouettes for rhubarb stalks, beetroot bulbs, cauliflower heads, carrot/parsnip taproots, radish bulbs, potato clusters, yam tubers, turnips, vines, leafy crops, tall grains and sunflower heads.
- Visual details are original NOVARA artwork drawn with Phaser Graphics; no Sunflower Land sprite files are copied.
- These are in-scene graphics, not a standalone exported sprite atlas. Dedicated authored sprite sheets and directional character animation remain future art tasks.
- The Fruit Patch now renders six original orchard-tree vignettes with fruit-specific palettes for tomato, lemon, blueberry, orange, apple and banana. Their gentle canopy sway respects the reduced-motion preference; tree art remains presentation-only.

## Fishing (practice + server-authoritative integration)
- Meadowbrook includes a reward-free local timing practice loop and a separate signed-session live fishing interface.
- The live Worker route and database migration implement NOVARA-only rod/bait purchases, durability, server-generated bite windows, habitat fish selection, inventory and XP.
- Fish can be listed on the NOVARA Player Market; the UI includes fish selection, readable listing names and Harvest Basket counts.
- Live fishing and fish trading remain inactive until the reviewed SQL migrations are applied to the intended Supabase project and verified. Practice catches never grant inventory, XP or NOVARA Tokens.


## XP milestone skill tree (preview)
- A four-branch Farmer Skill Tree now visualizes the existing server XP gates for cultivation, livestock, gathering/crafting and exploration.
- Live milestones reflect systems already present in the prototype; roadmap milestones are explicitly marked and cannot be unlocked by XP.
- This is not a spendable skill-point system and does not grant items, XP or NOVARA Tokens. Skill points, active skill effects and further region/fishing unlocks remain future server-authoritative work.


## Farm Kitchen — cooking prototype
- Three server-authoritative recipes: Vegetable Stew (level 3), Orchard Fruit Salad (level 5), and Farmhouse Omelette (level 7).
- Ingredients are validated and deducted atomically in a Supabase RPC; cooked meals are added to farm inventory.
- Cooking grants no XP or NOVARA Tokens. The new SQL migration must be reviewed and applied to the intended Supabase project before the feature can work in production.


## Village NPC delivery board
- Daily server-generated orders are now presented as requests from six named village neighbours, with character identity, short dialogue, required goods and XP reward.
- The existing secure delivery-claim endpoint remains the only path that consumes inventory and awards XP. NPC presentation does not create extra orders or alter server rewards.

- Cooked meal inventory quantities are visible in the Harvest Basket; recipes are not yet player-market tradable.


## Meadowbrook village wayfinder
- Added a handcrafted wooden village signpost with Pond and Orchard directions, painted plaque details and a gently moving ribbon.
- The wayfinder is a cosmetic landmark only; it does not claim region travel, unlock locations or grant items, XP or NOVARA Tokens.


## Seasonal Meadowbrook landmark dressing
- Spring adds a colorful flower planter, Summer a produce basket, Autumn a pumpkin harvest crate, and Winter a small snowman.
- Props refresh when the server season changes and use the existing redraw cleanup lifecycle.
- These are visual details only: they do not add event quests, inventory, XP, NOVARA Tokens or crop-speed bonuses.


## Cloud Sheep Meadowbrook companion
- Meadowbrook now includes an original, hand-drawn Cloud Sheep with layered wool curls, a soft face, ear detail, gentle idle motion and periodic blinking.
- This is ambient scenery only; it does not create livestock ownership, consume feed, produce Wool, grant XP or mint NOVARA Tokens. The server-authoritative Animal Yard remains unchanged.


## NOVARA fishing field guide (preview)

- Added an original five-species catalogue covering Meadowbrook Pond, Riverside and Woodland Pools, with descriptive rarity and habitat notes.
- The catalogue is read-only presentation data for names, habitats and rarity notes; actual catch selection and rewards remain server-authoritative.
- A keyboard-accessible native disclosure keeps the guide compact on mobile.
- The catalogue is connected to the live fishing interface; catch selection and rewards remain server-authoritative.


## Server-authoritative fishing service (migration committed; database activation pending)
The fishing prototype now has a dedicated signed-session Worker route at `POST /api/farming/fishing` and a Supabase migration at `supabase/changes/20261214_novara_farming_fishing_service.sql`.

- Actions: inspect fishing state, purchase one rod (20 NOVARA), repair 10 durability (5 NOVARA), buy bait (1 NOVARA each, up to 20 per request), cast at Pond/River/Woodland Pools, and reel.
- The database owns bait consumption, rod durability, bite timestamps, catch windows, habitat-based fish selection, fish inventory and XP. The client cannot choose a fish, set a bite time, or award itself a catch.
- Cast windows are generated server-side; a cast consumes one bait and one rod durability. Reeling before the bite is rejected; reeling after the window expires or on an empty woodland pool yields no fish.
- Action UUIDs are stored in an isolated fishing idempotency table. A cross-account UUID collision is rejected.
- Fish and bait are inventory items; NOVARA is the only spendable currency. Fish can be listed and traded through the existing NOVARA Player Market; they are not enabled in the fixed-price shop.
- The market UI exposes all five fish species, shows readable fish names in listings, and displays each caught-fish inventory count in the Harvest Basket. The Worker and SQL market allow-lists accept the matching IDs.
- The five field-guide species map to database item IDs: `silver_minnow`, `sunscale_perch`, `reed_carp`, `blueglass_trout`, and `moonfin_koi`.

**Activation boundary:** this migration has only been committed to the Draft PR. It has not been applied to either Supabase project. Live fishing remains unavailable until the migration is reviewed, applied to the intended database, and the fishing RPCs are verified there. No production deploy was performed.


## Main-branch extraction validation boundary

The clean integration branch runs all self-contained frontend unit tests and the production Vite build. Tests that inspect absent Worker/SQL sources are retained under `tests/pending-backend/` and excluded from the frontend-only Vitest run until their backend dependencies are safely ported. This is an explicit test boundary, not a claim that backend contracts passed. They must be re-enabled after the Worker and SQL dependencies are integrated.
