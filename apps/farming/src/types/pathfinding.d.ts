declare module "pathfinding" {
  export interface FinderOptions { allowDiagonal?: boolean; dontCrossCorners?: boolean; }
  export class Grid {
    constructor(width: number, height: number);
    setWalkableAt(x: number, y: number, walkable: boolean): void;
  }
  export class AStarFinder {
    constructor(options?: FinderOptions);
    findPath(startX: number, startY: number, endX: number, endY: number, grid: Grid): number[][];
  }
  const PathFinding: { Grid: typeof Grid; AStarFinder: typeof AStarFinder; };
  export default PathFinding;
}

declare module "phaser3-rex-plugins/templates/ui/ui-plugin.js" {
  const RexUIPlugin: any;
  export default RexUIPlugin;
}
