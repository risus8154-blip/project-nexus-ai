# NOVARA — Nine Kingdoms, Sovereigns and Living Population Bible

**Status:** Expanded worldbuilding and implementation specification. None of the kingdoms, rulers, NPC schedules or autonomous behaviours described here should be labelled playable until implemented and tested.
**Branch:** `feature/novara-full-3d-world`
**Parent canon:** `NOVARA_OPEN_WORLD_STORY_DESIGN.md`, `NOVARA_SHARED_WORLD_ANDROID_MMO_ARCHITECTURE.md`, `NOVARA_HAVEN_ISLAND_LIVING_NPC_BIBLE.md`
**World rule:** One connected persistent world identity; nine distinct sovereign realms. Region servers/cells are invisible infrastructure, not separate player worlds.
**Economy invariant:** NOVARA remains the sole primary currency. No gems, crowns, royal coins or regional currencies.

## 1. Creative direction and non-negotiable rule

Avarra is not one kingdom with nine differently coloured biomes. It is a continent-and-island world containing sovereign realms with different histories, laws, cultures, architecture, livelihoods, military doctrines, faith traditions, political tensions and relationships with the Shattered Heart.

Every realm has:
- A sovereign ruler and a defined succession / regency rule.
- A royal household, court, ministers, military command and local civic leadership.
- A capital, secondary towns, villages, ports/outposts and working districts.
- Distinct clothing, architecture, food, music, naming patterns, festivals, crafts and visual motifs.
- Its own named NPC cast. No copy-pasted king, blacksmith, healer, merchant, guard captain or quest-giver across all realms.
- A population with different occupations and social classes: nobles, officials, artisans, farmers, labourers, traders, scholars, scouts, soldiers, carers and children represented safely.
- Local conflicts that connect to the main mystery but do not all repeat the same “corrupted monster” plot.
- NPC schedules, family/relationship networks, personal goals, memory and bounded autonomy.
- A local quest web, regional boss/major threat, settlement projects and unique materials/recipes.
- Diplomatic relationships with other realms: treaties, trade, disputes, alliances, border claims and historical grievances.

**No universal NPC reskinning:** A role may exist in many places (every settlement needs a smith), but each individual must have a unique identity, biography, appearance brief, voice style, routine, relationships, goals and local story. Reuse systems and animation rigs where sensible; never reuse characters or narrative arcs as filler.

## 2. World political map — nine sovereign realms

The nine regions in the existing story design become nine sovereign realms or politically distinct territories. The names below are proposed canon for this expanded design and can be revised before content production.

| Realm | Geography | Government | Capital / seat | Core identity |
|---|---|---|---|---|
| Haven Isles | Starter archipelago, fertile coves and old shrine | Island council under a hereditary Warden-Protector | Havenstead | Recovery, seafaring, community and the first clues |
| Verdant Reach | Ancient forest, rivers, orchards and ranger roads | Crown advised by grove-keepers and elected village moot | Thorncrown | Stewardship, law of the forest, tracking and living ecology |
| Embercrag Dominion | Volcanic highlands, mines, foundries and ash valleys | Forge-throne with a council of guilds and clans | Cinderhold | Craft, engineering, mining, duty and industrial power |
| Sunken Veil Concord | Flooded lowlands, lagoons, canals and drowned ruins | Tide-concord of city-states led by an elected First Navigator | Lyr-Talas | Navigation, scholarship, trade, memory and water engineering |
| Frostveil Crownlands | Taiga, glaciers, snow plains and mountain passes | Crown with a winter assembly of holds | Skallgard | Endurance, hospitality, oath-keeping and frontier survival |
| Duskfen Marches | Marsh, peatlands, medicinal groves and fog channels | Marshwarden elected by a compact of settlements | Mirewatch | Healing, adaptation, secrets, ecology and difficult compromises |
| Skyroot Aerie | Giant canopy, cliffs, high bridges and wind routes | Several cliff-holds bound by a rotating High Perch | Aeralis | Traversal, observation, couriers, aerial craft and freedom |
| Hollow Below | Deep subterranean cities, caverns and ancient machine halls | Deliberative Assembly of Deep Houses | Veyr-Khal | Ancient engineering, memory, stonecraft and contested history |
| Heartfall Reach | Broken central plateau, old citadel and Heart network | Contested territory; no universally recognised monarch at the start | Heartfall Citadel | Endgame truth, legacy, competing claims and the future of Avarra |

These are nine political identities, not nine disconnected game instances. The player can travel between them through roads, sea lanes, mountain passes, lifts, tunnels and discovered routes. Some borders are guarded or dangerous, but never exist only as invisible level walls.

## 3. Realm dossiers and original ruling casts

### 3.1 Haven Isles — the first home

**Government:** The Haven Council manages daily matters. The Warden-Protector is a ceremonial and emergency office descended from the keepers of the first shrine. The office is currently vacant in practice; the council governs until the island's old charter is understood.
**Capital:** Havenstead, a harbour village growing around the restored homestead.
**Culture:** Practical coastal clothing, repaired boats, shared meals, weather lore, seed exchanges and lantern nights. Buildings use pale timber, stone foundations, sailcloth and reclaimed ship parts.
**Livelihoods:** Fishing, farming, boat repair, orchard work, coastal gathering, small-scale mining and courier work.
**Conflict:** The island's council hides disagreement over whether the old shrine should be reopened. Some fear the Heart will bring prosperity; others remember the last disaster.

