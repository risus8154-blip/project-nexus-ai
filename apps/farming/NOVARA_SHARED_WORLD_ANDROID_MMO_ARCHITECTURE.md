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
- Player market with escrow-like server transactions, unique request identifiers, price/quantity validation and audit logs.
- Guild land or shared facilities only after permissions, ownership, abuse recovery and persistence are designed.
- Anti-griefing: safe zones, opt-in PvP only if later approved, protected quest objects, rate limits and moderation tools.


## 3A. World scale, player livelihoods and progression opportunities

The world must feel genuinely vast and inhabited, not like a small map with decorative empty terrain. Scale should come from meaningful regions, travel routes, vertical layers, settlements, dungeons, wilderness and changing points of interest—not simply kilometres of empty ground.

### World structure
- Build one coherent world map with continents/major landmasses, island chains, seas, inland waterways and connected regional borders.
- Each major region contains several sub-areas: safe settlements, working districts, wilderness, resource sites, caves/ruins, elite-threat zones and hidden routes.
- Include towns, villages, ports, farms, mines, lumber camps, fisheries, workshops, caravan roads, forts, temples, ruins and frontier outposts.
- Add underground layers, mountain passes, canopy routes, underwater spaces and dungeon networks where they add gameplay value.
- Provide multiple useful activities at different difficulty levels in every populated region, so low-level and high-level players can both find appropriate work without being forced into one crowded NPC hub.
- Use regional maps, landmarks, signposts, cartography and discovered travel points. Fast travel is earned through exploration and should not erase the value of the physical world.
- Keep the overworld shared, but use server-side region/cell partitioning and interest management to simulate it efficiently. World size and population density must be load-tested, not guessed.

### Player livelihoods and jobs
Players should be able to build a character identity through adventuring and useful work. Possible activities include:
- Town-board contracts: delivery, repair, gathering, scouting, escort, investigation and defence.
- NPC employment: work at a smithy, farm, stable, inn, dock, mine, sawmill, fishing pier, courier post or research station.
- Profession commissions: craft a requested weapon, prepare meals, brew remedies, repair tools or produce building components.
- Exploration services: map unknown paths, survey ruins, locate resources, identify monster tracks and recover lost cargo.
- Settlement projects: restore bridges, wells, roads, farms, workshops, walls and public facilities through contributions.
- Player-run trade: sell crafted goods and gathered materials through secure listings and direct trade.
- Hunting and protection: track dangerous creatures, defend caravans, clear nests and assist settlements.
- Farming and animal care: grow crops, maintain livestock, supply kitchens and fulfil seasonal orders.

Work must not become a mandatory real-time job or a repetitive click grind. Each task needs a clear time/risk/reward preview, alternatives, daily/weekly variety and fair limits. Rewards can include XP, profession mastery, reputation, materials, access, titles and NOVARA only where an approved economy sink/source exists. Do not create a second currency.

### Level and skill progression
- Character level, weapon mastery and profession mastery are separate but connected progression tracks.
- Players can gain meaningful progress from combat, exploration, crafting, gathering, farming, quests, discovery and helping NPC settlements.
- Avoid one dominant XP farm. Use activity-specific diminishing returns or caps only where abuse data justifies them; communicate limits clearly.
- New regions should offer several routes to prepare: equipment crafting, NPC training, exploration knowledge, consumables, party support and skill challenges.
- High-level regions should remain interesting to lower-level players through safe contribution roles, resource logistics, escort support and scaled public events, without allowing them to claim rewards they did not earn.
- No level gate should be the sole barrier where a quest, skill test, crafted preparation or alternate route can provide a fair path.

## 3B. Living NPCs with persistent stories and bounded autonomy

NPCs should feel like residents with their own lives—not stationary quest dispensers. Each important NPC has a name, identity, home, occupation, relationships, goals, needs, schedule, memories, knowledge limits and a personal story arc. They can make decisions and react to the world, but their actions must remain inside authored safety, lore and gameplay rules.

### NPC life simulation
- Daily routines: wake, travel, work, eat, rest, visit shops, socialize and return home, with schedules adapted to weather, danger and story events.
- Occupations: farmers plant/harvest, blacksmiths craft and restock, merchants buy/sell, guards patrol, healers assist, miners work safe shafts, couriers travel roads and researchers investigate discoveries.
- Relationships: friendship, rivalry, family, mentorship, trust, faction allegiance and personal conflicts.
- Memory: remember meaningful player actions, promises, help, theft, attacks, completed work and major regional events. Store concise structured memories and relevant story flags rather than unlimited chat transcripts.
- Needs and goals: food, safety, supplies, work, shelter, social contact and personal ambitions. Needs should create believable stories, not punish players for being offline.
- World reaction: NPCs may relocate, change jobs, request help, join a caravan, close a shop temporarily, rebuild after an event or become unavailable due to a story outcome.
- Dialogue: authored narrative beats combined with controlled variation from NPC knowledge, mood, relationship and current world state. Never let generated dialogue invent items, prices, quest rewards or canon facts.

