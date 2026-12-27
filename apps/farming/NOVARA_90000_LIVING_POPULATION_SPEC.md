# NOVARA — 90,000 Individually Lived Inhabitants
**Status:** Core product and engineering specification. This document is a target contract, not a claim that the population system is implemented or load-tested.
**Branch:** `feature/novara-90000-living-population`
**Parent:** Existing NOVARA Unreal Android starter and Havenstead NPC work. Preserve all existing project systems.
**Population target:** 90,000 persistent inhabitants across the nine realms; approximately 900 receive bespoke, deeply authored major-character treatment.
**World rule:** Every inhabitant is an individual. Simulation fidelity may vary by distance and relevance; identity, continuity and consequences must not.

## 1. Product promise

Every one of the 90,000 inhabitants has an individual identity and a life that can change. No character is a disposable crowd clone. Each has a stable ID, personal name, age/life-stage, appearance brief, personality profile, home, occupation, schedule, needs, relationships, memories, possessions, affiliations, goals and a history of consequential events.

The 900 major NPCs are not the only real people in the world. They are the most authored and story-dense layer: bespoke story arcs, authored dialogue, distinctive visual design, voice direction where supported, unique quest chains and deeper authored relationship webs. The remaining 89,100 still have their own persistent biographies, relationships, routines, memories and evolving lives; they are generated from carefully authored cultural, occupational and regional building blocks, then individualised with deterministic identity seeds and persistent events.

Do not describe generated individuals as 89,100 handcrafted bespoke story protagonists. Do describe them as individually instantiated and persistent people.

## 2. Individual identity contract

Every inhabitant record must support:

- **Identity:** immutable UUID, canonical name, name pronunciation/locale metadata, birth cohort or age band, life-stage, home realm and origin settlement.
- **Appearance:** authored appearance brief, body/face variation seed, clothing layers, profession and climate-appropriate outfit, distinguishing features. Reuse rigs and base meshes, not identical final identities.
- **Personality:** bounded trait vector (for example sociability, caution, curiosity, patience, generosity, ambition, honesty, risk tolerance); values, fears, preferences, temperament and speech style. Traits influence decisions but do not become arbitrary permission to break rules.
- **Life situation:** occupation, employer/household, skills, working hours, current home, residence history, responsibilities and economic situation.
- **Relationships:** family, partner where appropriate, friends, rivals, mentors, dependants, colleagues, neighbours, faction ties and trust. Relationships are directed where feelings differ and can change after witnessed events.
- **Memory:** structured facts and episodic event references with timestamp, source, confidence, visibility, emotional weight and decay/retention policy. Important promises, betrayals, family events and player interactions must persist.
- **Daily life:** routine plan, current activity, destination, travel intent, work/rest/social windows, needs and interruption rules.
- **Possessions:** bounded inventory, equipment, home storage, work tools, owned property references and provenance. No NPC may mint items or currency through dialogue.
- **Goals:** short-term tasks, medium-term ambitions, long-term life goals, fears/avoidance and current priorities.
- **History:** append-only event references for births/arrival, moves, employment, relationships, injuries, discoveries, disputes, completed work, losses and major world events.
- **Knowledge:** what the individual plausibly knows, where it was learned, when it was learned and whether it is reliable. No omniscient NPCs.

Children and vulnerable inhabitants must be represented safely and non-exploitatively. Do not create sexual content involving minors, child labour mechanics, or player interactions that exploit dependants. Sensitive personal data is not collected from real players to generate NPCs.

## 3. The 900 major authored characters

Each major NPC receives a production bible entry:
1. Canonical identity and role in their realm.
2. Distinct visual brief, silhouette, outfit, palette and animation needs.
3. Personal history, formative events, motivations, contradictions and secrets.
4. Family and relationship graph with named characters.
5. Daily schedule and plausible alternate schedules for weather, emergencies, festivals and story states.
6. Knowledge boundaries, speech style, vocabulary and dialogue examples.
7. Personal quest arc with multiple valid outcomes where practical.
8. Persistent reactions to player actions and world events.
9. Profession, inventory, stock rules, service permissions and transaction limits.
10. Accessibility, localisation and content-safety notes.