**Sovereign office / principal NPCs**
- **Mira Vale — field guide, not ruler.** Existing canon character. Her missing memories link her to a former Warden mentor. She helps the player but cannot speak for the council.
- **Bram Tidewell — Harbour Keeper.** Controls harbour schedules and safety notices, not the island's treasury. His brother's boat vanished after following a false lighthouse signal. Personal arc: investigate the signal, recover the boat's log, decide whether to reopen the northern route.
- **Kessa Rowan — watch captain.** Responsible for patrol rotations and emergency response. She distrusts rumours and wants proof before sending residents into danger. Arc: uncover why an old watchtower was abandoned.
- **Elira Moss — communal-field steward.** Coordinates crop rotation and seed resilience. Her conflict is whether to share scarce seed stock with a neighbouring island.
- **Tovan Ashford — smith.** Existing canon character; repair the forge bellows and investigate missing ore shipments.
- **Sella Fen — herbalist.** Existing canon character; studies the tainted spring and residents' symptoms.
- **Orin Wren — cartographer.** Existing canon character; maps reefs, footpaths and old shrine markers. He is not omniscient: maps update only after verified surveys.
- **Council Speaker Maelin Shore — civic leader.** Elected by household representatives for a fixed term. Balances food, repairs, harbour safety and shrine policy. Arc: a council vote is threatened by forged evidence.

**Player relationship:** The player begins as a resident/helper, not a chosen monarch. Trust is earned through reliable work and evidence. The player does not automatically inherit a throne.

### 3.2 Verdant Reach — the forest crown

**Ruler:** Queen Aveline Thorne, called the Root-Crowned. She inherited a fractured crown after her predecessor authorised logging near a sealed grove. She is patient in public, privately afraid that restraint will be mistaken for weakness.
**Capital:** Thorncrown, built around living trees without cutting the oldest trunks.
**Government:** Queen, Keeper of Boughs (ecological authority), Trail Marshal (ranger command), and a village moot that can challenge royal forest decrees.
**Culture and look:** Layered barkcloth, woven green-gold fibres, carved wood, living bridges, seed festivals, quiet bells and trail-marking traditions.
**Economy:** Timber under strict quotas, fruit, medicinal plants, resin, crafted bows, scouting services and river trade.
**Political fault line:** Village farmers need cleared land; grove-keepers insist that old root systems must remain protected.

**Unique NPC cast**
- **Queen Aveline Thorne — sovereign.** Wants to restore trust between villages and grove-keepers. Her private story concerns a signed order she regrets.
- **Prince Caelan Thorne — heir apparent.** Wants to prove himself as a ranger rather than inherit authority without merit. Can become a field ally after a trust quest.
- **Keeper Ysra Rootspeaker — senior grove-keeper.** Communicates through ecological signs and carefully recorded observations; she is not a magical all-knowing oracle.
- **Marshal Fenric Vale — Trail Marshal.** Runs patrols and missing-traveller investigations. He has a rivalry with a local poacher who once saved his life.
- **Nima Reedwhistle — river ferrier.** Knows seasonal currents and smuggling paths. Her story explores whether to expose a family member.
- **Beren Oakhand — bridgewright.** Repairs living bridges and teaches safe traversal. His apprentice has disappeared into a restricted grove.
- **Talia Voss — royal archivist.** Maintains witness accounts of the Sundering; she suspects two official records were deliberately altered.
- **Rook and Lysa — sibling foragers.** One wants to commercialise rare herbs; the other wants to protect their habitat. Their choices can split their partnership.

**Regional arc:** The player investigates a forest beacon that is failing because three villages disagree about water rights. The solution is negotiation plus fieldwork, not simply killing a monster.

### 3.3 Embercrag Dominion — the forge-throne

**Ruler:** High Thane Dagrim Voln, elected from the forge-clans for a long but reviewable term. He is an exceptional engineer and poor diplomat. His authority depends on a binding compact with the guilds.
**Capital:** Cinderhold, terraced into a volcanic caldera with heat channels and protected foundries.
**Government:** High Thane, Guild Assembly, mine-safety office and clan stewards. No single guild may control all ore routes.
**Culture and look:** Dark basalt, copper, heat-treated glass, heavy aprons, clan marks, forge hymns and public craft trials.
**Economy:** Mining, metalwork, stonecutting, heat-resistant ceramics, machinery and caravan protection.
**Political fault line:** The Dominion needs ore and energy, but deeper extraction risks destabilising old sealed chambers.

**Unique NPC cast**
- **High Thane Dagrim Voln — sovereign.** Wants the Dominion to remain independent without reopening unsafe deep shafts.
- **Thane's daughter Runa Voln — survey engineer.** Opposes her father's caution and believes a safe route exists. Her arc asks whether evidence can change a family policy.
- **Master Smith Hadrik Coalvein — guild elder.** Judges craft quality and protects apprentices. He fears a forged masterwork is being used to discredit his guild.
- **Mara Flint — mine-safety inspector.** Records cave stress, ventilation and missing workers. She refuses to approve a shaft without independent measurements.
- **Jorek Bellows — travelling repairer.** Repairs tools and pumps in remote camps; owes a debt to a caravan family.
- **Vessa Cinderglass — glasswright.** Creates lenses and heat shields. She is trying to reconstruct a lost optical design from fragments.
- **Captain Torv Redmantle — ash-road commander.** Protects convoys and has to choose between guarding trade or evacuating a threatened settlement.
- **Pell — young apprentice.** A talented but impatient craft learner whose mistakes can cause a workshop incident if the player ignores warning signs.

**Regional arc:** The player traces ore shortages to a dangerous shaft, uncovers falsified safety records and helps decide whether to close, reinforce or reroute extraction. All solutions have different economic and political consequences.

### 3.4 Sunken Veil Concord — the tide cities

