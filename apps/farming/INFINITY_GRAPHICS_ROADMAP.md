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

## Verified implementation update — 24 December 2026

This section is authoritative where older planning notes above conflict with the current feature branch.

### New authored 3D asset milestone — 24 December 2026
- Added an original NOVARA farmhouse glTF 2.0 binary asset at `apps/farming/public/assets/novara/novara-farmhouse.glb` (about 131 KiB).
- The cottage asset contains seven PBR material groups and 1,830 triangles, including plaster walls, gabled terracotta roof, roof courses, stone foundation, timber framing, glazed windows, shutters, porch, door and chimney.
- The Three.js world now loads this GLB asynchronously through `GLTFLoader`. It attaches to the existing movable farmhouse root, preserving layout save/restore, selection and rotation. If loading fails, the detailed procedural farmhouse remains visible.
- A test validates the GLB container header, embedded glTF JSON, mesh/material structure and runtime fallback integration.
- This is the first authored GLB asset, not completion of the full asset library. Trees, crops, animals, props, interiors and full skeletal rigs remain outstanding.

### Delivered on the feature branch
- Branch: `feature/novara-full-3d-world`; PR #211. The latest application-code commit verified by CI is `9b9805707f087b32e150d9645059d3b24e3a456e`; a subsequent documentation-only roadmap update records the verification results.
- Three.js is the default full-screen farm world, with sixteen selectable server-backed plots, camera orbit/zoom/focus controls, contextual overlays and authoritative farm/animal snapshots.
- Procedural geometry and locally generated PBR maps cover orchard bark, farmhouse plaster, roof, timber/barn landmarks, cow coat, sheep fleece, chicken feathers and rabbit fur. Textures use mipmaps/anisotropic filtering and explicit GPU resource cleanup.
- Procedural idle animation includes cow/calf legs, heads and tails; sheep legs/head/ears; chicken legs/wings/tail plumage; rabbit head/ears/tail.
- Automated source tests cover texture creation, material assignments, cleanup and animal idle animation.
- A TypeScript escaped-newline regression in the animal animation source was fixed in commit `9b980570...`.

### Verified CI and Staging results on current head
- Frontend build and tests: PASS — run 51370948389.
- Desktop and Pixel 7 browser automation: PASS — run 51370948428. These are emulated browser viewports, not physical-device acceptance.
- PR static checks: PASS — run 51370948396.
- CodeQL: PASS — run 51370948338.
- Security/integrity checks: PASS — run 51370948514.
- Full-history secret scan: PASS — run 51370948488.
- Cloudflare Production/Staging separation readiness: PASS — run 51370948458.
- Supply-chain workflow: PASS — run 51370948366.
- Dedicated Staging deployment and end-to-end run: PASS — run 51370938809. Staging health confirmed the Worker, Primary/Audit DB, Telegram/session and Turnstile configuration reachable; five repeated API security passes rejected forged Telegram initData, cross-origin calls and invalid webhook/bootstrap access.
- Staging load checks: 25-user farm-state reads (589 requests, 0% failed), farming mutations (200 requests, 0% failed), market (84 requests, 0% failed). Market settlement verified 12 trades, 12 buyer debits and 12 seller credits. Disposable test players were cleaned up.
- Dedicated Staging browser smoke verified the deployed `/farming/` route and full-viewport canvas at desktop 1440×1000, Pixel 7 viewport 412×839 and Telegram-authenticated startup viewport 390×844. The separate PR browser run also passed those viewport classes.
- These checks do not establish 1,000,000 DAU or 500,000 concurrent-user capacity.

### Still pending before final visual/gameplay acceptance
- Authored high-detail production GLB assets for trees, crops, props and animals; the farmhouse is now the first authored GLB. Other world models remain procedural geometry.
- Full skeletal animal rigs, natural locomotion/pathfinding and richer behaviour; current motion is procedural idle animation.
- Expanded building interiors and full interaction parity for all world objects, including inventory-backed animal feeding.
- Real Telegram Android/iOS WebView screenshot inspection and physical-device FPS, GPU-memory, loading and thermal measurements.
- Visual acceptance at close zoom on representative real devices.

### Safety and rollout
- PR #211 remains open and unmerged. No production deployment has been made.
- No changes were made to Mining, wallet, Telegram authentication, player records, tokenomics, server-authoritative farming rules or production.
- Keep remaining asset, parity, physical-device and performance acceptance gates open. Do not merge or deploy production without explicit user approval.


## Verified visual update — 26 December 2026

- Added device-scaled procedural PBR foliage maps to the greenhouse planting, ivy and herb-bed leaves in `NovaraLandmarks3D.ts`.
- Desktop uses 512px generated foliage maps; low-power devices use the existing 256px texture path. Mipmaps, repeat wrapping and bump detail reuse the established landmark material pipeline.
- The shared foliage textures are included in the existing deduplicated GPU texture disposal path.
- Added source-level regression assertions for the foliage texture creation and material assignments.
- Latest confirmed browser smoke and dedicated Staging E2E runs on the preceding farmhouse commit passed. The new foliage commit has been pushed to the feature branch and its own CI must pass before this change is considered verified.
- Branch: `feature/novara-full-3d-world`; PR #211 remains open and unmerged. Production remains untouched.
