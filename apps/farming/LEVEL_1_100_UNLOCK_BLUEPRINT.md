# NOVARA Farming World — Level 1–100 Unlock Blueprint

**Status:** proposed design specification; not an activated economy or production configuration.  
**Branch:** `feature/novara-farming-quality-integrations`  
**Guardrails:** NOVARA is the only in-game currency; no secondary coin; preserve Mining, the shared NOVARA wallet and Telegram auth; the retired multiplayer game is excluded; no fingerprinting; 18+ eligibility remains server-enforced. No Supabase migration or production deployment is authorized by this document.

## 1. Progression rules that already exist in code

| Rule | Current implementation |
|---|---|
| XP to next level | `ceil(1192.5 + 13 × current_level)` |
| Daily XP cap | 25 XP per player per UTC day, shared across XP-awarding activities |
| Level calculation | Server-derived from cumulative XP; capped at level 100 |
| Starting land | Land level 1 |
| Land upgrades | Sequential; destination land level cannot exceed XP level; requires active server price config and sufficient NOVARA; otherwise fail-closed |
| Daily delivery count | L1–10: 2; L11–25: 3; L26–50: 4; L51–75: 5; L76–100: 6 |
| Daily chores | Plant, water, harvest; each once/day; +1 XP when valid |
| XP from market/trading/referrals/app opens/token rewards | 0 XP |
| Daily XP reset | UTC |

XP award amounts currently in the server SQL: planting +1; watering +1; harvest +1 for sunflower/wheat/potato and +2 for carrot/tomato; delivery +1, except delivery order numbers 3 and 6 award +2. The shared 25 XP cap still applies. These rules are not changed by this unlock blueprint.

## 2. Global unlock rules

### 20-year level-100 target

- The revised server formula is `ceil(1192.5 + 13 × current_level)` XP for each next level (current levels 1–99).
- Total XP from level 1 to level 100 is **182,457 XP**. At the full daily cap of 25 XP every day, this is **7,299 days**, or approximately **20.0 years** (365-day-year planning basis).
- Milestone estimates at the full 25 XP/day cap: level 10 ≈ 1.24 years; level 25 ≈ 3.57 years; level 50 ≈ 8.15 years; level 75 ≈ 13.63 years; level 100 ≈ 20.0 years.
- These are best-case maximum-XP estimates, not guaranteed player timelines. Players earning less than 25 XP/day will take longer. Keep the existing 25 XP/day UTC cap unchanged.
- The level curve is monotonically increasing, and the server remains the source of truth. Any future XP award change must be rebalanced against this 20-year budget.

1. **XP is the gate, not an automatic grant.** Reaching a level unlocks eligibility. Items that require a purchase still cost NOVARA and must be bought through the server.
2. **Land is sequential.** A player must have XP level at least equal to the destination land level, own the previous land level, and pay its configured NOVARA price. No skipping levels.
3. **No hidden XP.** Market sales, gifts, referrals, wallet transfers, login/open/tap actions, NOVARA rewards, and ad views award no farming XP.
4. **Daily limits are UTC-based and server authoritative.** Client clocks, repeated requests, replayed IDs, and parallel claims must not bypass caps.
5. **No pay-to-skip level.** NOVARA cannot purchase XP or directly bypass level gates.
6. **Unlocks do not imply item availability.** A crop, animal, building, recipe or region becomes usable only when its server catalog entry is active and any stated cost/material requirements are met.
7. **Trading is limited to explicitly market-enabled inventory.** Meals, tools, bound quest items, and progression unlocks are non-tradable unless a later reviewed rule explicitly enables them.
8. **Seasonal content is optional.** A seasonal event must not permanently block a core progression path.
9. **18+ and Telegram identity checks remain mandatory** for gameplay/economy endpoints; no fingerprinting is used.
10. **Fail closed.** If catalog, price, inventory, eligibility, or ledger data is missing or inconsistent, do not grant the item, XP, NOVARA, or land upgrade.

## 3. Level-band progression chart