**Ruler:** First Navigator Ilyra Sen, elected by the member city-states for a limited term. She is a master navigator who believes accurate records prevent war.
**Capital / seat:** Lyr-Talas, a canal city of raised walkways, floating markets, tide gates and archive towers.
**Government:** First Navigator, city delegates, harbour courts and a neutral charting academy.
**Culture and look:** Blue-green glazed tile, layered waterproof cloth, shell inlay, floating lanterns, tide calendars, public map rooms and boat processions.
**Economy:** Shipping, fishing, diving, salvage, water engineering, cartography, pearls and preserved foods.
**Political fault line:** Salvage rights to drowned ruins are disputed. One city wants commercial access; another treats the ruins as protected graves.

**Unique NPC cast**
- **First Navigator Ilyra Sen — sovereign.** Tries to keep the Concord neutral while rival cities weaponise old maps.
- **Delegate Oren Pell — representative of the salvage city.** Wants controlled access to the ruins; secretly fears his city's debt will force reckless extraction.
- **Archivist Neris Quill — keeper of tide records.** Finds discrepancies in the official flood chronology.
- **Captain Sava Mirel — deep-route pilot.** Knows safe diving windows and refuses to take inexperienced crews into unstable currents.
- **Teren Bluewake — lock engineer.** Maintains canals and tide gates; his apprentice has been altering flow markers for an unknown patron.
- **Lio and Amara — rival pearl divers.** Compete professionally but share responsibility for a damaged rescue bell.
- **Doctor Vey Ansel — water physician.** Investigates a disease affecting one canal district and insists on evidence before blaming the Blight.
- **Mako — salvage broker.** Offers leads, but every recovered object needs provenance and lawful ownership.

**Regional arc:** A tide gate is being manipulated to expose a sealed archive. The player must map water flow, question witnesses and choose a lawful recovery route.

### 3.5 Frostveil Crownlands — the winter holds

**Ruler:** Queen Sigrun Eir, known as the Hearth Queen. She became ruler after negotiating peace between three rival holds. She is warm to guests but uncompromising about broken oaths.
**Capital:** Skallgard, a stone-and-timber fortress town protected by beacon lines.
**Government:** Queen, winter assembly of hold leaders, caravan wardens and a public hearth council.
**Culture and look:** Layered wool, carved antler motifs (from naturally shed materials), blue stone, heated communal halls, story nights and beacon ceremonies.
**Economy:** Fur and wool from managed herds, ice fishing, hardy crops, stonework, cold-weather equipment and mountain caravans.
**Political fault line:** A hold wants to abandon a remote settlement after repeated storms; another insists that leaving it would break an old rescue oath.

**Unique NPC cast**
- **Queen Sigrun Eir — sovereign.** Wants the holds to share responsibility for frontier safety.
- **Jarl Edda Varg — leader of the North Hold.** Practical and blunt; supports evacuation if supplies cannot be guaranteed.
- **Prince Halvar Eir — royal scout.** Wants to rescue every stranded traveller and overextends his patrols.
- **Beacon Keeper Anja Sol — maintains the warning network.** Her father disappeared during a whiteout, and she believes one beacon is being deliberately extinguished.
- **Rurik Snowmender — caravan master.** Plans supply routes and keeps a ledger of every rescued traveller.
- **Sister Bryn Hearthward — keeper of the communal hall.** Organises food and shelter, and remembers who helped during past winters.
- **Tove Icewright — bridge and sled engineer.** Designs safe crossings over frozen rivers.
- **Mikkel — young herder.** Knows animal migration signs but is afraid to contradict an influential hold leader.

**Regional arc:** A caravan is stranded and the beacon network has conflicting reports. The player must rescue people, establish the true route and help the holds decide how to maintain remote settlements.

### 3.6 Duskfen Marches — the marsh compact

**Ruler:** Marshwarden Othra Venn, chosen by a compact of settlements. Her authority is strongest during emergencies and must be renewed by public review. She is a careful listener who has hidden the true cost of an old cleansing ritual.
**Capital:** Mirewatch, built on raised timber platforms and stone causeways.
**Government:** Marshwarden, settlement delegates, healers' circle and waterway wardens.
**Culture and look:** Reed-woven structures, amber lamps, layered waterproof coats, herbal dye, floating gardens, quiet boat bells and oral histories.
**Economy:** Medicinal plants, peat alternatives, fishing, fungi, dyes, reedcraft, remedies and guided marsh travel.
**Political fault line:** A cleansing project may save the main waterway but damage a rare habitat and displace a small settlement.

**Unique NPC cast**
- **Marshwarden Othra Venn — sovereign office holder.** Must balance public health, habitat protection and trust.
- **Healer Dema Silt — senior field medic.** Keeps careful case records and challenges superstition with observation.
- **Warden Pellan Reed — waterway patrol leader.** Knows hidden channels but is protecting a smuggler who once saved his patrol.
- **Iven Mossglass — fungus cultivator.** Develops safe growing methods and worries about a dangerous strain being sold as medicine.
- **Suri Fenlight — lantern-maker.** Her lights mark safe paths; she wants to find the person copying her designs to lure travellers.
- **Noll — ferryman and storyteller.** Knows local family histories but sometimes confuses rumour with witness testimony.
- **Asha Vennel — habitat keeper.** Opposes a proposed drainage project because it would destroy nesting grounds.
- **Tamm — apprentice remedy-maker.** Wants to become a healer and must learn that not every plant mixture is safe.

**Regional arc:** A poisoned water channel has three plausible causes. The player gathers samples, interviews residents and chooses a remedy with ecological trade-offs.

### 3.7 Skyroot Aerie — the high holds

