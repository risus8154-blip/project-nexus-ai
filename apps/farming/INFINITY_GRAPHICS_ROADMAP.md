# NOVARA INFINITY 1000X — Graphics Transformation Plan

## Status

This document defines the staged implementation path for the NOVARA INFINITY visual direction. It is a technical plan, not a claim that the 3D transformation is already complete.

## User-approved direction — full 3D world

The approved visual direction is now a complete transition away from the 2.5D/pixel-art farm. The default player experience must ultimately be one continuous, fully 3D farm/island world. Pixel-art sprites, pixel tiles, billboard-style buildings/animals and 2D scene rendering are not the target and must not be used for the final world.

### Full 3D requirements

- Three.js/WebGL2 is the baseline renderer; WebGPU is optional progressive enhancement only.
- All visible world content is real 3D geometry or authored 3D assets: terrain, island coast, water, paths, buildings/interiors, fences, trees, crops, flowers, rocks, tools, furniture, market stalls, animals and player/NPC characters.
- Production assets should use glTF 2.0 / GLB with PBR materials; use KTX2 textures and Meshopt/Draco compression where they improve measured loading/memory.
- Use original NOVARA art direction, coherent scale, clean silhouettes, high-resolution textures, proper UVs, normal/roughness/metalness maps where appropriate, believable lighting and contact shadows.
- Animals require rigged or well-structured procedural animation, expressive faces, locomotion/idle states and interaction hooks. Static primitive animals are prototypes only.
- Camera supports orbit/zoom/pan with sensible limits; close zoom must retain geometry and texture detail rather than upscale tiny sprites.
- Keep the entire farm as the primary viewport. Inventory, shop, tasks, market, animal care and building controls remain contextual in-world panels/overlays, never separate dashboard pages.
- Use instancing, LOD, frustum culling, texture budgets and adaptive render quality to keep mobile Telegram WebViews usable.
- All game actions continue through existing authoritative APIs. No change to Mining, wallet, farming economy, player progress, auth or token rules.

### Migration safety

The current Phaser world remains only as a temporary compatibility fallback during migration. Do not expose the 2.5D world as the final experience. Do not remove the fallback or switch production traffic until 3D gameplay interaction parity, save/load, Telegram Android/iOS and desktop tests, accessibility and performance gates pass. This is a staged renderer migration, not permission to break working gameplay.

## Existing architecture inspected

- The current legacy farming world is rendered by Phaser 3.90 in `src/game/FarmScene.ts`; it is scheduled for retirement after full 3D parity.
- React owns the HUD, inventory, shop, market, animal management and other contextual interfaces.
- The existing Phaser world already contains authored island scenery, crops, buildings, animals, ambient effects, seasons, weather, camera navigation and movable tree/decor placement.
- The current farm scene is a working 2D/2.5D implementation. It is not yet a physically rendered 3D world.
- The farm package now includes Three.js as an isolated proof-of-concept renderer dependency; the legacy Phaser scene remains the default gameplay renderer.

## Non-negotiable preservation

1. Keep the existing Phaser scene and gameplay operational during the migration.
2. Keep Mining, Wallet, Telegram authentication, player progress, farming rules, inventory, market and server-authoritative economy unchanged.
3. Do not add new token rewards, costs, crop rules, animal rewards or progression changes as part of graphics work.
4. Keep all work on `feature/novara-farm-world-immersion` and the existing draft PR #208.
5. Do not merge or deploy to production without explicit approval.
6. No emoji artwork. Use original NOVARA assets or properly licensed assets.
7. Never describe a placeholder, static render or non-interactive preview as a completed 3D game.

## Target rendering architecture

Migrate the default world to Three.js as the full 3D renderer. Keep Phaser only as a temporary rollback/fallback until the complete 3D world passes parity and acceptance gates.

### Renderer evaluation

Evaluate Three.js with WebGL 2 as the initial broadly compatible interactive 3D path, with WebGPU as an optional enhancement only after browser/device capability testing. Keep Phaser responsible for existing gameplay until equivalent interactions have been ported and verified.

The renderer decision must be validated against:
- Telegram Android WebView and iOS WebView compatibility.
- Desktop Chromium.
- GPU memory and device thermal limits.
- Loading size and startup time.
- Touch and pointer input.
- Accessibility and reduced-motion preferences.
- Rendering fallback and recovery.

