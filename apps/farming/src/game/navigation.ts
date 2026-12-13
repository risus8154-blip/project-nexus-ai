import PathFinding from "pathfinding";

export interface FarmWaypoint { x: number; y: number; }
const CELL_SIZE = 28;
const GRID_WIDTH = 20;
const GRID_HEIGHT = 18;

/** Client-side route only; never decides gameplay, inventory, XP or NOVARA balances. */
export function findCourierRoute(): FarmWaypoint[] {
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

  const finder = new PathFinding.AStarFinder({ allowDiagonal: true, dontCrossCorners: true });
  const path = finder.findPath(1, 17, 18, 12, grid);
  return path.map(([column, row]) => ({
    x: column * CELL_SIZE + CELL_SIZE / 2,
    y: row * CELL_SIZE + CELL_SIZE / 2
  }));
}