**Ruler:** High Perch Kaelis Ardent, selected by the cliff-holds for a rotating term. The office is earned through a public route-and-rescue trial, not hereditary succession.
**Capital / seat:** Aeralis, a chain of cliff platforms, canopy bridges, lift stations and wind docks.
**Government:** High Perch, hold speakers, courier guild and route safety wardens.
**Culture and look:** Light layered fabrics, climbing harnesses, wind chimes, painted route marks, suspended gardens and open-air workshops.
**Economy:** Courier routes, glider craft, ropework, canopy farming, rare timber, wind instruments and aerial surveying.
**Political fault line:** A new lift system would connect isolated holds but may damage a nesting corridor and give one guild control over travel.

**Unique NPC cast**
- **High Perch Kaelis Ardent — sovereign.** Values safe access and transparent route rules.
- **Route-Master Varo Kest — chief surveyor.** Maintains bridge and lift maps; hides an old route failure that cost a friend their career.
- **Luma Aster — glider-maker.** Builds and repairs gliders; seeks a missing design notebook stolen by a former partner.
- **Tarek Windstep — rescue captain.** Leads high-altitude rescue teams and is suspicious of untested shortcuts.
- **Elior Finch — canopy farmer.** Grows crops in suspended gardens and experiments with wind-resistant irrigation.
- **Sera Kestrel — courier.** Knows the fastest routes and must decide whether to reveal a secret message network.
- **Old Nema — bell keeper.** Maintains warning chimes and recognises dangerous wind patterns.
- **Pavi — young climber.** Wants to join the route wardens but keeps taking reckless solo climbs.

**Regional arc:** A lift network fails during a migration season. The player surveys routes, protects nesting areas and negotiates a fair access plan.

### 3.8 Hollow Below — the deep houses

**Government:** The Assembly of Deep Houses, where each house controls a civic responsibility rather than owning the whole underground. A First Delver is elected to coordinate emergency decisions.
**Ruling office:** First Delver Veyra Khol, an engineer and historian who believes the ancient machines should be studied before they are restarted.
**Capital:** Veyr-Khal, a layered underground city around a dormant transit engine.
**Culture and look:** Basalt halls, mineral glass, etched metal, echo chambers, subterranean gardens, resonant instruments and carefully marked safe tunnels.
**Economy:** Stonecraft, machinery, rare minerals, underground agriculture, engineering, surveying and repair services.
**Political fault line:** One Deep House wants to restart an ancient transit engine; another believes it is connected to the Sundering.

**Unique NPC cast**
- **First Delver Veyra Khol — elected leader.** Must prevent the houses from turning a technical dispute into civil conflict.
- **Archivist Dorrin Slate — keeper of machine records.** Has found a maintenance log that contradicts the official account of the Sundering.
- **Engineer Nahl Orvek — transit specialist.** Wants to restart the engine and accepts more risk than Veyra considers responsible.
- **Miraq Stonevoice — tunnel guide.** Knows safe routes by sound and is losing hearing in one ear.
- **Tessa Glowroot — underground gardener.** Protects the light-garden and discovers a crop growing where no seed was planted.
- **House Speaker Korr — political organiser.** Wants control of the engine project for his house, but has legitimate concerns about unequal resource access.
- **Rell — apprentice mechanic.** Brilliant at repair, careless with safety locks and desperate to prove himself.
- **Nara Echo — oral historian.** Collects testimony from workers and families rather than relying only on royal archives.

**Regional arc:** A transit engine begins activating without a command. The player compares machine logs, witness accounts and physical evidence before choosing a safe shutdown or controlled test.

### 3.9 Heartfall Reach — the disputed heartland

**Political status:** No single recognised monarch at the start. Three claimants and several local authorities dispute legitimacy. The player must not simply be handed the throne.
**Seat:** Heartfall Citadel, a damaged fortress-city around the exposed Heart network.
**Culture and look:** Mixed architectural remains from earlier ages, repaired stone, abandoned royal banners, warding mechanisms and contested memorials.
**Economy:** Expedition logistics, relic research, repair work, guarded trade and controlled access to dangerous ruins.
**Political fault line:** Who has the right to control the Heart: the old royal line, the surviving Warden order, or a new compact of settlements?

**Competing leaders and unique NPCs**
- **Lady Sereth Vaun — claimant of the old crown.** Believes a lawful heir is necessary to prevent civil war. Her proof of lineage is incomplete.
- **Commander Edrik Sol — leader of the Citadel Guard.** Maintains order but refuses to endorse any claimant without a public process.
- **Warden-Archivist Ilyon Marr — surviving keeper.** Knows the Heart's safeguards and fears every faction wants to use it.
- **Speaker Amaya Rell — representative of the free settlements.** Wants a charter that prevents one ruler from controlling the Heart.
- **Dr. Cael Vey — researcher.** Studies the Blight and may be hiding a failed experiment.
- **Nessa Crow — ruins guide.** Knows smuggler routes through the Citadel and wants to rescue people trapped by the political blockade.
- **Brother Olan — memorial keeper.** Preserves names of those lost in the Sundering; his records challenge all three claims.
- **The Quiet Envoy — identity initially unknown.** Carries messages between factions; their allegiance is revealed through evidence, not random dialogue.

**Regional arc:** The player uncovers the actual chain of events behind the Sundering and helps establish the future governance of the Heart. Multiple endings may determine a crown, council or Warden compact, but the shared world must converge on a server-authored public outcome per world shard/season. No player can unilaterally rewrite shared canon.

## 4. NPC identity specification — every named character

Every named NPC must have a versioned profile with these fields. A name and a dialogue line are not enough.

