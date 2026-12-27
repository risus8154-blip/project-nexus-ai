# NOVARA — Haven Island Living NPC Bible

**Status:** Content and implementation specification; these NPCs are not yet confirmed playable.
**Branch:** `feature/novara-full-3d-world`
**Parent design:** `NOVARA_SHARED_WORLD_ANDROID_MMO_ARCHITECTURE.md` and `NOVARA_OPEN_WORLD_STORY_DESIGN.md`

## 1. Design rule

Haven Island NPCs are residents, not menu buttons. They have their own routines, work, relationships, needs, goals, memories and multi-stage personal stories. They continue living when a player logs out. Their behaviour is autonomous inside a bounded set of server-authoritative actions; they cannot arbitrarily create items, NOVARA, quests or canon.

The first release should use a small cast with deep, reactive stories rather than hundreds of shallow NPCs. Expand the population only after simulation cost and mobile/network performance are measured.

## 2. Initial resident cast

All names and arcs below are original NOVARA design content and can be revised during narrative review.

### Mira — the guide with missing memories
- **Role/home:** Field guide; temporarily lives in the restored homestead.
- **Routine:** Checks the island journal at dawn, visits the old shrine, helps residents during the day and studies recovered notes in the evening.
- **Personality/goals:** Patient, observant and cautious about her own past. Wants to understand why she remembers the Sundering only in fragments.
- **Personal arc:** A damaged field journal → conflicting memories found in shrine echoes → evidence that her former warden mentor hid a choice → player helps her decide how to reveal the truth.
- **Player influence:** Trust and evidence change what she shares and which investigation route opens. She must not reveal facts the player has not discovered.
- **World role:** Main-story guide, but not the only source of progression or information.

### Tovan — the island blacksmith
- **Role/home:** Smith; lives above the forge.
- **Routine:** Opens the forge after breakfast, checks fuel and orders, works on commissions, closes during storms and spends evenings maintaining tools.
- **Personality/goals:** Proud craftsperson, values patience and reliable materials; fears the forge will fail because its old bellows are damaged.
- **Personal arc:** Repair the bellows → investigate missing ore deliveries → discover a safe but forgotten mine route → decide whether to train an apprentice or reopen the route with the settlement.
- **Player influence:** Crafted work, delivered materials and honest dealings build trust; poor-quality commissions may require rework rather than instantly failing the relationship.
- **World role:** Teaches blacksmithing, weapon repair and material provenance. Craft outcomes follow server recipes and quality rules.

### Elira — the farmer rebuilding the island fields
- **Role/home:** Farmer; small cottage beside the communal field.
- **Routine:** Checks weather and soil, tends crops, trades seeds, visits the well and rests after sunset.
- **Personality/goals:** Practical and warm, but protective of the island's seed stock after a past blight.
- **Personal arc:** Restore the communal irrigation channel → identify a crop disease → compare local seed varieties → establish a resilient seed garden.
- **Player influence:** Farming choices and seasonal help alter her trust and the island's available crop plans; no choice can generate unlimited seeds or bypass crop balance.
- **World role:** Farming contracts, crop knowledge, seasonal orders and settlement food supply.

### Sella — the herbalist and field medic
- **Role/home:** Herbalist; works from a small clinic and drying shed.
- **Routine:** Collects safe herbs in daylight, prepares remedies, checks on residents and records field observations.
- **Personality/goals:** Curious and compassionate; wants to distinguish natural illness from Blight exposure.
- **Personal arc:** Find unusual leaf samples → trace symptoms to a tainted spring → gather evidence without harming wildlife → help residents restore the spring's protective ward.
- **Player influence:** Evidence quality affects the investigation; Sella remembers whether the player brought verified samples or guesses.
- **World role:** Teaches cooking/alchemy-adjacent preparation and expedition remedies. Recipes and effects remain authored and tested.

### Bram — the harbour keeper
- **Role/home:** Harbour keeper; lives near the old pier.
- **Routine:** Checks tide and moorings, receives boats, records cargo, helps repair nets and closes the pier during dangerous weather.
- **Personality/goals:** Direct and dependable; worries that missing boats are connected to a route nobody wants to discuss.
- **Personal arc:** Repair the signal lantern → investigate a drifting cargo crate → escort a supply boat → uncover why an old sea route was abandoned.
- **Player influence:** Safe deliveries and rescue work improve trust; public harbour conditions are shared and consistent for everyone.
- **World role:** Delivery, fishing, navigation and coastal exploration contracts.

