# NOVARA — Shared-World Android MMORPG Architecture

**Status:** Product/technical design target, not implemented gameplay or verified MMO capacity.
**Repository:** Existing NOVARA/NEXUS project; continue on the existing feature branch and preserve current systems.
**Design reference:** SATISFY-style persistent MMORPG structure, with original NOVARA world, story, assets, rules and economy.
**Currency invariant:** NOVARA remains the sole primary game currency. No premium coin or secondary currency that bypasses progression.

## 1. Product promise

NOVARA is intended to become an Android-first, persistent 3D open-world MMORPG. Players inhabit one connected fictional world, can encounter one another, form parties and guilds, trade, explore, fight world encounters and contribute to persistent settlements.

"One world" is a player-facing world identity and shared persistent simulation. It does **not** mean one physical server process. At scale, the world must be partitioned behind the scenes into geographic/region simulation processes, interest-management cells and temporary dungeon instances. Players should retain one character, one account, one economy and seamless world identity when moving between cells. Private story instances may exist only where a quest requires them; the overworld remains shared.

## 2. Non-negotiable existing NOVARA rules

- Preserve the existing NOVARA project; do not create a replacement project.
- Keep Ludo removed.
- Preserve Mining, wallet, Telegram authentication and existing player records during migration; Telegram may remain an optional legacy sign-in path, but Android Play Store identity must be designed separately.
- NOVARA is the only primary currency. XP, materials, keys, relics, reputation and equipment are progression data, not currencies.
- Preserve agreed mining/referral/economy rules unless the owner explicitly changes them.
- Gathering baseline: ten successful gathering actions yield the former one-action resource bundle. Do not multiply recipe costs by ten as well.
- Keep the existing hard-but-fair progression goals, including meaningful preparation and the 45+ day high-effort land investment recovery target unless explicitly revised.
- Server-authoritative currency, inventory, crafting, quest completion, drops, trading and player progression. Never trust the Android client to award itself items or NOVARA.
- No production deployment, production data reset, PR merge or economy migration without explicit owner approval.

## 3. Core player experience

### Character and progression
- Character creation, appearance, name, account binding and saved loadouts.
- Level, XP, attributes, skills, titles, reputation and achievements.
- Class families: Warrior, Knight/Guardian, Ranger/Archer, Assassin, Mage/Elementalist, Survivalist, Blacksmith and other professions.
- Rare/legendary class paths unlocked by authored quest chains, mastery and world discoveries—not random paid rolls.
- Class respecialization, where allowed, must have transparent NOVARA/material costs and no pay-to-win shortcut.

### Weapons and combat
- Weapon families: one-handed swords, greatswords, dual blades, daggers, axes, hammers/maces, spears/polearms, bows, crossbows, staves, shields and original specialist weapons.
- Each family needs distinct move sets, reach, timing, stamina use, defensive options and mastery progression.
- Weapon crafting uses recipes, material provenance, blacksmith skill, forge facilities and quality rolls bounded by clear rules.
- Upgrade systems: tempering, sharpening, sockets only if balanced, repair, dismantling and cosmetic customization.
- Rarity is earned through craft difficulty, exploration and challenge; avoid endless stat inflation.
- Combat needs server-validated hit outcomes, cooldowns, stamina, status effects, anti-cheat validation and learnable boss telegraphs.
- Mobile controls: left movement stick, camera/aim control, contextual interaction, dodge, block and a configurable skill cluster. Support controller later.

### Professions and crafting
- Blacksmithing, mining, forestry, farming, fishing, hunting/tracking, cooking, alchemy, tailoring, leatherworking, woodworking, engineering and building.
- Recipes unlock from exploration, trainers, NPC trust, quests, books and boss discoveries.
- Materials have sources, tiers, biome provenance and multiple useful recipes.
- Professions should support trade and cooperation; no profession should be mandatory for every player.

### World and content
- Shared overworld with connected regions, villages, roads, forests, mountains, coasts, caves, ruins, dungeons and settlements.
- Dynamic day/night, weather, seasons, wildlife habitats and regional events, introduced within measured server budgets.
- NPC routines, dialogue, faction reputation and persistent regional state.
- Main story: The Shattered Heart; Mira and the Haven Island to Verdant Reach first vertical slice remain the initial narrative foundation.
- Quest families: main story, NPC arcs, investigation, tracking, rescue, escort, hunting, gathering, farming, fishing, crafting, traversal, puzzles, dungeons, settlement restoration and world events.
- Monster families: corrupted wildlife, Blight creatures, elemental creatures, ruin sentinels, elite variants and named regional bosses.
- Bosses must reward observation, preparation and execution—not inflated health alone.