1. Stable NPC ID and realm/settlement ownership.
2. Full name, aliases, age band (avoid unnecessary exact age), pronouns where authored, visual silhouette and distinguishing details.
3. Occupation, employer/faction, social role and economic function.
4. Home, workplace, route graph, safe fallback location and access permissions.
5. Daily/weekly schedule with day/night, weather, danger, festival and emergency variants.
6. Personality traits, values, fears, habits, skills, limitations and speech style.
7. Family, friends, rivals, mentors, dependants and faction relationships.
8. Short-term needs, long-term goals and personal secret (if any).
9. Personal story arc: introduction, inciting event, investigation, choice, consequence, resolution and optional epilogue.
10. Knowledge boundary and evidence provenance: what they know, how they learned it and what they cannot know.
11. Memory policy: important promises, witnessed events, player help/harm, public notices and story milestones only; bounded structured records.
12. Player interaction rules: dialogue topics, services, commissions, relationship thresholds and safe refusal states.
13. Economy permissions: approved shop/commission tables only; no direct wallet writes, minting, arbitrary discounts or duplicate item creation.
14. Combat/evacuation behaviour, if relevant; protected NPCs must not be griefable.
15. Animation, voice/audio direction, clothing variants and accessibility/readability notes.
16. Content version, localization keys, QA status and implementation status.

### NPC population tiers

- **Tier A — Sovereign / major story cast:** deeply authored, persistent schedule, multiple story stages, relationships, voice direction and tested player consequences.
- **Tier B — Named settlement residents:** distinct identity, occupation, routine, one or more storylets, local relationships and service role.
- **Tier C — Working population:** procedurally assembled from approved regional name/appearance/occupation sets, with persistent IDs only when needed. They must not impersonate Tier A characters or invent canon.
- **Tier D — Crowd ambience:** low-cost non-interactive crowd representation. No persistent inventory, quest authority or economic actions.

A realm must not be populated with hundreds of fake “unique” NPCs that share the same schedule and dialogue. Start with a small but memorable cast and grow it after performance budgets are proven.

## 5. Political simulation and inter-kingdom relations

Each realm tracks authored political variables, not unrestricted AI opinions:
- Diplomatic state: neutral, treaty, trade accord, strained, embargo, border dispute or open conflict (war requires separate design approval).
- Trade routes: open, seasonal, disrupted, guarded or closed for a documented reason.
- Public trust in ruler/council, food security, infrastructure condition, safety and faction influence.
- Succession state: stable, disputed, regency or election cycle.
- Regional crisis flags: drought, blight outbreak, damaged route, missing caravan, machine failure or monster migration.
- Treaty and promise records with dates, witnesses and expiry/review rules.

NPCs may propose actions from a finite, server-approved list: attend council, patrol a route, deliver supplies, close a shop, request repairs, escort a caravan, publish a notice, evacuate a danger zone or open a dialogue branch. They cannot start wars, assassinate rulers, seize player property, rewrite laws or change shared canon without authored event approval.

Public political outcomes must be consistent for all players sharing the same world. Personal trust and quest branches can differ per player. If the game later uses multiple world shards, each shard has its own clearly identified public-state timeline; characters must not jump shards to exploit different outcomes.

## 6. Distinctive kingdom content matrix

Every realm needs content that cannot be swapped with another realm without breaking its identity.

| Realm | Signature profession/craft | Signature traversal | Signature social event | Signature conflict |
|---|---|---|---|---|
| Haven Isles | Boat repair, coastal farming | Reefs, small boats, tide paths | Lantern harbour night | Council dispute over shrine |
| Verdant Reach | Bowcraft, living-bridge work | Forest canopy and river ferries | Seed and orchard festival | Land use vs grove protection |
| Embercrag | Forging, heat engineering | Ash passes and mine lifts | Public craft trial | Unsafe extraction vs livelihoods |
| Sunken Veil | Diving gear, water mechanisms | Canals and submerged routes | Tide-chart regatta | Salvage rights and protected ruins |
| Frostveil | Cold-weather gear, sled craft | Glacier passes and beacon routes | Hearth oath gathering | Evacuation vs frontier duty |
| Duskfen | Remedies, reedcraft, fungi | Marsh boats and raised causeways | Floating lantern remembrance | Water cleansing vs habitat |
| Skyroot | Gliders, ropework, wind instruments | Lifts, canopy bridges and gliding | High-wind route trial | Access infrastructure vs nesting habitat |
| Hollow Below | Machinery, stonecraft | Vertical shafts and transit rails | Echo archive remembrance | Restart ancient engine or seal it |
| Heartfall | Warden devices, relic restoration | Broken citadel and Heart conduits | Memorial assembly | Who governs the Heart |

## 7. World-scale and population design

The previously discussed 1,000 km² is a proposed long-term target, not existing map content or measured capacity. Define it as **traversable/explorable surface area** only after a geographic map and content-density study. Underground, underwater and vertical layers are additional playable volume and must be reported separately rather than silently double-counted.

Do not fill area with empty terrain. Every travel corridor needs a reason to exist: settlement, resource ecology, landmark, route choice, hidden story, wildlife habitat, event space or tactical encounter. Use region streaming, LOD, asset budgets, server cell handoff and interest management. A large map is not proof of MMO capacity.

Population targets must be derived from playtests:
- Set a believable population range per settlement and visible crowd density by time of day.
- Simulate only nearby important NPCs at high fidelity.
- Use coarse schedule transitions for distant residents.
- Use deterministic aggregate simulation for inactive settlements.
- Persist only meaningful state changes; avoid one database write per NPC tick.
- Measure CPU, memory, network updates, persistence writes, pathfinding and mobile frame time before increasing NPC counts.

## 8. Server-authoritative living NPC architecture