| XP level | Farm tier | Daily deliveries | Daily chores | New progression theme |
|---|---|---:|---:|---|
| 1–10 | Starter Farm | 2 | 3 | Basic crops, hand tools, chicken coop introduction |
| 11–25 | Village Farm | 3 | 3 | Orchard, first livestock, cooking and village requests |
| 26–50 | Advanced Farm | 4 | 3 | Fishing, expanded crafting, apiary, mill and river region |
| 51–75 | Grand Estate | 5 | 3 | Greenhouse, advanced animals, preserves, woodland and mountain routes |
| 76–100 | NOVARA Farming Kingdom | 6 | 3 | Master recipes, rare crops, advanced buildings and seasonal regions |

## 4. Level-by-level unlock schedule

A listed unlock means **eligibility to access the feature**, not a free item. Levels without a named unlock still count toward the next XP gate and may unlock the corresponding land level after its NOVARA price is configured.

| Level | Unlock / milestone |
|---:|---|
| 1 | Meadowbrook home farm; 16 starter field plots; sunflower; basic hoe and watering can |
| 2 | Wheat seed |
| 3 | Potato seed; Vegetable Stew recipe eligibility |
| 4 | Carrot seed |
| 5 | Tomato seed; Orchard Fruit Salad recipe eligibility; orchard path access |
| 6 | Basic storage shed blueprint |
| 7 | Farmhouse Omelette recipe eligibility; chicken coop blueprint |
| 8 | Radish seed |
| 9 | Beetroot seed |
| 10 | Starter Farm mastery milestone; village delivery board preview |
| 11 | Village Farm tier; village board; apple sapling |
| 12 | Parsnip seed |
| 13 | Lemon sapling |
| 14 | Basic chicken care and egg collection |
| 15 | Blueberry bush |
| 16 | Turnip seed |
| 17 | Orange sapling |
| 18 | Basic cooking station blueprint |
| 19 | Cauliflower seed |
| 20 | Village market access tutorial |
| 21 | Cow barn blueprint |
| 22 | Milk collection eligibility after owning a cow |
| 23 | Yam seed |
| 24 | Banana sapling |
| 25 | Village Farm mastery; Orchard Valley region |
| 26 | Advanced Farm tier; fishing pier access |
| 27 | Fishing rod blueprint eligibility |
| 28 | Silver Minnow habitat entry |
| 29 | Sunscale Perch habitat entry |
| 30 | Crafting bench blueprint |
| 31 | Beetroot and root-crop delivery variants |
| 32 | Blueglass Trout habitat entry |
| 33 | Honeybee / apiary blueprint |
| 34 | Honey production eligibility after apiary purchase |
| 35 | Riverside region |
| 36 | Moonfin Koi rare-catch eligibility |
| 37 | Fruit press blueprint |
| 38 | Orchard preserves recipe family |
| 39 | Reed Carp habitat entry |
| 40 | Advanced storage expansion blueprint |
| 41 | Sheep pen blueprint |
| 42 | Wool collection eligibility after owning sheep |
| 43 | Cloth crafting recipe family |
| 44 | Woodland trail access |
| 45 | Greenhouse frame blueprint |
| 46 | Greenhouse planting eligibility after construction |
| 47 | Herb garden seed family |
| 48 | Mountain trail access |
| 49 | Mountain forage table eligibility |
| 50 | Advanced Farm mastery; seasonal event board |
| 51 | Grand Estate tier |
| 52 | Pumpkin seed |
| 53 | Cranberry patch |
| 54 | Goat shelter blueprint |
| 55 | Goat milk collection eligibility after purchase |
| 56 | Cheese recipe family |
| 57 | Jam and preserves recipe family |
| 58 | Greenhouse crop rotation blueprint |
| 59 | Woodland forage expansion |
| 60 | Windmill blueprint |
| 61 | Flour milling eligibility after windmill construction |
| 62 | Bread and pastry recipe family |
| 63 | Decorative pond blueprint |
| 64 | Rare flower seed family |
| 65 | Mountain orchard access |
| 66 | Peach sapling |
| 67 | Pear sapling |
| 68 | Advanced animal feed recipe family |
| 69 | Wool-to-cloth crafting expansion |
| 70 | Grand Estate delivery contract board |
| 71 | Winter garden blueprint |
| 72 | Cold-season crop family |
| 73 | Snow-region forage access |
| 74 | Seasonal greenhouse upgrades |
| 75 | Grand Estate mastery; Kingdom gate preview |
| 76 | NOVARA Farming Kingdom tier |
| 77 | Dragonfruit greenhouse seed eligibility |
| 78 | Starfruit tree eligibility |
| 79 | Master fishing bait recipe family |
| 80 | Master fishing tackle blueprint |
| 81 | Artisan kitchen blueprint |
| 82 | Master preserves recipe family |
| 83 | Rare animal sanctuary blueprint |
| 84 | Sanctuary animal care eligibility after construction |
| 85 | Mountain summit region |
| 86 | Summit forage and mineral-free decorative craft set |
| 87 | Master irrigation blueprint |
| 88 | Advanced orchard grafting blueprint |
| 89 | Rare flower greenhouse family |
| 90 | Kingdom festival board |
| 91 | Master baker delivery contracts |
| 92 | Master artisan crafting recipes |
| 93 | Four-season farm decoration set |
| 94 | Kingdom wildlife garden blueprint |
| 95 | High-tier crop rotation plan |
| 96 | Legendary-quality produce orders (no automatic bonus XP) |
| 97 | Kingdom orchard expansion blueprint |
| 98 | Master farm cosmetics collection |
| 99 | Final region questline eligibility |
| 100 | Farming Kingdom mastery; endgame seasonal challenge board |

