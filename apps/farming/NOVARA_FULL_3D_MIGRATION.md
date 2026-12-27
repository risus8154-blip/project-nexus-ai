# NOVARA Full 3D World Migration — Engineering Contract

**Branch:** `feature/novara-full-3d-world`  
**Scope:** Replace the default Phaser 2.5D/pixel-art farm with a fully interactive Three.js 3D world.  
**Safety:** Staging/feature branch only. No production deployment. Mining, wallet, Telegram auth, player records, economy and server-authoritative APIs remain unchanged.

## Target player experience

The farm island is the game. The camera opens directly into a continuous, explorable 3D world that fills the available viewport. It must not become a dashboard with a small 3D window. Inventory, shop, tasks, market, animal care, construction and settings open as contextual in-world panels.

## What must become 3D

- Terrain, island coast, cliffs, soil, grass, water, shoreline, paths and bridges.
- Houses, barns, greenhouses, animal shelters, fences, gates, wells, market stalls and interiors.
- Trees with distinct species, branches, bark and leaf clusters; shrubs, flowers, grass and crops at all growth stages.
- Cows, calves, sheep, chickens, chicks, rabbits, ducks and future animals, with detailed meshes, materials, rigs and animation.
- Tools, seeds, fruit, harvestables, furniture, decorations and all placeable objects.
- Player avatar, NPCs, animal interaction points, particles and ambient world details.

No final pixel sprites, pixel tiles, flat billboard substitutes or 2D animal cutouts.

## Rendering and asset standard

- Three.js + WebGL2 baseline; optional WebGPU only after compatibility testing.
- glTF 2.0 / GLB delivery; physically based materials (base color, normal, roughness, metalness, AO as useful).
- KTX2/Basis texture compression and Meshopt/Draco geometry compression where supported and beneficial.
- Multiple LODs for large objects and animals; instanced vegetation and repeated props.
- Consistent real-world scale, correct UVs, clean topology, readable silhouettes, high-resolution texture detail and smooth normals.
- Soft directional sunlight, ambient fill, contact shadows, tone mapping and atmospheric depth. Avoid heavy post-processing on low-end devices.
- Device-aware DPR, adaptive shadow quality, frustum culling, lazy loading and memory disposal.

## Interaction parity before cutover

Port and verify, one family at a time:
1. Camera navigation, object selection and move/rotate placement.
2. Plot selection, seed selection, planting, watering and harvesting.
3. Animal selection, care/feeding and animal-management panels.
4. Building entry, contextual actions and construction placement.
5. Inventory, shop, delivery/tasks and market overlays.
6. Persistence of placements and all existing server-backed actions.

Visual-only prototypes must never grant rewards, consume inventory or bypass server validation. Existing action APIs remain authoritative.

## Phased execution

### Phase A — 3D runtime foundation
- Extract the experimental Three.js lab into a reusable production scene module.
- Make the 3D world renderer the intended default route behind a guarded feature flag.
- Add a scene asset registry, shared PBR material library, GLB loader, KTX2/Meshopt capability checks, loading progress and graceful WebGL fallback.
- Add camera controls, resize handling, context-loss recovery, scene disposal and diagnostics.
- Build an original high-detail island blockout with terrain, shoreline, paths, farmhouse, barn, trees, crop beds and animal paddocks.

### Phase B — world asset replacement
- Replace procedural primitives with authored NOVARA GLB assets, beginning with farmhouse, barn, oak/cherry/willow trees, crops, fences and stalls.
- Add texture sets, normal maps, roughness variation, bevels and small geometry details.
- Establish asset budgets and LOD review at close, medium and far camera distances.

### Phase C — living world
- Add rigged cow/calf, sheep/lamb, chicken/chick, rabbit and duck models.
- Add idle, walk, graze, eat, turn, blink and interaction animations.
- Add lightweight navigation/behaviour without changing economy state.

### Phase D — gameplay migration
- Port interaction families to the 3D scene and connect them to the existing action/event/API contracts.
- Preserve save/load, ownership, inventory, crop timing and server authority.
- Keep the Phaser fallback available until parity is proven.

### Phase E — polish and cutover
- Add day/night, weather, seasonal visuals, water response, wind, particles, audio spatial cues and interior lighting.
- Test Telegram Android/iOS WebViews and desktop Chromium.
- Measure startup, asset download, FPS/frame time, GPU/CPU memory and device heat.
- Inspect screenshots at fit view and close zoom for every asset family.
- Remove the legacy Phaser world only after all acceptance gates pass.

## Definition of done

- Default player world is fully 3D, not an opt-in preview.
- Every visible farm object family uses 3D assets.
- Close zoom remains detailed and crisp; no pixel sprite upscaling.
- Animals animate and respond to interactions.
- Existing gameplay actions and persistence pass parity tests.
- Telegram mobile and desktop browser tests pass with measured performance.
- No Mining, wallet, authentication, player progress, tokenomics or economy regression.
- No production deployment without explicit approval.

## Current honest baseline

The repository currently has a working Phaser 2.5D game and an opt-in Three.js procedural island preview. The preview contains primitive/procedural prototypes (house, trees, crop bed, cow/calf, chicken, rabbit, water and props); it is not yet a final asset library and does not have complete gameplay parity. This contract defines the migration target; it does not claim the target has already been delivered.