Use four layers:
1. **Authored identity and narrative:** reviewed profiles, dialogue nodes, schedules, quest arcs and canonical facts.
2. **Decision layer:** finite-state machines/behaviour trees for safety-critical behaviour; utility scoring to choose among allowed goals.
3. **Simulation layer:** navigation, work, social interaction and coarse offline transitions based on time, weather, danger and settlement state.
4. **Persistence and validation:** server-owned NPC state, event log, relationship flags, inventory/service stock and idempotent actions.

Hard restrictions:
- NPCs never access account credentials, private messages or private player data.
- NPCs cannot mint NOVARA, directly modify wallets, duplicate inventory, invent item definitions or complete unearned quests.
- Shop stock and prices come from versioned server tables; no arbitrary AI pricing.
- Dialogue generation, if ever added, is presentation-only, grounded in approved facts and filtered. It cannot execute tools or change game state.
- Important public events use deterministic server rules and audit logs.
- NPC navigation respects protected areas, safe paths and evacuation rules.
- Offline simulation is bounded and cannot punish players for being away.
- NPC death/permanent removal is not enabled in the initial release; no soft-locking main quests.

## 9. Content production and implementation phases

**Phase 0 — canon and map lock**
- Approve realm names, geography, political map, travel connections and world-size measurement.
- Create a master faction/treaty timeline and naming/style guide.
- Audit current story and NPC files; preserve Mira, Tovan, Elira, Sella, Bram, Orin and Kessa as Haven Isles residents.
- Create unique cast rosters and relationship graphs for each realm.

**Phase 1 — Haven Isles vertical slice**
- Implement Mira and Tovan first, then the rest of the Haven cast.
- Add one council dispute, one harbour investigation, one settlement project and one local event.
- Prove schedule persistence, safe navigation, dialogue knowledge boundaries and two-player public-state consistency.

**Phase 2 — Verdant Reach**
- Add Queen Aveline's court, forest villages, village moot, ranger patrols and the water-rights story.
- Build the first sovereign/court relationship graph and diplomatic state.
- Test cross-realm travel and NPC state handoff.

**Phase 3 — realm template, not NPC copy template**
- Reuse engineering tools, schema, animation systems and QA harnesses.
- Author every realm's government, characters, local conflicts, schedules, economy and visual language independently.
- Add realms one at a time only after acceptance gates pass.

**Phase 4 — inter-kingdom politics**
- Add treaty, trade, border, council and succession event systems.
- Ensure public outcomes are consistent and reversible only through authored story decisions.
- Test exploits, offline simulation and recovery after server restart.

**Phase 5 — full-world expansion**
- Add remaining regions, capitals, sub-settlements, travel routes, dungeons and unique story arcs.
- Scale population and land only from measured performance.
- Profile on real Android devices and actual server load; do not infer mobile performance from desktop browser tests.

## 10. Acceptance checklist — a kingdom is not complete until

- [ ] It has a unique political identity, government, ruler/leadership and succession rule.
- [ ] Its capital and settlements have distinct architecture, layout, services and livelihoods.
- [ ] Its major NPCs have complete profiles and non-duplicated personal stories.
- [ ] Its working population has believable schedules and role diversity.
- [ ] Its factions and diplomatic relationships have server-authored rules.
- [ ] It has a signature quest chain, social event, profession/craft and traversal mechanic.
- [ ] Its regional threats and capstone encounter are distinct and learnable.
- [ ] Public outcomes are consistent for all players in the same world.
- [ ] Personal relationship/story state persists across logout and server restart.
- [ ] NPCs cannot mint NOVARA, duplicate items or access private player data.
- [ ] Mobile performance, server CPU/memory/network/database budgets and security tests pass.
- [ ] The realm is marked playable only after staging verification; design documents alone never count.


## 12. Kingdom territories — villages, hamlets and the countryside

A kingdom is not just its capital and a few quest hubs. Its full territory must feel inhabited between major destinations. Each realm's territory plan must include:

- **Capital city:** royal/civic quarter, residential districts, market, workshops, temple/shrine or cultural centre, garrison, gates/harbour and service alleys.
- **Secondary towns:** specialised trade and craft centres with their own local councils, markets, inns, workshops, clinics and guards.
- **Villages outside the capital:** farming villages, orchard/forestry villages, fishing villages, herding villages, quarry/mining villages and specialist craft villages. Each has a named local head or council, a distinct layout and a local problem.
- **Hamlets and homesteads:** scattered family farms, ranches, mills, apiaries, sawmills, fishing huts, isolated cottages and seasonal camps along roads, rivers, coasts and forest edges.
- **Frontier settlements:** border villages, ranger lodges, watchtowers, caravan stops, rescue shelters, road stations and guarded passes.
- **Remote locations:** ruins, abandoned settlements, shrines, caves, mines, underground stations, hidden coves, camps and dangerous exploration sites.
- **Shared infrastructure:** roads, bridges, ferries, ports, canals, lifts, beacon networks, aqueducts, wells, granaries, depots and public notice boards.

### Minimum settlement layout per populated realm

The following is a **worldbuilding target**, not a claim that these places already exist in the game:

| Settlement type | Minimum count | Planning population per place | Subtotal |
|---|---:|---:|---:|
| Capital | 1 | 3,000 | 3,000 |
| Secondary towns | 3 | 1,000 | 3,000 |
| Villages beyond the capital | 8 | 300 | 2,400 |
| Frontier / specialist outposts | 4 | 100 | 400 |
| Hamlets, homesteads and rural camps combined | several clusters | 1,200 total | 1,200 |
| **Minimum realm population** | **at least 16 named settlement nodes plus rural clusters** |  | **10,000** |

These are planning averages. A fishing village may be smaller and a mining town larger; the realm total and believable services must still work. Do not place all villages beside the capital: distribute them across the realm and connect them with believable roads, trails, rivers, sea routes, passes or lifts. Some locations can be seasonal or abandoned, but they do not count toward the minimum living population.