The 900 are distributed across nine realms and their settlements according to population, political importance and narrative needs. Do not allocate exactly 100 per realm if the world's geography and population do not support it. Every realm needs civic leadership, essential services, workers, families, specialists, faction actors and story characters—not just quest givers.

## 4. The 89,100 individually instantiated inhabitants

Use authored templates as ingredients, never as finished identities. A deterministic generator combines:
- Realm and settlement culture.
- Naming conventions and language region.
- Profession and skill progression.
- Household composition and kinship rules.
- Personality distributions conditioned by life experience, not stereotypes.
- Appearance seed and climate-appropriate clothing.
- Routine archetype with individualised work shifts and routes.
- Relationship graph constraints and shared family history.
- Personal goals, preferences and memory/event seeds.

A generated inhabitant must be reproducible from a stable seed plus explicit persisted overrides. Never regenerate a person's name, family, core traits or life history on every login. Generation is an initialisation process; after creation, state evolves through recorded events and validated transitions.

Template reuse is acceptable for systems, base meshes, animation rigs, schedule patterns and dialogue grammar. It is not acceptable to give a whole street the same name, family, schedule, opinions, biography or identical reactions.

## 5. Simulation fidelity tiers

All 90,000 retain persistent identity and continuity. Not all run a full AI brain or animation tick simultaneously.

| Tier | When used | Simulation |
|---|---|---|
| A — Near/player-facing | Visible, nearby, interacting, in combat or in an important scene | Full navigation/animation, local perception, schedule interruptions, dialogue context and event reactions. Strict CPU/network budgets. |
| B — Regional | Same active region but outside high-detail range | Event-driven schedule transitions, travel progress, work, social interactions and needs; no per-frame animation or pathfinding. |
| C — Distant | Far from active players | Deterministic time-skip and aggregate simulation; update only meaningful state transitions and event summaries. |
| D — Dormant/archival | Long inactive, low-impact inhabitants | Persist stable identity and last known state; advance coarse life events when relevant or queried. |

Tier changes must not teleport NPCs through visible walls, duplicate possessions, skip important witnessed events or create impossible travel. On promotion to a higher tier, reconstruct a plausible current state from the event ledger and last persisted checkpoint. When demoting, write a checkpoint and preserve unresolved commitments.

No design or marketing claim should imply 90,000 fully animated, pathfinding, LLM-driven agents are simultaneously active.

## 6. Time, schedules and world continuity

- Use one authoritative world clock with explicit timezone/calendar rules. Client device time is never authoritative.
- Schedules are plans, not rigid rails. Weather, emergencies, player actions, injuries, public events and story changes can interrupt them.
- Travel duration must respect world geography, routes, movement mode, hazards and access permissions.
- Distant simulation advances in deterministic time slices and emits structured events.
- Keep event ordering stable and idempotent. Reprocessing an event must not duplicate a relationship change, item transfer or quest flag.
- Preserve important events indefinitely according to retention policy; compact routine events into summaries without erasing key facts.
- Offline progression must be bounded and explainable. No offline NPC activity can create unlimited NOVARA or valuable items.

## 7. Relationships, family and social graph

- Family links are explicit typed edges (parent/child, sibling, guardian/dependant, spouse/partner where appropriate, extended kin).
- Friendship, rivalry, trust, respect, fear, debt and employment are separate relationship dimensions, not one universal score.
- Relationships are directional and may be asymmetric.
- Relationship changes cite the event that caused them: observed act, testimony, shared work, fulfilled promise, betrayal, trade or world event.
- NPCs can misunderstand events; record source and confidence rather than granting omniscience.
- Family members should have overlapping histories, but not identical memories or opinions.
- Avoid infinite graph growth: use indexed, bounded local networks plus explicit important edges and archival summaries.

## 8. Open-ended dialogue and safe autonomy