### Orin — the travelling cartographer
- **Role/home:** No permanent home; rents a room at the inn when on the island.
- **Routine:** Plans routes in the morning, surveys landmarks by day, updates maps at dusk and leaves for nearby routes when weather permits.
- **Personality/goals:** Curious, independent and occasionally overconfident; wants to complete a map that predates the Sundering.
- **Personal arc:** Recover survey markers → compare contradictory maps → chart a safe cave entrance → decide which dangerous route should be disclosed to the public.
- **Player influence:** Exploration discoveries can fill map gaps; secret routes are disclosed only when their prerequisites are met.
- **World role:** Cartography, landmark discovery, route hints and exploration mastery.

### Kessa — the settlement guard
- **Role/home:** Guard captain; stays in the watch post.
- **Routine:** Morning patrol briefing, rotating road and gate patrols, incident reports, training and night watch.
- **Personality/goals:** Disciplined and fair; struggles to balance protecting residents with allowing explorers to take reasonable risks.
- **Personal arc:** Investigate damaged trail markers → identify a pattern in creature movement → protect a caravan without abandoning the village → reform patrol routes using evidence.
- **Player influence:** Verified reports and completed defence tasks change patrol priorities; unverified rumours do not become public facts.
- **World role:** Combat training, safe-zone rules, escort and defence contracts.

## 3. NPC simulation contract

Each NPC record should separate stable authored content from mutable simulation state.

### Authored profile
- Stable NPC ID, display name, appearance/rig reference, voice/text style and home location.
- Occupation, faction, personality tags, authored knowledge set and relationship graph.
- Schedule templates, valid activity list, navigation constraints and story arc definitions.
- Dialogue topics, conditional dialogue nodes and localization keys.
- Allowed world interactions and explicit forbidden actions.

### Persistent state
- Current schedule/activity state and last simulation timestamp.
- Home/work location, current region/cell and travel intent.
- Relationship values and durable story flags.
- Inventory/stock references only where required by an existing validated shop or profession system.
- Short structured memory facts with source, timestamp and visibility scope.
- Needs/goals as bounded values; never use needs to punish a player for being offline.

### Action boundary
NPCs may choose among approved actions such as walk to a known point, work at a station, rest, talk using an authored dialogue node, request help, travel on an approved route, or respond to a validated world event.

NPCs may not call arbitrary APIs, write directly to wallet/inventory tables, mint or destroy currency, invent item definitions, change prices outside approved economy rules, complete player objectives, access private player data, or rewrite shared canon.

## 4. Three simulation detail tiers

1. **Near players:** full navigation, animation state, interaction, combat reaction and schedule transitions. Only nearby relevant NPCs receive high-frequency updates.
2. **Same active region but distant:** coarse schedule and goal transitions; no per-frame animation or unnecessary path simulation.
3. **Inactive/distant regions:** deterministic time-skip/aggregate simulation when a region is loaded or at controlled server intervals. Persist only meaningful outcomes.

The server must not run a large language model for every NPC tick. Critical story, prices, quests, rewards and facts are authored data. Optional generated dialogue may only paraphrase approved facts and must be filtered, rate-limited and treated as presentation—not authority.

## 5. Story and memory rules

- Public facts about a shared event must be identical for all players.
- Personal relationship and quest flags may differ per player.
- NPC knowledge has provenance: witnessed event, player report, public notice, faction communication or authored background.
- NPCs cannot know private inventory, private messages or events outside their knowledge boundary.
- A player can leave and return; durable promises, completed tasks and story milestones remain.
- Major personal stories have multiple stages and meaningful outcomes. Main progression must retain an alternate route if an optional NPC outcome is missed.
- NPC death, permanent relocation or irreversible removal is not part of the first slice; avoid griefing and content soft-locks.

## 6. First implementation sequence

