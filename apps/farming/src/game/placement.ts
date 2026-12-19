export type PlaceableKind = "building" | "tree" | "machine" | "decoration" | "fence";
export type FarmPoint = { x: number; y: number };
export type Placeable = {
  id: string;
  kind: PlaceableKind;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: 0 | 90 | 180 | 270;
  locked?: boolean;
};
export type PlacementBounds = { x: number; y: number; width: number; height: number };
export type PlacementResult =
  | { ok: true; item: Placeable }
  | { ok: false; reason: "locked" | "outside-bounds" | "overlap" | "invalid" };

const finite = (value: number) => Number.isFinite(value);
const normalizedRotation = (rotation: number): Placeable["rotation"] =>
  (((Math.round(rotation / 90) * 90) % 360 + 360) % 360) as Placeable["rotation"];

export function footprint(item: Pick<Placeable, "width" | "height" | "rotation">) {
  const quarterTurn = item.rotation === 90 || item.rotation === 270;
  return { width: quarterTurn ? item.height : item.width, height: quarterTurn ? item.width : item.height };
}

export function snapFarmPoint(point: FarmPoint, gridSize = 16): FarmPoint {
  const size = finite(gridSize) && gridSize > 0 ? gridSize : 16;
  return { x: Math.round(point.x / size) * size, y: Math.round(point.y / size) * size };
}

export function canPlace(
  candidate: Placeable,
  others: readonly Placeable[],
  bounds: PlacementBounds,
  gridSize = 16
): PlacementResult {
  if (!candidate.id || !finite(candidate.x) || !finite(candidate.y) ||
      !finite(candidate.width) || !finite(candidate.height) ||
      candidate.width <= 0 || candidate.height <= 0 ||
      !finite(bounds.x) || !finite(bounds.y) || !finite(bounds.width) || !finite(bounds.height) ||
      bounds.width <= 0 || bounds.height <= 0) return { ok: false, reason: "invalid" };
  if (candidate.locked) return { ok: false, reason: "locked" };

  const point = snapFarmPoint(candidate, gridSize);
  const size = footprint(candidate);
  const left = point.x - size.width / 2, top = point.y - size.height / 2;
  const right = left + size.width, bottom = top + size.height;
  if (left < bounds.x || top < bounds.y ||
      right > bounds.x + bounds.width || bottom > bounds.y + bounds.height) {
    return { ok: false, reason: "outside-bounds" };
  }

  for (const other of others) {
    if (other.id === candidate.id) continue;
    const otherSize = footprint(other);
    const otherLeft = other.x - otherSize.width / 2, otherTop = other.y - otherSize.height / 2;
    const overlaps = left < otherLeft + otherSize.width && right > otherLeft &&
      top < otherTop + otherSize.height && bottom > otherTop;
    if (overlaps) return { ok: false, reason: "overlap" };
  }
  return { ok: true, item: { ...candidate, ...point, rotation: normalizedRotation(candidate.rotation) } };
}

export function rotatePlaceable(item: Placeable, quarterTurns: 1 | -1 = 1): Placeable {
  return { ...item, rotation: normalizedRotation(item.rotation + quarterTurns * 90) };
}

export function validateLayout(
  items: readonly Placeable[],
  bounds: PlacementBounds,
  gridSize = 16
): { ok: boolean; items: Placeable[]; errors: Array<{ id: string; reason: PlacementResult extends infer R ? R extends { ok: false; reason: infer E } ? E : never : never }> } {
  const accepted: Placeable[] = [];
  const errors: Array<{ id: string; reason: "locked" | "outside-bounds" | "overlap" | "invalid" }> = [];
  for (const item of items) {
    const result = canPlace(item, accepted, bounds, gridSize);
    if (result.ok) accepted.push(result.item);
    else errors.push({ id: item.id, reason: result.reason });
  }
  return { ok: errors.length === 0, items: accepted, errors };
}

export function parseSavedLayout(raw: string | null): Placeable[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is Placeable =>
      !!item && typeof item === "object" &&
      typeof item.id === "string" &&
      ["building", "tree", "machine", "decoration", "fence"].includes(item.kind) &&
      finite(item.x) && finite(item.y) && finite(item.width) && finite(item.height) &&
      item.width > 0 && item.height > 0 &&
      [0, 90, 180, 270].includes(item.rotation)
    ).map(item => item.locked === true ? { ...item, locked: true } : { ...item }));
  } catch {
    return [];
  }
}
