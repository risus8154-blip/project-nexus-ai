import PathFinding from "pathfinding";
import type { LdtkCollisionCell } from "./ldtk";

export interface FarmWaypoint { x: number; y: number; }
const CELL_SIZE = 28;
const GRID_WIDTH = 20;
const GRID_HEIGHT = 18;

/** Client-side route only; never decides gameplay, inventory, XP or NOVARA balances. */
export function findCourierRoute(collision: readonly LdtkCollisionCell[] = []): FarmWaypoint[] {
  const grid = new PathFinding.Grid(GRID_WIDTH, GRID_HEIGHT);
  const blockRect = (left: number, top: number, right: number, bottom: number): void => {
    for (let y = top; y <= bottom; y += 1) {
      for (let x = left; x <= right; x += 1) grid.setWalkableAt(x, y, false);
    }
  };
  // Creek, cottage and the 4x4 field plot zone.
  blockRect(0, 0, 4, 3);
  blockRect(13, 0, 19, 4);
  blockRect(3, 5, 14, 16);
  // Decorative trees on the farm perimeter.
  blockRect(0, 6, 2, 8);
  blockRect(17, 8, 19, 10);
  blockRect(0, 13, 2, 15);

  // Optional LDtk Collision IntGrid cells are presentation/navigation data only.
  // Convert their pixel rectangles to every overlapping 28px courier grid cell.
  for (const cell of collision) {
    if (![cell.x, cell.y, cell.width, cell.height].every(Number.isFinite)) continue;
    if (cell.width <= 0 || cell.height <= 0) continue;
    const left = Math.max(0, Math.floor(cell.x / CELL_SIZE));
    const top = Math.max(0, Math.floor(cell.y / CELL_SIZE));
    const right = Math.min(GRID_WIDTH - 1, Math.floor((cell.x + cell.width - 1) / CELL_SIZE));
    const bottom = Math.min(GRID_HEIGHT - 1, Math.floor((cell.y + cell.height - 1) / CELL_SIZE));
    if (right < left || bottom < top) continue;
    blockRect(left, top, right, bottom);
  }

  const finder = new PathFinding.AStarFinder({ allowDiagonal: true, dontCrossCorners: true });
  const path = finder.findPath(1, 17, 18, 12, grid);
  return path.map(([column, row]) => ({
    x: column * CELL_SIZE + CELL_SIZE / 2,
    y: row * CELL_SIZE + CELL_SIZE / 2
  }));
}