1. Define NPC IDs, authored profiles, schedules and dialogue as versioned content data.
2. Implement one deterministic schedule runner and safe navigation for Mira and Tovan only.
3. Persist schedule/story/relationship state and test logout/restart continuity.
4. Add player-specific memory facts with strict size limits and provenance.
5. Add one multi-stage Mira story and one Tovan commission chain.
6. Add coarse simulation for distant NPCs and measure CPU, memory, database writes and network updates.
7. Add the remaining residents only after acceptance tests and performance budgets pass.

## 7. Acceptance tests

- Mira and Tovan follow valid day/night schedules and transition safely when weather or danger changes.
- Their durable state survives server restart and player logout.
- Two players see the same public events and world facts, but can have different personal trust/dialogue states.
- An NPC cannot create NOVARA, duplicate an item, alter an account or complete an unearned player quest.
- NPC navigation cannot enter blocked, out-of-world or protected locations.
- Repeated schedule simulation is deterministic for the same inputs and does not duplicate rewards.
- Distant simulation stays inside measured CPU, memory, database-write and network budgets.
- All dialogue has a safe authored fallback if optional generated presentation is unavailable.

## 8. Scope and honesty

This file is a detailed content/engineering specification. It does not mean the listed NPCs, schedules, memory, autonomous behaviour or personal story quests are already implemented. Mark each as playable only after code, persistence, security and staging tests demonstrate it.


## 9. Open conversation and NPC commerce

### Player-facing promise
Every resident NPC is approachable unless a clear world-state reason prevents it (asleep behind a locked door, in danger, hostile, travelling, or otherwise unavailable). The player may type or speak naturally and ask open-ended questions; interaction is not restricted to a small fixed dialogue wheel. Every NPC must still have a distinct authored identity, profession, personality, knowledge boundary, relationship state and response style.

### Conversation resolution
- Resolve questions against versioned, approved world facts, the NPC's authored biography, current public events, profession knowledge and the NPC's recorded personal experiences.
- Track the provenance of knowledge: witnessed, personally experienced, told by a named source, public notice, faction communication or authored background.
- An NPC must say when they do not know, are unsure, or have heard only a rumour. NPCs must not fabricate canon, reveal another player's private information or claim to have witnessed events they did not observe.
- Player-specific trust, promises and memories may differ; public history, prices and shared-world facts remain consistent for all players.
- Generated dialogue is presentation only. It cannot grant quests, change prices, create items, award XP, alter reputation or make authoritative world changes without a server-approved action.
- Provide a deterministic authored fallback when optional language generation is unavailable. Rate-limit requests and keep bounded, privacy-safe memory.

### Universal interaction and trading
Every NPC can be spoken to. Trading is available when the NPC's role, stock, needs, permissions and context make it plausible; not every NPC is a limitless general store. A villager may buy a locally useful surplus, while a specialist merchant may carry a broader catalogue.
- Each trader has a server-owned trade profile: permitted item categories, buy list, sell list, stock, stock capacity, restock rules, price bands, daily limits, settlement tax/fees if applicable, and unlock conditions.
- Player may inspect offers, ask what the NPC needs, negotiate only within authored/server-defined bounds, buy, sell, request a commission, or ask why an item is unavailable.
- NPC-to-NPC trade and settlement supply are simulated as bounded aggregate transactions; they cannot mint NOVARA or create arbitrary items.
- All purchases/sales use an atomic server transaction with idempotency keys, inventory capacity checks, balance checks, price/version checks and an auditable ledger. Disconnect/retry must never duplicate currency or items.
- NPC stock is finite or explicitly marked as a service; restocking comes from production, deliveries, approved world simulation or a defined vendor budget.
- NPCs cannot access private player data, directly write wallet tables, bypass progression, or change global prices by generated dialogue.

### Acceptance tests
- Any available NPC accepts a natural-language question and responds within its knowledge boundary.
- Unknown questions produce an honest uncertainty response, not invented lore.
- Two players receive the same answer for shared public facts but may receive different relationship-aware responses.
- A non-merchant resident can trade only the approved goods and quantities in their profile.
- Concurrent purchase/sale, duplicate requests and disconnect/retry never duplicate items or NOVARA.
- Dialogue generation being offline does not block deterministic interaction or safe trade.