### Farming, mining and settlement
- Farming remains the player's home/base and a meaningful economic activity, not a disconnected mini-game.
- Integrate existing Mining and farming progression into the larger world without resetting player data.
- Homestead plots, crops, livestock, barns, cooking, storage, workshops and earned expansion.
- Settlements can be repaired and upgraded through shared projects with server-validated contributions.
- Shared world changes must be designed to avoid one player griefing or permanently blocking another player's progression.

### Multiplayer and social
- Nearby player visibility, party formation, guilds, friends, chat/report/mute/block, secure trade and cooperative expeditions.
- Public world bosses and events with contribution rules that prevent last-hit theft and reward exploit loops.
- Player market with escrow-like server transactions, idempotency keys, price/quantity validation and audit logs.
- Guild land or shared facilities only after permissions, ownership, abuse recovery and persistence are designed.
- Anti-griefing: safe zones, opt-in PvP only if later approved, protected quest objects, rate limits and moderation tools.

## 4. Shared-world technical architecture

### Android client
Target final distribution: Google Play Store Android app. The long-term visual target is high-quality 3D, but the first playable client must be profiled on real mid-range Android devices before increasing fidelity.

- Unreal Engine 5 is a candidate for the future native 3D client; it is not yet the current deployed client.
- Existing Three.js/React farming implementation remains the current project prototype and must not be discarded before a migration plan and parity audit exist.
- Define a versioned client/server protocol independent of engine-specific UI code.
- Asset delivery: versioned bundles, compression, LODs, texture streaming, skeletal mesh budgets and patch rollback.
- Android requirements: scalable quality presets, thermal-aware frame caps, memory budgets, reconnect/resume, low-bandwidth mode, battery-aware background behaviour and crash telemetry with privacy minimization.
- Do not promise console/PC parity until Android performance and content production are proven.

### Backend responsibilities
- Identity/account service: account linking, secure sessions, device/session limits and recovery.
- Character service: authoritative character, stats, equipment, skills and save state.
- World simulation: movement validation, nearby entity state, NPC/monster AI, encounter lifecycle and region state.
- Economy service: NOVARA ledger, inventory, crafting, rewards, fees and market settlement.
- Quest service: quest graph, objective progress, prerequisites and idempotent reward claims.
- Social service: friends, parties, guilds, chat moderation and presence.
- Content/config service: versioned items, recipes, monsters, quests, balance data and seasonal events.
- Observability: structured logs, metrics, traces, audit events, abuse alerts and operational dashboards.

### Infrastructure roles and limitations
- Cloudflare Workers can handle edge APIs, authentication gateways, rate limiting, webhooks and lightweight request orchestration. Workers alone are not a persistent real-time 3D world simulation server.
- Supabase/Postgres can store durable account, character, inventory, quest, economy and audit records. It should not be treated as a single high-frequency tick loop for hundreds of thousands of moving entities.
- Real-time authoritative world simulation at large concurrency requires dedicated persistent game-server processes, networking, regional orchestration, state handoff, autoscaling and load testing. A suitable game-server hosting/orchestration platform must be selected and budgeted before promising scale.
- Object storage/CDN can distribute versioned assets and patches.
- Use queues/events for durable asynchronous work; use WebSockets or an appropriate real-time transport for nearby world updates.
- Keep authoritative state in durable storage with cache/region simulation state carefully reconciled; never make a cache the sole source of currency truth.

### One-world partitioning model
- One global world identity, one account/character identity and one shared economy.
- Partition simulation by region/cell and nearby-player interest groups. Clients receive only relevant nearby entity updates.
- Cross-region travel uses controlled handoff with character state and session ownership transfer.
- Dungeon/boss encounter instances may be allocated dynamically, but rewards and character progression return to the same global account/economy.
- Use server-owned encounter IDs, spawn seeds, transaction IDs and idempotency keys.
- If a cell is overloaded, redistribute or add capacity without creating a separate player-facing world.
- Clearly disclose maintenance and outage behaviour; never silently roll back paid currency or confirmed trades.

## 5. Security, fairness and data integrity