## 5. Plot, land and building rules

- Start with **16 usable plots** at land level 1.
- A land level is a separate server-side purchase; it must never be silently granted by XP.
- **Proposed plot schedule:** each purchased land level adds 2 usable plots, so plot capacity is `16 + 2 × (land_level - 1)`, reaching 214 at land level 100. This is a proposal and must be validated against map layout, mobile performance, storage and economy before activation.
- XP level N only makes land level N eligible; it does not purchase it.
- Land level purchase requires a versioned server price row, sufficient NOVARA, an atomic wallet debit, idempotency and an audit ledger entry.
- The 45-day recovery rule is a hard acceptance test: price must be at least 45 times the destination tier's verified daily **net farming earnings**. Required NOVARA costs must be deducted. Market proceeds, gifts and transfers do not count as farming earnings.
- If daily net earnings are zero, negative, unverified or not fully capped, the land upgrade remains disabled. Do not invent a fallback price.
- Building blueprints unlock eligibility only. Each building requires its own reviewed NOVARA/material cost and server-side ownership check. One-of-a-kind buildings cannot be duplicated by replaying a request.

## 6. Crop, animal, fishing and crafting catalog policy

### Crop families
- Starter: sunflower, wheat, potato, carrot, tomato.
- Village: radish, beetroot, parsnip, turnip, cauliflower, yam.
- Orchard: apple, lemon, blueberry, orange, banana.
- Advanced and later: herbs, pumpkin, cranberry, peach, pear, dragonfruit, starfruit and rare flowers.
- Seed unlock level is listed above. Harvest yield, growth time, seed price, regrowth, XP and market eligibility must be versioned server catalog data—not trusted from the client.

### Animals
- Chicken coop → eggs; cow barn → milk; sheep pen → wool; goat shelter → goat milk; sanctuary animals → endgame care/collection.
- Animal purchase, feed, care timers, product collection and capacity must be server authoritative.
- No animal may generate unlimited passive NOVARA. Products are inventory items; any NOVARA conversion must use explicit capped recipes/orders.

### Fishing
- Existing proposed fish catalog: silver_minnow, sunscale_perch, reed_carp, blueglass_trout, moonfin_koi.
- Fishing rod, bait, durability, cast timing, catch roll, habitat and inventory changes must remain server authoritative.
- Fishing migration has not been applied; this chart does not activate fishing endpoints or market listings.