Players should be able to ask natural, open-ended questions. Dialogue generation is a presentation layer grounded in:
- NPC identity, personality and speech style.
- Current location, activity, mood and schedule.
- Explicitly known facts and memories.
- Realm/occupation knowledge boundaries.
- Relationship state with the player.
- Current world state and quest flags.
- Server-provided permitted actions.

NPCs should admit uncertainty and never invent facts as canon. Dialogue must not directly mutate economy, inventory, quest completion, ownership, permissions or world state. A request to buy, sell, craft, hire, accept work or share an item becomes a structured intent; the authoritative server validates identity, permissions, stock, price, prerequisites, capacity, cooldown, rate limits and idempotency before committing.

NPC autonomy is bounded: they may choose among legal activities, pursue goals, form social ties, move, work, rest and react to events. They may not execute arbitrary code, access private player data, call arbitrary APIs, rewrite shared canon, create new item definitions, mint currency, bypass quest gates or change server permissions.

If an LLM provider is unavailable or unaffordable, core simulation and dialogue fallback must continue through authored lines, templates and deterministic state. Do not require a paid AI API for basic game operation.

## 9. Data model and service boundaries

Recommended logical entities (physical schema to be designed after current Supabase tables and access policies are inspected):
- `npc_identity`: immutable identity and realm/settlement ownership.
- `npc_profile`: personality, appearance seed, occupation, skills and goals.
- `npc_household`: household membership and residence.
- `npc_relationship`: directed typed relationship edges.
- `npc_memory`: structured memories with source, confidence, visibility and retention class.
- `npc_event`: append-only life/world event ledger with unique idempotency key.
- `npc_schedule`: schedule templates and individual overrides.
- `npc_state_checkpoint`: last durable state per simulation epoch.
- `npc_inventory`: server-owned item stacks and provenance.
- `npc_economy_account`: only if required for bounded NPC trade accounting; never treat NPCs as a currency faucet.
- `npc_story_state`: authored arc progression and persistent flags for major NPCs.
- `npc_population_cell`: region/cell membership, tier and simulation ownership.
- `npc_generation_manifest`: generator version, seed and template provenance for reproducibility.

Never place secrets, service-role keys, model API keys or authoritative economy logic in the Android client. Client receives only nearby NPC presentation data and permitted actions. All writes go through authenticated, server-authoritative APIs. Use row-level security and least-privilege service roles. Keep player personal data separate from NPC simulation data.

## 10. Economy and transaction invariants

- NOVARA remains the only primary game currency.
- NPC shops use finite or explicitly replenishing stock, sourced from production, delivery, regional supply or approved sinks.
- NPCs cannot create unlimited NOVARA, items, rare materials or quest rewards.
- Each trade has a unique request/idempotency key, server-side price/quantity validation, inventory capacity checks, audit event and atomic commit.
- Dialogue text is never proof of a completed trade.
- Employment and commissions use bounded work orders, eligibility, deadlines and server-confirmed delivery.
- NPC-to-NPC economic simulation must conserve quantities or use explicit, audited production/consumption rules.
- Protect against duplicate requests, replay, race conditions and stock overselling.

## 11. Performance and scale strategy

- Do not run 90,000 per-frame actors, nav agents or model calls.
- Use spatial cells, interest management, event queues, deterministic schedules, batch persistence and tier-aware update budgets.
- Separate authoritative simulation from Unreal rendering. Unreal renders nearby actors; backend services own durable identities, relationships, inventory, economy and event truth.
- Use compact IDs, indexed queries and bounded payloads. Fetch only nearby NPCs and relevant relationship/story summaries.
- Persist on meaningful transitions and bounded checkpoints, not every animation frame.
- Cache read-only profile data; invalidate on versioned changes.
- Partition by region/cell only after measuring access patterns and transaction boundaries. Keep cross-region identity stable.
- Load-test population simulation independently from player networking and graphics. Report p50/p95/p99 latency, event backlog, persistence lag, memory, CPU, network and recovery time.
- Capacity targets (including prior aspirations of very high concurrent player counts) are unverified until measured on production-like infrastructure. Do not infer capacity from a successful small staging test.

