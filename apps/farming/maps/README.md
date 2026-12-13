# NOVARA Farming maps (LDtk)

Use the free/open-source [LDtk editor](https://github.com/deepnight/ldtk) to author the expanded NOVARA world. The current Meadowbrook scene is still drawn by Phaser; this folder defines the map-authoring contract before an authored map replaces it.

## Project settings

- Use a 16 × 16 px pixel-art base grid.
- Keep map layers separate: `Ground`, `GroundDecor`, `Paths`, `Buildings`, `AbovePlayer`, `Collision` (IntGrid), and `Entities`.
- Use stable entity identifiers: `PlayerSpawn`, `NPCSpawn`, `FarmPlot`, `BuildingAnchor`, `DeliveryBoard`, and `Decoration`.
- Keep visual/map fields separate from economy rules.
- Export standard LDtk JSON into `public/assets/maps/`.

## Runtime contract

- `src/game/ldtk.ts` reads entity instances, level dimensions, layer metadata and non-zero cells from the `Collision` IntGrid in standard LDtk JSON exports. Collision cells are converted to world-space pixel rectangles; malformed values are ignored and parsing is bounded to the declared grid dimensions.
- A later map loader can consume collision and entity layers after a reviewed map export is added.
- Map data is presentation/navigation input only. Crop growth, XP, land purchases, inventory and NOVARA Token balances remain server-authoritative.
- Never use LDtk entity fields to set prices, rewards, stock limits or player identity.

## Updating a map

1. Open the `.ldtk` project in LDtk.
2. Keep the grid at 16 px and preserve the layer/entity names above.
3. Export JSON and place it under `public/assets/maps/`.
4. Add/update an importer test before wiring the map into `FarmScene`.
5. Verify mobile canvas scale, collision boundaries and touch navigation on Staging.