Do not add heavyweight rendering dependencies until a tested prototype demonstrates that the dependency and bundle cost are justified.

## Visual direction: Ultra Cute Realism

- Physically believable materials with warm, friendly colour grading.
- Realistic animal anatomy with expressive, charming faces.
- Natural vegetation, detailed bark, leaf shapes and gentle wind motion.
- Fresh, tactile fruit and vegetable materials with restrained surface imperfections.
- Handcrafted buildings with believable wood, stone, glass, fabric and metal.
- Soft cinematic lighting without excessive bloom or harsh contrast.
- A calm, magical island atmosphere that remains readable during normal gameplay.

## Implementation phases

### Phase 0 — Baseline and safeguards
- Capture current desktop and mobile screenshots.
- Record current build, unit-test and browser-smoke results.
- Record existing interaction and performance baselines.
- Keep a regression checklist for farm plots, tree placement, interiors, animal management and all server-backed actions.

### Phase 1 — Isolated 3D renderer proof of concept
- [x] Add Three.js as an isolated renderer dependency.
- [x] Add an opt-in 3D lab overlay without replacing the Phaser gameplay canvas.
- [x] Render a first 3D island scene with surrounding water, terrain, trees, a cottage, flowers and a simple original cow prototype.
- [x] Add pointer orbit, wheel zoom and two-finger pinch camera controls.
- [x] Add animated subdivided ocean surface with procedural low-amplitude waves.
- [x] Add a second, scaled baby-calf prototype beside the adult cow.
- [x] Add lightweight procedural idle motion for both cow prototypes: alternating leg sway, head dips and tail flicks.
- [x] Add original procedural chicken and rabbit prototypes with subtle idle movement.
- [x] Add cow/calf coat patches, horns, expressive eyes, muzzle/nostrils, hooves and udder details.
- [x] Add chicken facial details and tail feathers; add rabbit eyes, nose and whiskers.
- [x] Add gentle grazing motion and varied chicken/rabbit idle movement.
- [x] Add gentle tree-canopy sway, drifting cloud groups, bushes, rocks and a small crop bed.
- [x] Replace simple flower-ball placeholders with layered five-petal flower heads and shared materials; reduce flower count on low-power devices.
- [x] Add subtle wind-driven sway to individual crop plants and flower heads, keeping the motion visual-only and independent of game economy state.\n- [x] Add in-world hay and grain feed-station props near the animal areas.\n- [x] Add tap-to-interact animal responses with short feeding-style head/bob animations and accessible status feedback.\n- [ ] Connect feed props to real inventory-backed feeding actions only after server-authoritative action parity and explicit economy rules are implemented; current props and reactions are visual-only.
- [x] Add cottage window frames, chimney and door hardware details.
- [x] Add graceful WebGL renderer creation fallback and renderer/resource cleanup.
- [x] Pause the 3D render loop while the document is backgrounded and resume with a reset clock when visible.
- [x] Handle WebGL context-loss/restoration events with a recoverable status message and render-loop restart.
- [ ] Test asset loading, resizing, visibility changes and WebGL context recovery on real Telegram WebViews.
- [ ] Benchmark mobile and desktop before expanding scope.

The current proof of concept uses procedural geometry rather than final production-quality character or environment assets. It now includes animated water, wind response, cloud drift, a calf prototype and richer scene dressing. It now includes basic procedural idle movement for the cow and calf (leg sway, grazing-like head dips and tail flicks), plus more expressive cow/calf anatomy details, chicken face/tail-feather details and rabbit eyes/nose/whiskers. Chicken and rabbit prototypes have gentle bobbing and movement variation. In-world hay/grain stations are decorative props; tapping an animal triggers a temporary feeding-style response but does not consume inventory or grant rewards. In-world hay/grain stations are decorative props; tapping an animal triggers a temporary feeding-style response but does not consume inventory or grant rewards. These remain lightweight procedural prototypes, not production skeletal rigs, robust locomotion, pathfinding or animal AI. It remains a renderer/interaction milestone, not the finished Ultra Cute Realism art target.

### Phase 2 — Environment and material quality
- Replace primitive proof-of-concept meshes with original game-ready assets.
- Add physically based terrain, wood, stone, glass, foliage and water materials.
- Add lighting, shadows, sky and atmospheric depth.
- Add LOD, instancing and compressed assets.

