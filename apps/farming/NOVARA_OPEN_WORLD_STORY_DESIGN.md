# NOVARA INFINITY — Story, Open-World and Progression Design

**Status:** Approved design direction; implementation is staged and must be verified before being described as playable.
**Branch:** `feature/novara-full-3d-world`
**Economy invariant:** NOVARA is the sole primary game currency. No replacement coin, premium power currency, or parallel token economy.

## 1. Creative promise

NOVARA is a difficult, living 3D open-world farming-survival adventure. The farm is the player's home and strategic base, not the whole game. The player explores a connected world, uncovers a mystery, survives hostile regions, builds relationships, restores settlements, defeats monsters, solves environmental puzzles and earns access to increasingly dangerous lands.

The design aims to address common open-world frustrations:
- Exploration must reveal useful discoveries, stories, shortcuts, resources and meaningful choices—not empty distance.
- Side activities must connect to the world, characters, crafting, settlement recovery or regional knowledge.
- Progression must not be gated only by repetitive level grinding or arbitrary invisible walls.
- Bosses must reward learning patterns, preparation and execution, not only inflated health.
- The world must react to player actions, regional recovery, seasons, weather and faction relationships.
- Collectibles and crafting materials must have distinct purposes and readable provenance.
- Difficulty must remain demanding but fair: clear telegraphs, learnable rules, reliable controls, recoverable mistakes and no hidden pay-to-win advantage.

This is an ambitious product target, not a claim that every system is already implemented or that no existing game has ever addressed these problems.

## 2. Main story — The Shattered Heart

Long before the present age, the world of Avarra was sustained by the Heart of the World, a living network beneath the land that connected forests, rivers, beasts, weather and settlements. The ancient wardens built regional seals to protect it. A disaster called the Sundering fractured the Heart and twisted parts of the wild into monster-haunted Blighted Zones.

The player arrives at a small abandoned island carrying a dormant NOVARA seed-mark. The mark is not a second currency: it is a story symbol and a key that reacts to restored world shrines. The player discovers a damaged field journal and a quiet guide character, **Mira**, whose memories are incomplete. Together they rebuild the homestead, follow traces of the lost wardens and discover why the Heart was broken.

The central mystery has multiple interpretations. Some wardens tried to contain the corruption; others exploited it to control the world. Evidence is scattered across ruins, journals, NPC testimony, monster lairs and environmental clues. The player gradually decides which settlements and factions to trust. The main ending is earned through regional restoration and the final confrontation; optional evidence and alliances can change the epilogue and settlement outcomes.

### Story structure
1. **The First Sprout:** establish the homestead, meet Mira, learn farming, gathering, cooking, fishing and basic survival.
2. **Whispers in the Wild:** investigate missing caravans, track the first corrupted creatures and activate the first shrine.
3. **The Broken Warden Seals:** recover regional relics, discover competing accounts of the Sundering and open routes to distant biomes.
4. **The Living Frontiers:** restore settlements, negotiate faction conflicts, clear dungeons and defeat regional guardians.
5. **The Heart Below:** assemble the truth from optional evidence, descend into the ancient network and confront the source of the Blight.
6. **A World That Remembers:** unlock endgame expeditions, rotating world events, mastery challenges, settlement projects and alternate epilogues.

## 3. Regions and unlock gates

Regions are connected through physical routes, not a menu-only level list. Each gate asks for a combination of story evidence, exploration, crafted preparation and a skill challenge. Avoid a single grind counter as the only unlock condition.

| Region | Identity and threats | Example unlock requirements |
|---|---|---|
| Haven Island | Homestead, coast, fields, first caves; low threat tutorial | Repair the bridge, complete Mira's journal, craft a field kit and activate the first shrine |
| Verdant Reach | Dense forest, ancient trees, wolf packs, thorn beasts | Find three trail markers, track a pack alpha, restore the forest beacon and earn the ranger's trust |
| Embercrag Highlands | Volcanic ridges, ash storms, fire creatures, mining | Craft heat protection, map a safe pass, recover a forge core and defeat the Cinder Guardian |
| Sunken Veil | Flooded ruins, diving routes, water predators, tide puzzles | Build a diving kit, chart currents, solve three water mechanisms and recover a Warden lens |
| Frostveil Expanse | Snowfields, blizzards, ice caves, frost monsters | Prepare cold-weather gear, rescue a stranded caravan, light beacon towers and survive a whiteout expedition |
| Duskfen Marsh | Poisonous wetlands, hidden paths, alchemy ingredients, ambush predators | Brew antidotes, identify false trails, cleanse corrupted pools and expose the Mire Matriarch |
| Skyroot Wilds | Giant canopy, vertical traversal, gliding routes, aerial creatures | Repair lift platforms, master traversal trials, collect wind relics and defeat the Talon Sentinel |
| The Hollow Below | Deep underground ruins, ancient machines, elite monsters | Assemble regional seal fragments, solve a multi-floor dungeon and prove mastery of combat and crafting |
| Heartfall Citadel | Endgame hostile region and final story arc | Complete the main regional seals, uncover key truths and prepare a multi-stage expedition |