### Realm-specific village and outpost identities

- **Haven Isles:** outer-island fishing villages, orchard hamlets, lighthouse hamlets, boatyards, reef shelters and small farming coves. Boats and ferries connect the archipelago.
- **Verdant Reach:** canopy villages, river-ferry villages, orchard communities, ranger lodges, grove-keeper sanctuaries and forest-edge farmsteads.
- **Embercrag Dominion:** mining villages, smelter towns, quarry camps, ash-road caravan stops, forge-clan hamlets, ventilation stations and mountain watch forts.
- **Sunken Veil Concord:** canal villages, stilt settlements, floating market moorings, fishing docks, diving camps, lock-keeper hamlets and dry-ground refuge towns.
- **Frostveil Crownlands:** snowbound hold villages, herding hamlets, ice-fishing camps, beacon settlements, mountain inns, rescue shelters and seasonal caravan stations.
- **Duskfen Marches:** reed villages, floating homesteads, medicinal-garden hamlets, ferry settlements, raised causeway posts, habitat-keeper camps and safe-water stations.
- **Skyroot Aerie:** cliff villages, canopy hamlets, suspended farms, rope-bridge stations, glider docks, wind-beacon posts and high-altitude rescue shelters.
- **Hollow Below:** deep-house districts, underground market towns, cavern garden villages, mine settlements, transit stations, ventilation posts and sealed archaeological camps.
- **Heartfall Reach:** contested outer villages, refugee-founded settlements, ruined hamlets being restored, guard posts, expedition camps, memorial communities and neutral trade shelters. Because its sovereignty is disputed, local councils may govern where no ruler is accepted.

No village is just a decorative cluster of houses. Each inhabited settlement needs a reason to exist, a local authority, services appropriate to its size, resource links, a distinct visual identity, resident routines and at least one local story or evolving situation.

## 13. Minimum population and NPC-count policy

### Recommended minimum population

Set the **design minimum at 10,000 inhabitants per populated realm**. Across the nine planned realms, that is a long-term fictional population floor of **90,000 residents**. This is a worldbuilding population target, not 90,000 fully simulated agents running at once and not a current implemented count.

For the disputed Heartfall Reach, count residents living in its settlements and camps even though it does not begin with a recognised monarch. If later canon changes its political status, do not silently change its population accounting.

### Population means residents, not online players

Keep these numbers separate in all planning and performance reports:

1. **Lore population:** how many people live in the realm in the fiction.
2. **Persistent NPC records:** residents whose identity, home, occupation and important state are saved.
3. **Simulated NPCs:** residents whose schedule or coarse state is being advanced by the server.
4. **Active detailed NPCs:** nearby NPCs currently using full navigation, interaction and animation.
5. **Visible crowd representations:** low-cost distant figures used to make streets feel populated.
6. **Online players:** real human players, counted separately and never included in NPC population.

### Per-realm content targets

For a fully authored realm, target:
- **10,000 minimum lore residents** distributed across its capital, towns, villages, outposts and rural clusters.
- **At least 100 handcrafted named NPCs** per realm as the long-term content target: around 20–30 major story / leadership characters and 70–80 supporting residents with distinct local stories, services or relationships.
- Remaining residents are generated from realm-specific, reviewed identity/occupation/name/appearance libraries and receive stable IDs only when persistence is needed. They must have coherent homes, jobs and schedules; they are not all expected to have bespoke cinematic questlines.
- Start implementation with a smaller tested cast (Mira and Tovan first in Haven Isles), then expand in measured content batches. Do not create 900 named NPCs in one untested database import.

Across nine realms, the long-term target is at least 900 handcrafted named NPCs and 90,000 lore residents. These are scope targets and must be staged; they are not present-day implementation facts.

### Runtime performance policy

Never attempt to run all 10,000 residents in one realm as full AI agents simultaneously. Use distance and importance tiers:
- Near the player: only a small measured set gets detailed pathfinding, perception, animation and dialogue.
- Same settlement but outside view: schedule and work-state simulation at a coarse interval.
- Far-away villages: deterministic aggregate changes (work output, stock, travel arrivals, weather response) with no per-frame agent simulation.
- Offline / inactive regions: bounded time-skip on demand, using server-authoritative rules and capped catch-up.
- Crowd visuals: instanced or low-cost representations, with no independent economy or quest authority.

The first vertical slice must measure actual Android frame time, memory, server CPU, network messages, database writes and pathfinding cost. Increase visible or simulated counts only after these budgets pass. The 10,000 population target must never be used as a marketing claim that 10,000 NPCs are simultaneously active.

## 14. New settlement acceptance checklist

- [ ] The settlement has a unique name, map position, realm identity and travel connections.
- [ ] Its purpose and local economy are clear (food, craft, trade, defence, transport, research or another reason).
- [ ] It has a suitable local leader or council and a defined relationship with the realm's ruler.
- [ ] Its houses and public buildings match local materials, climate and culture.
- [ ] Residents have plausible homes, jobs, schedules and routes.
- [ ] Its services and stock are appropriate to its size; tiny hamlets do not magically have every service.
- [ ] It has local resources, surrounding ecology and at least one meaningful story/event.
- [ ] It can be affected by safe, server-authored world events without being randomly erased.
- [ ] Its residents and public state persist through logout, region handoff and server restart.
- [ ] It is marked playable only after staging tests; design targets are not implementation proof.

## 15. Explicit implementation truth