### Personal stories and player influence
- Every named major NPC receives a multi-stage personal story with introduction, conflict, optional investigations, player choices, consequences and a resolution or ongoing chapter.
- Side NPCs can have smaller storylets, routines, relationships and local requests.
- Different players may see different dialogue or personal quest states, while shared public-world outcomes remain consistent and server-authoritative.
- Important choices should have understandable consequences and, where practical, recovery or alternate paths. Avoid permanently blocking a player's main progression because of one misunderstood dialogue choice.
- NPCs can react to player reputation, profession, equipped faction insignia, completed quests and witnessed public events, but must not know events they could not reasonably have learned.

### Autonomy boundaries and technical implementation
- NPC behaviour uses a layered system: authored state machines/behaviour trees for safety-critical actions; utility scoring for choosing among valid goals; schedules and relationship rules for social behaviour; optional AI-assisted dialogue only as a constrained presentation layer.
- NPCs do not have unrestricted access to the game database, player accounts, wallet, private messages or arbitrary tools.
- All consequential actions—trading, item creation, quest completion, combat, movement into restricted areas and settlement changes—are validated by authoritative server rules.
- NPCs cannot mint NOVARA, duplicate items, change player data, bypass prices, reveal private player information or rewrite the main story.
- Use deterministic simulation for important outcomes, bounded action sets, cooldowns, rate limits and audit logs. Save durable story/relationship changes; simulate distant routine activity in coarse time steps rather than running every NPC at full tick rate.
- Use distance/importance-based simulation: full behaviour near players, simplified schedules in nearby regions, and aggregate offline simulation for distant settlements.
- Provide content moderation and abuse safeguards for any player-facing generated dialogue. Keep critical story dialogue authored and reviewed.

### NPC acceptance tests
- An NPC follows a schedule across day/night and can adapt to a weather or danger event.
- The NPC remembers a meaningful completed task after the player logs out and returns.
- Two players receive consistent public-world facts while their personal relationship/quest states remain separate.
- An NPC cannot create currency/items or complete an unearned player quest.
- A settlement can progress through validated NPC and player contributions without duplicating rewards.
- Distant NPC simulation stays within measured server CPU, memory and persistence budgets.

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


## 10. Player cooperation, monster encounters and safe sharing

### Shared-world combat
- Players in the same authoritative region can see and cooperate in the same monster encounter, subject to party, faction, PvP and encounter rules.
- The server owns monster health, phase, target selection, threat, damage validation, drops, encounter completion and reward eligibility. The client predicts presentation only.
- Encounter participation is contribution-aware but not last-hit-only: valid damage, tanking/aggro support, healing, control, rescue and objective actions may count under authored rules. AFK, spoofed or out-of-range participation does not qualify.
- Party and public-event reward rules are explicit, deterministic and visible before the encounter. Prevent loot duplication, reward farming with alternate accounts and cross-instance replay.

### Player-to-player sharing
- Players may trade, gift or share permitted items, materials, food, crafted equipment and quest support items. NOVARA transfers are allowed only through the secure ledger and any configured account/trade restrictions.
- Trade is a two-party server transaction: both players see the exact final offer, both confirm, and the server atomically validates ownership, item binding, capacity, restrictions and balances. Any offer change invalidates prior confirmation.
- Support party storage, guild storage or shared containers only with explicit ownership, permission, withdrawal limits and audit history. Never allow client-side direct inventory writes.
- Bound quest items, account-bound rewards, unique story artifacts and restricted equipment follow their authored transfer rules; sharing cannot bypass progression gates.
- Add block, mute, report, trade-cancel, scam-prevention and safe defaults. Do not expose private inventory or player data to NPCs or other players.

### Monster encounter acceptance
- Two test accounts see the same monster identity, position/state, health and phase in the same region.
- Both can contribute and receive exactly one valid reward according to the published rules.
- Replayed attacks, forged damage, duplicate loot claims and disconnect/reconnect cannot alter authoritative outcomes.
- Region handoff preserves encounter state or performs a deterministic safe transition; it must not duplicate a boss or its rewards.

### Player trade acceptance
- Both players must explicitly confirm the same offer revision.
- Concurrent inventory changes, disconnects, stale offers and duplicate requests fail safely or complete once; never partially transfer value.
- All transfers are auditable and recoverable by support tooling without silently rewriting history.

## 11. Monster simulation and world ecology

Monster behaviour is server-authoritative and data-driven. Each species has a stable species ID; each persistent named/rare individual has a stable instance ID. A species profile defines name, aliases, silhouette, habitat, climate, diet, activity cycle, social structure, temperament, senses, movement, combat style, vulnerabilities/resistances, drops, taming rules, population limits, migration and lore. Individual monsters may have a generated name only from reviewed regional naming rules; named story creatures are authored.

Use measured simulation tiers: nearby monsters get detailed navigation, perception, animation and combat; distant active-area monsters use coarse state transitions; inactive regions use deterministic population/ecology summaries. Never run every creature as a full AI agent. The server validates all damage, status effects, deaths, drops and taming. A monster's simulated needs never justify arbitrary item or currency creation.

## 3C. Realism plan and first playable vertical slice