Names, count and exact unlock requirements are design targets; tune them after playtests. Later regions should have optional routes, secret entrances and alternate solutions where technically feasible.

## 4. Quest and task families

Quest content should be authored from reusable objective types with server-validated completion:
- Main story investigations and chapter missions.
- NPC character arcs, relationship quests and settlement requests.
- Monster tracking: footprints, damaged trees, sounds, nests and spoor.
- Hunt contracts with target variants and optional non-lethal solutions where appropriate.
- Rescue, escort, caravan defence and lost-explorer expeditions.
- Dungeon keys, switches, environmental puzzles, traps and relic recovery.
- Gathering expeditions with biome-specific materials and rare finds.
- Farming orders, seasonal festivals, seed trials and crop-quality challenges.
- Fishing collections, changing water conditions and rare species research.
- Cooking/crafting commissions and multi-stage equipment projects.
- Traversal challenges: climbing, gliding, river crossings, timed routes and hidden paths.
- Settlement restoration: repair wells, roads, workshops, farms, bridges and defenses.
- World events: monster migrations, storms, caravan arrivals, seasonal phenomena and faction disputes.
- Optional lore: journals, murals, memory echoes, landmarks and secret rooms.

Tasks must have clear objective text, progress feedback, difficulty/risk preview and a meaningful reward. Avoid requiring exact drops without a pity/alternate path; rare objectives should have more than one viable route.

## 5. Monsters, combat and bosses

Monster families should be region-specific and readable by silhouette, behaviour, sound and attack tells. Initial design families:
- Corrupted wildlife: stalkers, boars, wolves and territorial beasts.
- Blight creatures: thornlings, spore carriers, root hulks and corrupted guardians.
- Elemental creatures: ember, frost, storm and tide variants.
- Ruin sentinels: ancient constructs, wardens and elite defenders.
- Apex monsters: named regional bosses with multi-phase behaviour and environmental mechanics.

Combat target: dodge/evade, block/parry where supported, stamina management, weapon classes, status effects, traps, ranged tools, food preparation and gear loadouts. Bosses should have distinct phases, punish repeated careless tactics and expose learnable openings. Do not create unavoidable damage, unclear hitboxes or pure health-sponges. Accessibility options may adjust input timing and visual clarity without granting economic advantages.

Monster rewards are materials, research entries, crafting components, quest evidence and settlement benefits. NOVARA may be used for approved services, repairs, trade and crafting fees, but monster drops must not create a second coin.

## 6. Open-world systems

Build these as connected systems rather than disconnected feature checklists:
- Exploration: map discovery, landmarks, caves, secrets, shortcuts, fast-travel points earned through discovery and regional navigation tools.
- Survival-lite: stamina, temperature, exposure, food preparation and expedition supplies; avoid tedious constant meter babysitting.
- Farming: crops, orchards, soil care, seasonal planning and homestead expansion remain central to the player's recovery loop.
- Wildlife ecology: habitat, day/night activity, migration, nesting and non-hostile creatures; avoid turning every animal into a combat target.
- Crafting: tools, weapons, armor, traps, cooking, building materials and repair. Recipes should reveal material origins and alternatives.
- Building: restore and expand the home base, workshops, shelters, bridges, transport and settlement facilities.
- NPCs and factions: daily schedules, memory of major choices, requests, trust and regional consequences.
- Dungeons: authored layouts, puzzles, environmental hazards, minibosses, shortcuts and meaningful loot.
- Dynamic world: day/night, seasons, weather, regional events and state changes after major quests.
- Collection and mastery: bestiary, field journal, recipes, landmarks, fishing records and challenge boards.
- Multiplayer-ready boundaries: design authoritative state and transaction IDs for future co-op/trading, but do not promise co-op until implemented and load/security tested.

