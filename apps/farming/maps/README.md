# NOVARA Farming maps (LDtk)

Use the free/open-source [LDtk editor](https://github.com/deepnight/ldtk) to author the expanded NOVARA world. The Meadowbrook map is stored here as the editable LDtk-style source fixture and is published to `public/assets/maps/meadowbrook.ldtk.json` for Phaser runtime loading.

## Project settings

- Use a 16 × 16 px pixel-art base grid.
- Keep map layers separate: `Ground`, `GroundDecor`, `Paths`, `Buildings`, `AbovePlayer`, `Collision` (IntGrid), and `Entities`.
- Use stable entity identifiers: `PlayerSpawn`, `NPCSpawn`, `FarmPlot`, `BuildingAnchor`, `DeliveryBoard`, and `Decoration`.
- Keep visual/map fields separate from economy rules.
- Export standard LDtk JSON into `public/assets/maps/`.

## Runtime contract

- `src/game/ldtk.ts` reads entity instances, level dimensions, layer metadata and non-zero cells from the `Collision` IntGrid in standard LDtk JSON exports. Only the explicitly named `Collision` IntGrid is treated as blocked navigation; unrelated IntGrid layers are ignored. Cells are converted to world-space pixel rectangles, clipped to level bounds, and malformed values are ignored.
- The 35 × 33 Ground layer uses deterministic multi-scale terrain variation across all four atlas tiles, with authored flip flags to break up repetitive tile patterns.
- Phaser loads the published Meadowbrook JSON during preload. `extractLdtkTiles` feeds its 1,155 ground tiles into the terrain layer, including LDtk horizontal/vertical flip flags and pixel offsets; `extractLdtkLevelData` feeds its Collision IntGrid into courier pathfinding. The existing scene art still supplies buildings, water, props and crop beds.
- Map data is presentation/navigation input only. Crop growth, XP, land purchases, inventory and NOVARA Token balances remain server-authoritative.
- Never use LDtk entity fields to set prices, rewards, stock limits or player identity.

## Meadowbrook ambience

The Phaser scene layers in cosmetic pond life, a handcrafted timber fishing pier with rod, bobber and tackle basket, flower meadows, drifting pollen, butterflies and distant flying bird silhouettes. These visuals are client-only decoration and do not grant items, XP or NOVARA Tokens.

## Updating a map

1. Open the `.ldtk` project in LDtk.
2. Keep the grid at 16 px and preserve the layer/entity names above.
3. Export JSON and place it under `public/assets/maps/`.
4. Add/update an importer test before wiring the map into `FarmScene`.
5. Verify mobile canvas scale, collision boundaries and touch navigation on Staging.