The realism target is a coherent living world, not graphics alone. Visual fidelity, animation, simulation, sound, interaction and persistent multiplayer must reinforce one another. The first release must prove a small area works end-to-end before the team expands the map or population.

### Realism pillars

1. **Physical world:** believable terrain scale, material response, lighting, weather, water, vegetation, interiors and traversal. Use authored PBR materials, physically plausible proportions, collision, interaction points and environment audio. Avoid decorative props that clip through the world or have no coherent placement.
2. **Character embodiment:** responsive locomotion with acceleration, stopping, turning, slopes, foot placement, weapon weight, hit reactions, climbing/swimming where supported, and context-aware interaction animations. Animation must remain readable at mobile frame rates.
3. **Living residents:** NPC home/work schedules, meals/rest, travel routes, relationships, personal goals, memory with provenance, open conversation and role-appropriate finite commerce. NPCs should react to rain, danger, shortages and witnessed events without becoming omniscient or breaking authored lore.
4. **Living ecology:** species-specific hunger/rest/activity, habitat, herd/pack relationships, predator/prey behaviour, territory, migration and weather response. Simulate only a measured number of nearby creatures in detail; use coarse regional and deterministic distant simulation elsewhere.
5. **Believable combat:** distinct weapon handling, stamina, telegraphed attacks, block/parry/dodge windows, hit reactions, armour/resistance rules and server-validated outcomes. Boss difficulty must come from readable mechanics and preparation, not inflated health.
6. **World response:** rain wets surfaces, wind moves foliage, storms affect travel and wildlife, fires create light/smoke and can be extinguished where designed, and settlement services react to approved supply/demand events. Only implement effects that can be measured and maintained on Android.
7. **Social persistence:** two or more players see the same public encounter, creature state, settlement event and trade outcome. Personal quest/relationship state may differ. Reconnect and region handoff must preserve character, inventory and encounter integrity.

### Android visual and performance policy

- Build scalable quality profiles rather than one fixed ultra setting: performance, balanced and quality.
- Profile on the actual iQOO 13 test device and at least one lower-tier Android device before setting minimum requirements. The iQOO 13 is a test target, not proof that all Android phones can run the same settings.
- Measure sustained frame time, thermal throttling, RAM, GPU memory, battery use, download size, shader compilation stutter and network usage during a representative play session.
- Use level-of-detail meshes, impostors where appropriate, occlusion, distance-based animation, texture streaming, compressed textures, instanced foliage and asynchronous asset loading.
- Treat Nanite, Lumen and other high-end UE5 features as conditional options. Enable them only where the target Android GPU/API and measured performance support them; provide conventional mobile rendering fallbacks.
- Avoid claiming photorealistic or Crimson Desert-equivalent fidelity until representative Android builds demonstrate it. Art direction must remain coherent at every quality tier.

### Haven Isles first vertical slice

The first acceptance area is one compact but complete region containing:
- Havenstead village, nearby coast, forest path and one explorable cave.
- A small authored cast of 10–20 residents, beginning with Mira and Tovan; each has a home/work location, schedule, knowledge boundary and one persistent story or commission.
- Two peaceful/defensive wildlife species, one hostile pack species and one named mini-boss, each with distinct habitat and behaviour.
- Day/night, one rain/wind weather transition, ambient sound layers and responsive environmental materials.
- Player movement, camera, interaction, one weapon family, gathering/crafting and one quest chain.
- At least two real test accounts visible together in the same public area, able to join the same encounter and complete a secure item trade.
- Server-authoritative movement/encounter outcomes, contribution-aware rewards, atomic trade, reconnect and persistence after server restart.

### Acceptance gates before expanding the world

- **Visual gate:** no critical clipping, broken collision, missing materials or severe streaming stalls in the measured route; all quality profiles remain readable.
- **Simulation gate:** NPC schedules and creature behaviour persist correctly; distant simulation stays within declared CPU, memory and database-write budgets.
- **Multiplayer gate:** two accounts observe consistent shared state; reconnect and region transition do not duplicate or lose confirmed items, NOVARA or quest rewards.
- **Mobile gate:** sustained performance, thermal behaviour, memory and battery are recorded on physical devices; no unsupported desktop-only rendering dependency.
- **Security gate:** client cannot award currency/items, forge damage, bypass stock, duplicate trades or claim rewards without server validation.
- **Content gate:** every feature is labelled as design, in development, staging-verified or playable; design documents and concept art are never presented as implemented gameplay.

### Delivery order

1. Stabilise the existing prototype and document current feature parity; do not discard it.
2. Create the Haven Isles environment and mobile-ready character controller.
3. Implement Mira/Tovan schedules, conversation boundaries and one personal story.
4. Implement the first three creature behaviour profiles and one shared boss encounter.
5. Connect two-account multiplayer, persistence, secure trade and contribution-aware rewards.
6. Run physical-device profiling and staging acceptance; fix bottlenecks before increasing fidelity or population.
7. Expand settlement density and regional content only after the vertical slice passes.

This plan is a product and engineering target. It does not claim that the listed UE5 client, realistic simulation, NPC autonomy, monster ecology or shared multiplayer slice is already implemented.