This bible is a detailed worldbuilding and engineering specification committed to the existing feature branch. It does not mean nine kingdoms, sovereigns, NPC populations, politics, autonomous routines or the 1,000 km² map are already implemented. The current project prototype remains much smaller. The first implementation target is the Haven Isles slice, followed by Verdant Reach. Keep PR #211 open and unmerged; do not deploy to production or change player data without explicit approval.


## 16. Kingdom-specific monster ecology

Every kingdom must have a recognisable wildlife and monster ecology rather than one generic enemy list reskinned nine times. Species are adapted to the realm's geography, climate, food web, culture and history. Each realm needs peaceful wildlife, defensive/territorial creatures, common hostile threats, rare variants, apex predators and at least one signature boss chain. Not every creature is hostile or loot-bearing.

- **Haven Isles:** reef gliders, tideback turtles, saltwind gulls, brine-stalkers, drowned sentinels and a deep-reef apex creature. Shoreline and island species respond to tides and storms.
- **Verdant Reach:** mosshorn grazers, canopy prowlers, thornback boars, rootbound guardians and blighted grove beasts. Herds, nesting grounds and canopy routes shape encounters.
- **Embercrag Dominion:** ash goats, basalt burrowers, ember drakes, slag-shell crawlers and ancient forge guardians. Heat, ashfall and underground vents affect habitat.
- **Sunken Veil Concord:** lantern eels, glassfin shoals, reed lurkers, drowned couriers and abyssal leviathans. Water depth, currents and submerged ruins shape movement.
- **Frostveil Crownlands:** snowhorn herds, frost foxes, ice wraiths, avalanche brutes and glacier-bound titans. Migration and shelter matter during blizzards.
- **Duskfen Marches:** reed skippers, mire stags, bog lurkers, spore mothers and fenbound colossi. Wetlands contain both useful medicinal ecology and dangerous predators.
- **Skyroot Aerie:** windrays, cliff striders, cloud-nesting drakes, storm harriers and ancient sky guardians. Vertical traversal and wind conditions are part of encounters.
- **Hollow Below:** cave moths, crystal grazers, blind delvers, echo stalkers and deep-earth wardens. Light, sound, tunnels and subterranean food webs matter.
- **Heartfall Reach:** displaced wildlife, fractured wardens, blight-touched variants and relic guardians. Creature behaviour reflects contested territory and the Heart's corruption.

These are original working species concepts, not a claim that the creatures are already modelled or playable. Final names, visual designs, stats, drops and populations require authored content review and implementation tests. Avoid copying protected creature designs from other games.

## 17. Monster identity, life simulation and behaviour contract

Every species profile must define: canonical name and pronunciation; stable species ID; optional individual name and stable instance ID; size and silhouette; habitat and territory; diet and food sources; water/rest needs where relevant; active hours; social structure (solitary, pair, herd, pack, swarm, colony); reproduction/population rules where appropriate; senses; temperament; flee/defend/hunt behaviour; movement/navigation capabilities; weather and season responses; combat telegraphs and phases; status effects; resistances and vulnerabilities; taming/training eligibility; drops and harvesting rules; ecological role; lore; animation/audio needs; server permissions; despawn/persistence policy; and QA status.

Realistic does not mean every creature needs expensive individual AI. Use three bounded tiers:
1. Near player: a small measured number receive detailed perception, navigation, animation, combat and social behaviours.
2. Nearby region: coarse goals such as grazing, resting, hunting, nesting, patrolling, fleeing and migrating, updated at controlled intervals.
3. Distant/inactive region: deterministic population summaries and bounded time-skip; persist only meaningful changes.

Ecology guardrails: prey and predator populations have caps and recovery rates; no infinite breeding or loot farms; no region-wide extinction from one player's actions; safe catch-up after server downtime; habitat and migration links are authored; world events cannot silently erase player settlements or quest-critical species.

## 18. Player and monster relationship systems

- Players may fight hostile monsters alone or in parties, defend settlements, join public hunts, track creatures, rescue trapped wildlife, gather ecological evidence and complete non-lethal objectives.
- Only explicitly eligible species can be befriended, tamed, trained or mounted. Taming requires authored conditions and server validation; boss/story monsters are not automatically tamable.
- Monsters can fight other monsters when their species, hunger, territory, fear or world-event rules call for it. These encounters are bounded simulations, not unrestricted background combat.
- Creature drops are finite, species-specific and server-authorized. No generated dialogue or AI decision may mint drops, NOVARA or equipment.
- Players may share hunt supplies, crafted traps, food, maps and eligible monster-related items; ownership and trade restrictions still apply.
- Settlement defence events use readable telegraphs, fair contribution rules, capped spawn budgets and recovery states. Failure may change local conditions but must not permanently destroy a player's progress.

## 19. Monster content acceptance checklist

- [ ] Species has a unique approved name, silhouette, habitat and ecological role.
- [ ] Behaviour states and transitions are documented and reproducible.
- [ ] Food, rest, territory and social rules have bounded population effects.
- [ ] Combat telegraphs, counters and server-side hit validation are tested.
- [ ] Drops, taming and rewards cannot be duplicated or farmed through replay.
- [ ] Two players observe consistent shared encounter state and reward outcomes.
- [ ] Distant simulation remains within measured Android/server budgets.
- [ ] Accessibility options exist for key visual/audio combat cues.
- [ ] Content is marked playable only after assets, code and staging tests pass.

## 20. Implementation truth and rollout order

This ecology bible is a design specification, not implemented monster AI, combat, taming or a live shared ecosystem. Build the first measured slice in Haven Isles: two wildlife species (one peaceful, one territorial), one hostile pack species, one named mini-boss, one shared encounter, server-authoritative damage and duplicate-safe rewards. Then expand to Verdant Reach after staging acceptance. Keep PR #211 unmerged and production untouched until explicit approval.