## 7. NOVARA-only economy and hard progression

NOVARA remains the one primary currency. Materials, quest flags, keys, relics, reputation, XP and equipment are progression items/states—not competing currencies. Do not add gems, crystals or premium coins that bypass NOVARA.

The agreed gathering-effort direction is a baseline: ten successful gathering actions produce the former one-action resource bundle. Preserve a coherent effort curve; do not also multiply every recipe cost by ten, which would accidentally create a hundred-fold grind. Rebalance prices and rewards only after simulations across casual, regular and highly active play patterns.

Hard-mode principles:
- Region unlocks require preparation and multiple kinds of proof, not just token payment.
- Strong gear requires exploration, crafting and boss/quest materials as well as NOVARA fees.
- Death/failure has a meaningful but bounded cost; never delete permanent progress or paid currency arbitrarily.
- Daily/weekly activities should encourage variety, not force every activity every day.
- Skill and knowledge should let prepared players overcome threats; gear helps but cannot replace mastery.
- Long-term land and workshop investments must be modelled against realistic daily earning, with the existing 45+ day high-effort land recovery target preserved unless explicitly revised.
- No unlimited reward loops, duplicate claims, client-authoritative drops or market duplication. Server validation, idempotency and rate limits are mandatory.
- XP pacing, existing Mining, wallet, player records and Telegram authentication must not be silently changed by story work.

## 8. Content data model and implementation sequence

Keep narrative content data-driven and versioned. Suggested entities (names are conceptual until mapped to existing schema):
- `story_chapters`: chapter ID, prerequisites, sequence, active state.
- `story_quests`: quest ID, chapter, NPC, region, objective graph, reward definition, repeatability.
- `player_quest_state`: player, quest, objective progress, status, timestamps, idempotency key.
- `world_regions`: region ID, biome, unlock requirements, threat tier, entry points.
- `player_region_unlocks`: player, region, unlock evidence and timestamp.
- `monster_catalog`: species, region, behaviour profile, resistances, drop table version.
- `world_encounters`: encounter ID, spawn seed, state, server-authoritative completion.
- `lore_entries`: discovery ID, location, unlock conditions and story text.
- `settlement_projects`: project ID, materials, NOVARA fee, stages and regional effects.

Implementation sequence:
1. Audit existing database/API contracts and preserve all current player data.
2. Create a story bible, region map, quest dependency graph, monster roster and reward budget.
3. Implement one vertical slice first: Haven Island → Verdant Reach gate, including NPC dialogue, tracking quest, one dungeon, one boss, region unlock and save/load.
4. Add server-authoritative quest state, idempotent claims, anti-replay tests and migration replay tests.
5. Add world content and 3D assets incrementally; use GLB/PBR assets, LOD and mobile budgets.
6. Simulate NOVARA sinks/sources and gathering effort before adding costs or rewards.
7. Test difficult encounters with new, average and expert players; tune for fair failure and learnable mechanics.
8. Expand region by region only after the vertical slice passes functional, security, performance and accessibility gates.

## 9. Acceptance gates

A region is not complete merely because its terrain renders. It must have:
- Traversable routes, landmarks, points of interest and working discovery.
- At least one story chain, multiple optional task families and a meaningful unlock condition.
- Region-specific creatures/encounters and a boss or equivalent capstone.
- Server-backed quest, loot, unlock and save/load behaviour.
- NOVARA and material sinks/sources checked for inflation and exploit loops.
- Mobile performance, readable UI, accessible combat tells and regression coverage.
- No production release until staging acceptance and explicit user approval.

## 10. First playable vertical slice

The first slice should be intentionally narrow and polished:
- Haven Island homestead with Mira and a small cast of named NPCs.
- A missing-scout investigation that teaches tracking and environmental clues.
- A short cave dungeon with a switch/puzzle route and optional hidden chamber.
- A corrupted forest guardian with clear attack telegraphs and two learnable phases.
- Three evidence/relic objectives that open the Verdant Reach gate.
- One settlement repair project and one repeatable exploration contract.
- Quest log, map markers, bestiary entry and server-persisted region unlock.
- NOVARA-only fees where appropriate; no new token and no pay-to-skip gate.

**Honesty rule:** This document defines the desired game and staged implementation contract. It does not mean story quests, combat, monsters, regions or dungeons are already playable. Each feature must be implemented and tested before being marked complete.
