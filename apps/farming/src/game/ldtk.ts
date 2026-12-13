export interface LdtkEntity {
  identifier: string;
  iid: string | null;
  px: [number, number];
  width: number;
  height: number;
  fields: unknown[];
}
export interface LdtkLevelSummary { identifier: string; worldX: number; worldY: number; }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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
      if (typeof x !== "number" || typeof y !== "number") continue;
      entities.push({
        identifier: entity.__identifier,
        iid: typeof entity.iid === "string" ? entity.iid : null,
        px: [x, y],
        width: typeof entity.width === "number" ? entity.width : 0,
        height: typeof entity.height === "number" ? entity.height : 0,
        fields: Array.isArray(entity.fieldInstances) ? entity.fieldInstances : []
      });
    }
  }
  return entities;
}

export function ldtkWorldPosition(level: LdtkLevelSummary, entity: Pick<LdtkEntity, "px">): { x: number; y: number } {
  return { x: level.worldX + entity.px[0], y: level.worldY + entity.px[1] };
}