### Phase 3 — Living creatures and vegetation
- Introduce original chicken, chick, rabbit, duck, sheep and cow models.
- Add skeletal or procedural animation, idle variation and lightweight behaviour states.
- Add tree, flower and crop models with wind response.
- Preserve existing animal ownership and server-authoritative animal actions.

### Phase 4 — World interaction migration
- Port object selection, movement, rotation, farming actions and building interactions only after parity tests exist.
- Keep the existing gameplay action APIs and authoritative validation.
- Migrate one interaction family at a time.

### Phase 5 — Atmosphere and advanced rendering
- Add day/night, weather, seasonal appearance, particles, reflections and optional volumetric effects.
- Use advanced techniques only when supported and measurably beneficial.
- Keep visual weather separate from economy and crop timing unless an independently approved gameplay change is made.

### Phase 6 — Acceptance and rollout
- Verify Android, iOS and desktop browser behaviour.
- Capture and inspect actual screenshots.
- Measure FPS/frame time, memory, bundle size, loading time and thermal behaviour.
- Run gameplay, security and server-contract regression tests.
- Keep the legacy renderer available until the 3D implementation passes the agreed acceptance criteria.

## Acceptance criteria

The 3D migration is not complete until:
- The world is genuinely rendered in 3D and remains interactive.
- Animals and objects have working animations, not just static models.
- Existing farm interactions work without economic or data regressions.
- Mobile fallback works on devices without WebGPU.
- Desktop and mobile screenshots have been inspected.
- Browser smoke, unit tests and build checks pass.
- Performance is measured on representative devices.
- No production deployment has occurred without explicit approval.

## Current honest status

The feature branch now makes the Three.js island the default full-screen Farming world, with sixteen server-backed plots, camera navigation, animal state visibility and contextual management overlays. The legacy Phaser scene remains only as a guarded migration fallback until full parity and device acceptance are complete; it is not the intended player-facing 3D art direction.

The latest visual-quality pass adds locally generated, deterministic 512×512 PBR surface maps with mipmaps and anisotropic filtering for orchard bark, farmhouse plaster, roof surfaces, cow coat, sheep fleece, chicken feathers and rabbit fur. Bump detail is applied to break up flat primitive shading at close zoom, and texture resources are explicitly disposed with the scene. These are procedural surface materials, not a claim that final authored GLB assets are finished.

The latest feature-branch work is on `feature/novara-full-3d-world` at commit `539ead7b00b5acd3320e5c82044d99e147a45ad2`. Staging gameplay/load verification passed on the preceding verified code snapshot, including farming mutations, duplicate-action replay, 12-pair market settlement and disposable-player cleanup. Fresh frontend/browser/security checks for the latest visual-material changes are still running; do not describe them as passed until their workflow results are complete.

Still pending before final visual acceptance: authored high-detail GLB environment and animal assets, full animal rigs and locomotion, expanded crop/prop/building detail, interiors and interaction parity, actual Telegram Android/iOS close-zoom screenshot inspection, and measured FPS/memory/thermal performance on representative devices. Production has not been deployed or merged.

## Verified implementation update — 23 December 2026

This section is authoritative where older notes above conflict with the current feature branch.

- Current feature branch: `feature/novara-full-3d-world`; PR #211; production remains untouched.
- The Three.js full-screen farm world is implemented with sixteen interactive plots, camera controls, contextual panels, authoritative animal/plot snapshots and locally generated PBR surface maps.
- Current animal movement is **procedural idle animation**, not full skeletal GLB rigs or production locomotion. Cow/calf leg and head motion, sheep legs/head/ears, chicken legs/wings and rabbit ears/head are present. The latest pass adds animated chicken tail plumage and rabbit tail motion.
- Current environment and creature shapes are still procedural geometry. No claim is made that a complete authored GLB asset library has been delivered. The high-detail GLB pipeline/assets, complete rigged locomotion, richer interiors, and detailed crop/building/prop asset replacement remain open.
- The latest automated browser run for commit `c929d42f067f8eacd6f8b88dc9eea794d1c94d59` had the desktop/Pixel 7 smoke step running at last check. Frontend build, unit tests, CodeQL and security checks passed; the browser run must be rerun on any new code commit.
- Real Telegram Android/iOS WebView screenshot inspection and device FPS/memory/thermal measurements have not been performed by CI and remain required before acceptance.
- Do not merge PR #211 or deploy production until all remaining asset, parity, device and performance acceptance gates are met and the user explicitly approves.
