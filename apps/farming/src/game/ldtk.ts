export interface LdtkEntity {
  identifier: string;
  iid: string | null;
  px: [number, number];
  width: number;
  height: number;
  fields: unknown[];
}
export interface LdtkLevelSummary { identifier: string; worldX: number; worldY: number; }
export interface LdtkLayerSummary {
  identifier: string;
  type: string;
  gridSize: number;
  columns: number;
  rows: number;
  pixelOffsetX: number;
  pixelOffsetY: number;
}
export interface LdtkCollisionCell {
  x: number;
  y: number;
  width: number;
  height: number;
  value: number;
}
export interface LdtkLevelData {
  identifier: string;
  worldX: number;
  worldY: number;
  pixelWidth: number;
  pixelHeight: number;
  layers: LdtkLayerSummary[];
  collision: LdtkCollisionCell[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function finiteNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

/** Reads entity instances from standard LDtk JSON exports without trusting arbitrary fields. */
export function extractLdtkEntities(project: unknown, levelIdentifier: string): LdtkEntity[] {
  if (!isRecord(project) || !Array.isArray(project.levels)) {
    throw new Error("Invalid LDtk project: levels array is missing.");
  }
  const level = project.levels.find((candidate) => isRecord(candidate) && candidate.identifier === levelIdentifier);
  if (!isRecord(level)) throw new Error("LDtk level not found: " + levelIdentifier);
  if (!Array.isArray(level.layerInstances)) return [];

  const entities: LdtkEntity[] = [];
  for (const layer of level.layerInstances) {
    if (!isRecord(layer) || !Array.isArray(layer.entityInstances)) continue;
    for (const entity of layer.entityInstances) {
      if (!isRecord(entity) || typeof entity.__identifier !== "string") continue;
      if (!Array.isArray(entity.px) || entity.px.length < 2) continue;
      const x = entity.px[0];
      const y = entity.px[1];
      if (typeof x !== "number" || !Number.isFinite(x) || typeof y !== "number" || !Number.isFinite(y)) continue;
      entities.push({
        identifier: entity.__identifier,
        iid: typeof entity.iid === "string" ? entity.iid : null,
        px: [x, y],
        width: Math.max(0, finiteNumber(entity.width)),
        height: Math.max(0, finiteNumber(entity.height)),
        fields: Array.isArray(entity.fieldInstances) ? entity.fieldInstances : []
      });
    }
  }
  return entities;
}

/**
 * Extracts render/navigation metadata from a standard LDtk level.
 * IntGrid cells with non-zero values on the Collision layer become blocked cells.
 * The adapter deliberately ignores LDtk field values for game economy or identity.
 */
export function extractLdtkLevelData(project: unknown, levelIdentifier: string): LdtkLevelData {
  if (!isRecord(project) || !Array.isArray(project.levels)) {
    throw new Error("Invalid LDtk project: levels array is missing.");
  }
  const level = project.levels.find((candidate) => isRecord(candidate) && candidate.identifier === levelIdentifier);
  if (!isRecord(level)) throw new Error("LDtk level not found: " + levelIdentifier);

  const worldX = finiteNumber(level.worldX);
  const worldY = finiteNumber(level.worldY);
  const pixelWidth = Math.max(0, finiteNumber(level.pxWid));
  const pixelHeight = Math.max(0, finiteNumber(level.pxHei));
  const layers: LdtkLayerSummary[] = [];
  const collision: LdtkCollisionCell[] = [];

  if (Array.isArray(level.layerInstances)) {
    for (const rawLayer of level.layerInstances) {
      if (!isRecord(rawLayer)) continue;
      const identifier = typeof rawLayer.__identifier === "string" ? rawLayer.__identifier : "";
      const gridSize = Math.max(1, finiteNumber(rawLayer.__gridSize, 16));
      const columns = Math.max(0, Math.floor(finiteNumber(rawLayer.__cWid)));
      const rows = Math.max(0, Math.floor(finiteNumber(rawLayer.__cHei)));
      const pixelOffsetX = finiteNumber(rawLayer.pxTotalOffsetX);
      const pixelOffsetY = finiteNumber(rawLayer.pxTotalOffsetY);
      layers.push({
        identifier,
        type: typeof rawLayer.__type === "string" ? rawLayer.__type : "Unknown",
        gridSize,
        columns,
        rows,
        pixelOffsetX,
        pixelOffsetY
      });

      // Only the explicitly named Collision layer blocks navigation. Other IntGrid
      // layers may encode gameplay-neutral metadata such as terrain or regions.
      const isCollision = identifier === "Collision" && rawLayer.__type === "IntGrid";
      if (!isCollision || !Array.isArray(rawLayer.intGridCsv) || columns === 0 || rows === 0) continue;
      const cellCount = Math.min(rawLayer.intGridCsv.length, columns * rows, 100_000);
      for (let index = 0; index < cellCount; index++) {
        const value = rawLayer.intGridCsv[index];
        if (typeof value !== "number" || !Number.isFinite(value) || value === 0) continue;
        const column = index % columns;
        const row = Math.floor(index / columns);
        const cellX = worldX + pixelOffsetX + column * gridSize;
        const cellY = worldY + pixelOffsetY + row * gridSize;
        // Older/minimal fixtures may omit level dimensions; preserve full cells
        // in that case. Otherwise intersect each cell with the declared level.
        const hasBounds = pixelWidth > 0 && pixelHeight > 0;
        const right = worldX + pixelWidth;
        const bottom = worldY + pixelHeight;
        const x = hasBounds ? Math.max(worldX, cellX) : cellX;
        const y = hasBounds ? Math.max(worldY, cellY) : cellY;
        const clippedRight = hasBounds ? Math.min(right, cellX + gridSize) : cellX + gridSize;
        const clippedBottom = hasBounds ? Math.min(bottom, cellY + gridSize) : cellY + gridSize;
        if (clippedRight <= x || clippedBottom <= y) continue;
        collision.push({
          x,
          y,
          width: clippedRight - x,
          height: clippedBottom - y,
          value
        });
      }
    }
  }

  return { identifier: levelIdentifier, worldX, worldY, pixelWidth, pixelHeight, layers, collision };
}

export function ldtkWorldPosition(level: LdtkLevelSummary, entity: Pick<LdtkEntity, "px">): { x: number; y: number } {
  return { x: level.worldX + entity.px[0], y: level.worldY + entity.px[1] };
}


export interface LdtkTile {
  layerIdentifier: string;
  x: number;
  y: number;
  sourceX: number;
  sourceY: number;
  tileId: number;
  flipX: boolean;
  flipY: boolean;
}

/** Extracts standard LDtk grid tiles as safe pixel-space draw instructions. */
export function extractLdtkTiles(project: unknown, levelIdentifier: string): LdtkTile[] {
  if (!isRecord(project) || !Array.isArray(project.levels)) {
    throw new Error("Invalid LDtk project: levels array is missing.");
  }
  const level = project.levels.find((candidate) => isRecord(candidate) && candidate.identifier === levelIdentifier);
  if (!isRecord(level)) throw new Error("LDtk level not found: " + levelIdentifier);
  if (!Array.isArray(level.layerInstances)) return [];
  const tiles: LdtkTile[] = [];
  for (const rawLayer of level.layerInstances) {
    if (!isRecord(rawLayer) || !Array.isArray(rawLayer.gridTiles)) continue;
    const layerIdentifier = typeof rawLayer.__identifier === "string" ? rawLayer.__identifier : "";
    const gridSize = Math.max(1, finiteNumber(rawLayer.__gridSize, 16));
    const columns = Math.max(0, Math.floor(finiteNumber(rawLayer.__cWid)));
    const rows = Math.max(0, Math.floor(finiteNumber(rawLayer.__cHei)));
    const offsetX = finiteNumber(rawLayer.pxTotalOffsetX);
    const offsetY = finiteNumber(rawLayer.pxTotalOffsetY);
    const limit = Math.min(rawLayer.gridTiles.length, columns * rows * 4, 100_000);
    for (let index = 0; index < limit; index++) {
      const tile = rawLayer.gridTiles[index];
      if (!isRecord(tile) || !Array.isArray(tile.px) || !Array.isArray(tile.src)) continue;
      const [x, y, sourceX, sourceY] = [tile.px[0], tile.px[1], tile.src[0], tile.src[1]];
      const tileId = tile.t;
      if (typeof x !== "number" || !Number.isFinite(x) || typeof y !== "number" || !Number.isFinite(y) ||
          typeof sourceX !== "number" || !Number.isFinite(sourceX) || typeof sourceY !== "number" || !Number.isFinite(sourceY) ||
          typeof tileId !== "number" || !Number.isFinite(tileId)) continue;
      if (x < 0 || y < 0 || x >= columns * gridSize || y >= rows * gridSize) continue;
      tiles.push({
        layerIdentifier,
        x: offsetX + x,
        y: offsetY + y,
        sourceX,
        sourceY,
        tileId,
        flipX: typeof tile.f === "number" && (tile.f & 1) !== 0,
        flipY: typeof tile.f === "number" && (tile.f & 2) !== 0
      });
    }
  }
  return tiles;
}