### Cooking and crafting
- Current recipe definitions: Vegetable Stew (level 3), Orchard Fruit Salad (level 5), Farmhouse Omelette (level 7).
- Cooking consumes ingredients and creates a meal atomically; no XP or NOVARA is created merely by cooking.
- Later recipe families unlock by level as listed. Every recipe needs server-owned inputs, output, NOVARA fee (if any), cooldown/cap and inventory checks.
- Meals remain non-tradable unless separately reviewed.

## 7. Daily task and reward rules

- Delivery count follows the five level bands above. Order contents, quantities, deadlines and claim eligibility are server generated.
- Three daily chores remain plant, water and harvest, one successful claim per chore per UTC day.
- Shared XP cap is 25 per UTC day. When the cap is exhausted, valid actions may complete but award 0 additional XP.
- Proposed NOVARA daily task reward schedule remains **inactive** until a versioned reward schedule, atomic reward ledger, daily cap, required-cost accounting, anti-replay protection and 45-day land-economy tests all pass.
- No reward for watching ads. No XP for app open/tap, market trade, transfer, referral or wallet movement.
- Weekly/login/streak rewards are not defined or active in this blueprint; they must not be inferred from the daily board.

## 8. Systems still requiring design or implementation

| System | State / required next work |
|---|---|
| Level unlock catalog | This document defines a proposed schedule; convert to versioned server catalog and validate every gate |
| Plot capacity and map expansion | Proposed formula only; test map bounds, pathing, mobile rendering and storage |
| Crop balance | Define per-crop seed cost, growth time, yield, harvest XP, storage and market rules |
| Animal economy | Define purchase/feed/care/collection/capacity and anti-passive-inflation limits |
| Building economy | Define construction costs, placement bounds, capacity, uniqueness and demolition/refund rules |
| Region access | Define quest prerequisites, travel costs, map assets and server-side gates |
| Crafting | Define all recipes, inputs, output, NOVARA fees, caps and idempotency |
| Weekly/login rewards | Not defined; keep disabled |
| NOVARA task rewards | Proposed only; keep disabled pending ledger and 45-day tests |
| Land price table | No active prices; keep upgrades fail-closed |
| Market | Verify every tradable item, fee, escrow/settlement, cancellation and concurrency behavior |
| Fishing | Migration not applied; verify staged endpoints and market allowlist before activation |
| Cooking | Migration not applied; verify staged endpoint and inventory behavior before activation |
| Seasons/weather | Define effects that do not make core progression inaccessible |
| NPC quests/story | Define repeatability, reward caps and non-repeatable quest state |
| Anti-abuse | Test replay, parallel claims, forged item IDs, clock manipulation and wallet race conditions |
| Accessibility/mobile | Test small screens, reduced motion, touch targets, low-memory devices and network retries |
| Release | Staging E2E, security review and explicit approval before migration/merge/deploy |

## 9. Release acceptance checklist

- [ ] Every unlock is checked server-side; client-only unlock flags cannot grant access.
- [ ] XP level is derived from authoritative cumulative XP and the daily cap cannot be exceeded under parallel requests.
- [ ] Land upgrade is sequential, paid atomically, idempotent and blocked when config is missing.
- [ ] No NOVARA task rewards are active before ledger/cap/economy approval.
- [ ] Plot capacity never exceeds the configured map and storage limits.
- [ ] Crop/animal/recipe/region catalog versions are consistent between API and UI.
- [ ] Market items are explicitly allowlisted; bound items cannot be listed.
- [ ] Fishing/cooking migrations are reviewed and separately approved before application.
- [ ] Existing Mining, shared wallet, Telegram auth and production behavior remain unchanged; retired multiplayer stays excluded.
- [ ] Full tests, security checks, desktop/mobile browser smoke tests pass on the staging branch.

**Important:** This is a progression design proposal layered over the existing XP/task foundation. It does not assert that all listed crops, animals, buildings, regions, recipes or rewards are already implemented or live.