## 12. Privacy, security and moderation

- NPCs are fictional. Do not create them by scraping real people's personal profiles or copying identifiable private individuals.
- Do not use player camera/selfie data, biometric inference or private account data to seed NPCs.
- NPC memory may store only game-world events and player-visible interaction facts permitted by policy; do not infer sensitive real-world traits.
- Dialogue output must be filtered for age-appropriate content and protected against prompt injection from player text, item names, user-generated content and external lore.
- NPCs never reveal hidden moderation data, other players' private details, credentials or internal system prompts.
- Keep an audit trail for economy and consequential story mutations.

## 13. Rollout plan — batch sequence

### Batch 1 — Foundation contract
- This specification and language-neutral entity model.
- Typed TypeScript contracts for identity, personality, memory, relationships, schedules, events and simulation tiers.
- Deterministic seed and schema-version conventions.
- No database migration or live-data change.

### Batch 2 — Population authoring pipeline
- Realm/settlement/occupation/name/appearance/schedule template libraries.
- Validation rules for unique IDs, name collisions, family graph consistency, schedule feasibility and knowledge boundaries.
- Offline population manifest generator with deterministic seeds.
- Generate a small sample first; review before expanding to all 90,000.

### Batch 3 — Persistent state and event engine
- Inspect existing Supabase schema/RLS before proposing additive migrations.
- Event ledger, idempotent transitions, checkpoints and recovery.
- No production migration without explicit approval.

### Batch 4 — Simulation engine
- Tier promotion/demotion, world clock, schedules, regional time-skip, social events and needs.
- Deterministic tests for offline catch-up and event replay.

### Batch 5 — NPC presentation and interaction
- Unreal NPC base classes, data-driven appearance, animation state, interaction interface and mobile dialogue UI.
- Integrate Mira and Tovan without replacing their current story identity.
- Open-ended dialogue grounded in retrieved facts; structured server-authorized actions only.

### Batch 6 — Major cast and world population
- Expand Haven Isles cast, then realm by realm.
- Build 900 authored major NPC dossiers and generate 89,100 individually seeded inhabitants.
- Human review, cultural coherence and narrative continuity checks.

### Batch 7 — Load, abuse and recovery validation
- Synthetic population simulation, concurrency and database stress tests.
- Replay, duplication, stock, currency, permission and prompt-injection tests.
- Publish measured limits and bottlenecks; do not claim 90k population scale until verified.

## 14. Acceptance criteria

A release claiming the 90,000 living population must demonstrate:
1. Every inhabitant has a stable unique ID and non-empty individual profile.
2. No duplicate identity/seed collisions in the generated population manifest.
3. Names, families, relationships, schedules, goals and memories persist across restart.
4. Two related NPCs can hold different but source-grounded memories of the same event.
5. NPCs react to relevant player/world events without omniscient knowledge.
6. Tier changes preserve plausible location, schedule, inventory and event continuity.
7. Offline simulation is deterministic, bounded and idempotent.
8. NPC trade cannot mint currency/items or bypass permissions and quest rules.
9. Player text cannot make an NPC execute arbitrary actions or reveal private data.
10. Population generation and simulation pass measured load, recovery and data-integrity tests.
11. Android client only renders/requests permitted nearby NPC data; server remains authoritative.
12. Existing NOVARA mining, wallet, farming, authentication and player data remain intact.

## 15. Current implementation truth

At the start of this work, the web prototype contains two coded Haven NPC profiles (Mira and Tovan) with fixed topic/response dialogue. The Unreal branch contains a Mira C++ interaction actor scaffold. These are prototypes, not a complete NPC simulation. The 90,000-person population, 900 bespoke major NPCs, persistent family graph, full dialogue UI, event engine and load-tested backend are future implementation work.

No production deployment, PR merge, database migration, player-data change, balance change or secret change is authorised by this document.
