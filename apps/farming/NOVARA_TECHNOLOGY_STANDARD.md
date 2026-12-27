# NOVARA technology standard and staged game architecture

Status: architecture decision record (proposed; implementation must be validated in isolated branches).
Date: 2026-12-27

## 1. Product target

NOVARA is being developed toward an original, persistent, shared-world 3D MMORPG with an Android-first release and a possible PC client. The target includes responsive action gameplay, exploration, authored quests, bounded autonomous NPCs, server-authorized commerce, cooperative encounters, crafting and a persistent economy.

Do not promise Crimson Desert parity, one-million-player capacity, or a specific frame rate from language or engine choice alone. Those require production-quality assets, content, networking, profiling, operational capacity and real-device tests.

## 2. Approved technology direction

| Area | Default | Decision |
| --- | --- | --- |
| Future native 3D client | Unreal Engine 5 + C++ | Primary target for high-end 3D client work, subject to a playable Android vertical slice and device profiling. |
| Gameplay iteration | Unreal Blueprints + C++ | Blueprints for designer iteration and presentation; C++ for reusable, performance-sensitive and security-relevant client systems. |
| Graphics | Unreal rendering stack + HLSL where needed | Prefer engine-supported materials and rendering features first; custom shaders only for measured visual or performance needs. |
| Existing web client and APIs | TypeScript | Preserve and maintain current NOVARA systems; do not rewrite merely to change languages. |
| Multiplayer backend | Existing server-authoritative services first; Rust for isolated services only when justified | Introduce Rust incrementally for measured high-throughput services, not as a wholesale rewrite. |
| Android platform integration | Kotlin only where native Android integration requires it | Avoid duplicating game logic in Kotlin. |
| AI/NPC authoring and offline tooling | Python where useful | Runtime authority remains on trusted servers; AI output cannot directly mint currency, items or permissions. |
| Quantum computing | Research-only integration | No quantum dependency in the game runtime or gameplay roadmap. Quantum hardware is not a shortcut for graphics, physics or ordinary MMO simulation. |

## 3. Why C++ is the primary game language

Unreal Engine's core gameplay and engine extension ecosystem is C++-first. It offers mature tooling for memory, rendering, animation, physics, profiling and platform deployment. It is the most practical foundation for the proposed Unreal client.

C++ is not automatically faster in every program, and it does not guarantee high visual quality. Performance depends on architecture, algorithms, assets, memory budgets, threading, GPU workloads and profiling on target devices.

Use C++ for:
- Character controller, combat and gameplay framework.
- Replicated gameplay components and client prediction/interpolation.
- Animation integration, interaction systems and world streaming.
- Performance-sensitive simulation and platform abstractions.

Use Blueprints for:
- Quest and interaction presentation.
- UI flow, level scripting and designer-tunable parameters.
- Prototyping that can later move into tested C++ modules if profiling requires it.

## 4. Backend and multiplayer principles

The server, not the client, is authoritative for player identity, inventory, NOVARA balances, trade settlement, rewards, NPC commerce, quest completion and shared-world outcomes.

Do not put trusted economy rules in client C++ or Blueprints. A modified client must not be able to mint NOVARA, create inventory, complete a quest or alter another player's state.

Start with the existing TypeScript/Cloudflare/Supabase implementation while documenting its actual capacity limits. Add dedicated persistent game-server processes and regional orchestration when the first multiplayer vertical slice demonstrates the need. Rust may be used for isolated services such as gateway, matchmaking, session coordination or high-throughput validation after load tests show a concrete bottleneck.

Do not split the backend into microservices pre-emptively. Define service boundaries around ownership and operational needs. Every state-changing operation must have authentication, authorization, validation, idempotency, rate limits, observability and concurrency tests.

A million daily active users or hundreds of thousands of concurrent players is a future capacity target, not a verified capability. Establish staged load tests (single session, small party, hundreds, thousands, then larger controlled tests) and measure cost, latency, failure rate, database contention and recovery before claiming scale.

## 5. Staged Unreal migration; preserve the current game

### Stage A — preserve and stabilize
- Keep the current NOVARA repository, player identity, mining/wallet rules, farming state and existing APIs intact.
- Keep the current 3D web prototype usable as a reference and fallback during the Unreal client experiment.
- No production deploy, production schema change, player-data migration, balance change or destructive cleanup without explicit user approval.

### Stage B — technical proof on Android
- Create an isolated Unreal client workspace only after the repository and build environment are ready.
- Build a tiny vertical slice: launch, sign-in handoff, one controllable character, camera, one small Havenstead area, one interactable NPC, one server-validated read/write interaction.
- Package and profile on representative Android devices, including thermal behavior, frame pacing, memory, loading time, battery and network interruption.
- Keep secrets out of the client. Use short-lived authenticated sessions and server-side authorization.

### Stage C — online vertical slice
- Add two-player movement/replication, reconnect, authoritative interaction, one cooperative encounter and duplicate-safe rewards.
- Test latency, packet loss, disconnect/reconnect, replay, cheating and concurrent state changes.
- Do not add a large world or mass NPC simulation until the small slice is stable.

### Stage D — content and world expansion
- Expand region streaming, authored assets, skeletal animation, NPC schedules, quests, monster ecology and social systems.
- Use simulation tiers: nearby actors get detailed simulation; distant actors use simplified scheduled state; off-screen populations use coarse aggregate updates.
- Persist important story and economy events, not every cosmetic frame or NPC thought.

## 6. Quality gates

Every feature should include:
- Unit and integration tests for game rules.
- Server authorization and adversarial-client tests for state changes.
- Performance budgets for CPU, GPU, memory, network and storage.
- Automated build/package checks for supported Android targets.
- Device smoke tests on physical hardware before visual/performance acceptance.
- Crash/error telemetry with privacy minimization.
- A documented rollback plan for server-facing changes.

Never report emulated viewport checks as physical-device tests. Never infer real FPS or capacity from a successful build.

## 7. Mobile graphics strategy

Use scalable quality tiers rather than one fixed configuration:
- Low: reduced shadow cost, effects, draw distance and render scale.
- Medium: balanced shadows, foliage density, effects and texture resolution.
- High: higher render scale and selected visual effects where the device sustains frame pacing.
- Device thermal and memory pressure should be able to lower quality dynamically.

Use Unreal's mobile rendering capabilities and target-device profiling to choose features. Do not assume desktop-only rendering features are available or performant on Android. Visual quality must be judged from actual device captures, not editor screenshots alone.

## 8. AI NPC and economy boundary

NPC dialogue may be open-ended, but the model must operate with a defined character profile, bounded knowledge, source/provenance, relationship state and explicit uncertainty. Treat player text and model output as untrusted input.

NPCs may propose a trade, quest or action. A deterministic server-side rules engine must validate identity, permissions, stock, price, inventory, cooldown, quest prerequisites and idempotency before committing anything. Dialogue generation never directly writes balances or inventory.

## 9. Explicit non-goals

- No replacement of the existing project with a new unrelated repository.
- No automatic production deployment or player-data modification.
- No fingerprinting, face recognition or hidden biometric collection.
- No client-trusted economy or AI-created currency/items.
- No quantum-computing dependency for ordinary game rendering or simulation.
- No claim that language choice alone provides AAA graphics or MMO scale.

## 10. Decision review

Revisit this standard only when a measured prototype or platform requirement provides evidence. Prefer fewer well-supported technologies over a fashionable multi-language rewrite.
