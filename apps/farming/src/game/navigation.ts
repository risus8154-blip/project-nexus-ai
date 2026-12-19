import PathFinding from "pathfinding";
import type { LdtkCollisionCell } from "./ldtk";

export interface FarmWaypoint { x: number; y: number; }
const CELL_SIZE = 28;
const COURIER_GRID_WIDTH = 20;
const COURIER_GRID_HEIGHT = 18;
// Farmer exploration extends into the greenhouse and orchard beyond Meadowbrook.
const FARMER_GRID_WIDTH = 40;
const FARMER_GRID_HEIGHT = 34;
type GridNodeMatrix = { nodes: Array<Array<{ walkable: boolean }>> };
const isWalkable = (grid: unknown, x: number, y: number): boolean =>
  (grid as unknown as GridNodeMatrix).nodes[y]?.[x]?.walkable === true;

/** Client-side route only; never decides gameplay, inventory, XP or NOVARA balances. */
export function findCourierRoute(collision: readonly LdtkCollisionCell[] = []): FarmWaypoint[] {
  const grid = new PathFinding.Grid(COURIER_GRID_WIDTH, COURIER_GRID_HEIGHT);
  const blockRect = (left: number, top: number, right: number, bottom: number): void => {
    for (let y = top; y <= bottom; y += 1) for (let x = left; x <= right; x += 1) grid.setWalkableAt(x, y, false);
  };
  blockRect(0, 0, 4, 3); blockRect(13, 0, 19, 4); blockRect(3, 5, 14, 16);
  blockRect(0, 6, 2, 8); blockRect(17, 8, 19, 10); blockRect(0, 13, 2, 15);
  for (const cell of collision) {
    if (![cell.x, cell.y, cell.width, cell.height].every(Number.isFinite) || cell.width <= 0 || cell.height <= 0) continue;
    const left = Math.max(0, Math.floor(cell.x / CELL_SIZE)), top = Math.max(0, Math.floor(cell.y / CELL_SIZE));
    const right = Math.min(COURIER_GRID_WIDTH - 1, Math.floor((cell.x + cell.width - 1) / CELL_SIZE));
    const bottom = Math.min(COURIER_GRID_HEIGHT - 1, Math.floor((cell.y + cell.height - 1) / CELL_SIZE));
    if (right >= left && bottom >= top) blockRect(left, top, right, bottom);
  }
  const path = new PathFinding.AStarFinder({ allowDiagonal: true, dontCrossCorners: true }).findPath(1, 17, 18, 12, grid);
  return path.map(([column, row]) => ({ x: column * CELL_SIZE + CELL_SIZE / 2, y: row * CELL_SIZE + CELL_SIZE / 2 }));
}

/** Find a presentation-only farmer path around authored/static obstacles. */
export function findFarmerRoute(startX: number, startY: number, targetX: number, targetY: number, collision: readonly LdtkCollisionCell[] = []): FarmWaypoint[] {
  const grid = new PathFinding.Grid(FARMER_GRID_WIDTH, FARMER_GRID_HEIGHT);
  const blockRect = (left: number, top: number, right: number, bottom: number): void => {
    for (let y = top; y <= bottom; y += 1) for (let x = left; x <= right; x += 1) grid.setWalkableAt(x, y, false);
  };
  blockRect(0, 0, 4, 3); blockRect(13, 0, 19, 4);
  blockRect(0, 6, 2, 8); blockRect(17, 8, 19, 10); blockRect(0, 13, 2, 15);
  // New presentation-only landmarks have physical footprints. Clear lanes
  // remain open between the original farm, greenhouse, orchard and market.
  blockRect(25, 5, 33, 9); // Glasshouse walls and planting benches.
  blockRect(33, 14, 37, 16); // Orchard produce stall footprint.
  blockRect(25, 22, 25, 22); // First orchard tree trunk.
  blockRect(29, 21, 29, 21); // Second orchard tree trunk.
  blockRect(34, 22, 34, 22); // Third orchard tree trunk.
  blockRect(26, 26, 26, 26); // Fourth orchard tree trunk.
  blockRect(31, 27, 31, 27); // Fifth orchard tree trunk.
  blockRect(36, 26, 36, 26); // Sixth orchard tree trunk.
  for (const cell of collision) {
    if (![cell.x, cell.y, cell.width, cell.height].every(Number.isFinite) || cell.width <= 0 || cell.height <= 0) continue;
    const left = Math.max(0, Math.floor(cell.x / CELL_SIZE)), top = Math.max(0, Math.floor(cell.y / CELL_SIZE));
    const right = Math.min(FARMER_GRID_WIDTH - 1, Math.floor((cell.x + cell.width - 1) / CELL_SIZE));
    const bottom = Math.min(FARMER_GRID_HEIGHT - 1, Math.floor((cell.y + cell.height - 1) / CELL_SIZE));
    if (right >= left && bottom >= top) blockRect(left, top, right, bottom);
  }
  const nearestWalkable = (column: number, row: number): [number, number] | null => {
    const originX = Math.max(0, Math.min(FARMER_GRID_WIDTH - 1, column)), originY = Math.max(0, Math.min(FARMER_GRID_HEIGHT - 1, row));
    if (isWalkable(grid, originX, originY)) return [originX, originY];
    for (let radius = 1; radius < Math.max(FARMER_GRID_WIDTH, FARMER_GRID_HEIGHT); radius += 1) {
      for (let y = originY - radius; y <= originY + radius; y += 1) for (let x = originX - radius; x <= originX + radius; x += 1) {
        if (Math.abs(x - originX) !== radius && Math.abs(y - originY) !== radius) continue;
        if (x >= 0 && x < FARMER_GRID_WIDTH && y >= 0 && y < FARMER_GRID_HEIGHT && isWalkable(grid, x, y)) return [x, y];
      }
    }
    return null;
  };
  const targetColumn = Math.floor(targetX / CELL_SIZE), targetRow = Math.floor(targetY / CELL_SIZE);
  const targetIsWalkable = targetColumn >= 0 && targetColumn < FARMER_GRID_WIDTH && targetRow >= 0 && targetRow < FARMER_GRID_HEIGHT && isWalkable(grid, targetColumn, targetRow);
  const start = nearestWalkable(Math.floor(startX / CELL_SIZE), Math.floor(startY / CELL_SIZE));
  const end = nearestWalkable(targetColumn, targetRow);
  if (!start || !end) return [];
  const path = new PathFinding.AStarFinder({ allowDiagonal: true, dontCrossCorners: true }).findPath(start[0], start[1], end[0], end[1], grid);
  if (!path.length) return [];
  const waypoints = path.map(([column, row]) => ({ x: column * CELL_SIZE + CELL_SIZE / 2, y: row * CELL_SIZE + CELL_SIZE / 2 }));
  const last = waypoints[waypoints.length - 1];
  if (targetIsWalkable && Math.hypot(last.x - targetX, last.y - targetY) > 4) waypoints.push({ x: targetX, y: targetY });
  return waypoints;
}