- Server-authoritative movement validation, combat results, loot, crafting, quest claims, wallet balances and trades.
- Short-lived signed sessions, secure token storage on Android and account recovery protections.
- Replay protection, idempotency, rate limits, request validation, inventory constraints and audit trails.
- Atomic market settlement: buyer debit and seller credit must succeed together or not at all.
- Detect impossible movement, attack rates, duplicate item creation and suspicious resource generation.
- Privacy by design: collect only necessary operational data; do not introduce fingerprint collection.
- Backups, restore drills, migration rollback plans and staged releases.
- No live economy schema change until migration replay, rollback, load and exploit tests pass.

## 6. Scale targets and honest capacity gates

The long-term ambition may include 1,000,000 daily active users and 500,000 concurrent users, but these are **unverified future targets**, not current capacity. Free-tier Cloudflare/Supabase infrastructure cannot be assumed to support that workload.

Scale in measured gates:
1. Local/dev: deterministic simulation and automated tests.
2. Closed test: 10–50 concurrent users, test accounts only.
3. Staging: 100–500 concurrent users with movement, combat, trade and reconnect tests.
4. Regional pilot: 1,000–5,000 concurrent users with measured CPU, memory, bandwidth, database load and cost.
5. Larger tests: 10,000+ concurrent users only after capacity model, budget, abuse protection and operational staffing are proven.
6. Million-DAU/500k-concurrent goal: architecture review, multi-region capacity planning, vendor cost estimates, failure testing and independent security review before any public promise.

For every gate record: stable tick/update rate, p50/p95/p99 latency, disconnect/reconnect rate, packet loss, server CPU/RAM, database saturation, queue lag, transaction correctness, cost per concurrent user and recovery time. Never infer capacity from a successful browser smoke test.

## 7. Delivery roadmap

### Phase 0 — Product and repository audit
- Audit current PR #211, existing frontend, APIs, database schema, Cloudflare config and Supabase use.
- Map current Mining, wallet, farm, player identity and gathering-effort rules.
- Mark implemented, partial, design-only and missing systems accurately.
- Keep production untouched.

### Phase 1 — Single-player-feeling online prototype
- Android-friendly client prototype with one small Haven Island region.
- Login/session, character save, movement, camera, interaction and reconnect.
- Server-backed inventory, NOVARA ledger read, gathering, crafting and one NPC quest.
- No fake multiplayer claims.

### Phase 2 — Shared-space multiplayer proof
- Nearby players visible in the same test region.
- Authoritative movement and presence, chat, party invite and reconnect.
- One shared resource/encounter test with concurrency and abuse checks.
- No public economy launch until transactions pass.

### Phase 3 — First MMORPG vertical slice
- Haven Island to Verdant Reach gate.
- Three weapon styles, basic blacksmithing, three monster families, one two-phase boss, one dungeon and one settlement project.
- Shared overworld, public event, party combat and secure trade.
- Quest, loot and region unlocks persist server-side.

### Phase 4 — Expand professions and regions
- Add remaining weapon families, armor, professions, mounts/traversal, additional regions, NPC arcs and guilds.
- Add dynamic world systems only as server and mobile budgets permit.

### Phase 5 — Android production readiness
- UE5 Android client decision and migration only after a measured technical spike.
- Device matrix, Play Store compliance, crash/thermal/memory profiling, accessibility, localization, privacy and account recovery.
- Closed beta, staged rollout, rollback and live operations.

## 8. First acceptance milestone

The first milestone is not "all features complete". It is a small, polished proof that the shared-world foundation works:
- Two or more test accounts can enter the same Haven Island region and see each other.
- Both can move, interact and reconnect without duplicated characters or lost state.
- A shared encounter has one authoritative outcome and correctly distributed rewards.
- One crafted weapon can be made from server-validated materials and equipped.
- A quest and region unlock persist after logout/login.
- NOVARA balances and inventory remain correct under duplicate requests and simulated disconnects.
- Tests pass on representative Android devices and staging load tests.
- Production remains unchanged until explicit approval.

## 9. Current status and honesty

This document is a design and engineering target. It does not implement a native Unreal Android client, real-time shared-world server, guilds, MMO networking, combat, world bosses or the stated concurrency targets. Existing PR #211 contains the current 3D farming-world work and story design; its current scope and test evidence must be checked separately. Do not label proposed systems playable until code, staging behaviour and acceptance tests prove them.
