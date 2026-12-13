import { describe, expect, it } from "vitest";
import meadowbrook from "../../maps/meadowbrook.ldtk.json";
import { extractLdtkEntities, extractLdtkLevelData, extractLdtkTiles, ldtkWorldPosition } from "./ldtk";

describe("LDtk map adapter", () => {
  const project = {
    levels: [{
      identifier: "Meadowbrook", worldX: 320, worldY: 96, pxWid: 160, pxHei: 96,
      layerInstances: [{
        __identifier: "Entities",
        entityInstances: [{ __identifier: "NPCSpawn", iid: "npc-spawn-1", px: [48, 64], width: 16, height: 16, fieldInstances: [] }]
      }]
    }]
  };
  it("extracts entity instances from the selected level", () => {
    expect(extractLdtkEntities(project, "Meadowbrook")).toEqual([{
      identifier: "NPCSpawn", iid: "npc-spawn-1", px: [48, 64], width: 16, height: 16, fields: []
    }]);
  });
  it("converts level-local pixels to world coordinates", () => {
    const [entity] = extractLdtkEntities(project, "Meadowbrook");
    expect(ldtkWorldPosition({ identifier: "Meadowbrook", worldX: 320, worldY: 96 }, entity)).toEqual({ x: 368, y: 160 });
  });
  it("rejects malformed projects and missing levels", () => {
    expect(() => extractLdtkEntities({}, "Meadowbrook")).toThrow("levels array");
    expect(() => extractLdtkEntities(project, "Unknown")).toThrow("level not found");
  });
  it("extracts layer metadata and non-zero collision grid cells", () => {
    const authored = {
      levels: [{
        identifier: "Meadowbrook", worldX: 100, worldY: 200, pxWid: 64, pxHei: 32,
        layerInstances: [{
          __identifier: "Collision", __type: "IntGrid", __gridSize: 16, __cWid: 4, __cHei: 2,
          pxTotalOffsetX: 0, pxTotalOffsetY: 0, intGridCsv: [0, 1, 0, 0, 0, 0, 2, 0]
        }]
      }]
    };
    const data = extractLdtkLevelData(authored, "Meadowbrook");
    expect(data.layers[0]).toMatchObject({ identifier: "Collision", type: "IntGrid", gridSize: 16, columns: 4, rows: 2 });
    expect(data.collision).toEqual([
      { x: 116, y: 200, width: 16, height: 16, value: 1 },
      { x: 132, y: 216, width: 16, height: 16, value: 2 }
    ]);
    expect(data).toMatchObject({ pixelWidth: 64, pixelHeight: 32 });
  });
  it("uses only the named Collision layer and clips cells to level bounds", () => {
    const authored = {
      levels: [{
        identifier: "Meadowbrook", worldX: 10, worldY: 20, pxWid: 20, pxHei: 16,
        layerInstances: [
          { __identifier: "Regions", __type: "IntGrid", __gridSize: 16, __cWid: 2, __cHei: 1, intGridCsv: [1, 1] },
          { __identifier: "Collision", __type: "Tiles", __gridSize: 16, __cWid: 2, __cHei: 1, intGridCsv: [1, 1] },
          { __identifier: "Collision", __type: "IntGrid", __gridSize: 16, __cWid: 2, __cHei: 1, intGridCsv: [1, 1] }
        ]
      }]
    };
    expect(extractLdtkLevelData(authored, "Meadowbrook").collision).toEqual([
      { x: 10, y: 20, width: 16, height: 16, value: 1 },
      { x: 26, y: 20, width: 4, height: 16, value: 1 }
    ]);
  });
  it("clips negative LDtk pixel offsets against the level's left boundary", () => {
    const authored = {
      levels: [{
        identifier: "Meadowbrook", worldX: 10, worldY: 20, pxWid: 20, pxHei: 16,
        layerInstances: [{
          __identifier: "Collision", __type: "IntGrid", __gridSize: 16, __cWid: 2, __cHei: 1,
          pxTotalOffsetX: -8, intGridCsv: [1, 1]
        }]
      }]
    };
    expect(extractLdtkLevelData(authored, "Meadowbrook").collision).toEqual([
      { x: 10, y: 20, width: 8, height: 16, value: 1 },
      { x: 18, y: 20, width: 12, height: 16, value: 1 }
    ]);
  });
  it("ignores invalid grid values and caps collision parsing to declared dimensions", () => {
    const authored = {
      levels: [{
        identifier: "Meadowbrook", worldX: 0, worldY: 0,
        layerInstances: [{
          __identifier: "Collision", __type: "IntGrid", __gridSize: 16, __cWid: 2, __cHei: 1,
          intGridCsv: [1, Number.NaN, 1, 1]
        }]
      }]
    };
    expect(extractLdtkLevelData(authored, "Meadowbrook").collision).toEqual([
      { x: 0, y: 0, width: 16, height: 16, value: 1 }
    ]);
  });
  it("extracts all authored Meadowbrook ground tiles from the LDtk fixture", () => {
    const tiles = extractLdtkTiles(meadowbrook, "Meadowbrook");
    expect(tiles).toHaveLength(35 * 33);
    expect(tiles[0]).toMatchObject({ layerIdentifier: "Ground", x: 0, y: 0 });
    expect(tiles[0].sourceY).toBe(0);
    expect(tiles.every((tile) => tile.x >= 0 && tile.x < 560 && tile.y >= 0 && tile.y < 528)).toBe(true);
    expect(new Set(tiles.map((tile) => tile.tileId)).size).toBe(4);
    expect(new Set(tiles.map((tile) => `${tile.x},${tile.y},${tile.tileId}`)).size).toBe(35 * 33);
    expect(tiles.some((tile) => tile.flipX || tile.flipY)).toBe(true);
  });
  it("preserves LDtk tile flip flags and pixel offsets", () => {
    const authored = {
      levels: [{
        identifier: "Meadowbrook", worldX: 32, worldY: 48,
        layerInstances: [{
          __identifier: "Ground", __gridSize: 16, __cWid: 2, __cHei: 1,
          pxTotalOffsetX: 8, pxTotalOffsetY: 4,
          gridTiles: [
            { px: [0, 0], src: [16, 0], f: 1, t: 1 },
            { px: [16, 0], src: [32, 0], f: 2, t: 2 }
          ]
        }]
      }]
    };
    expect(extractLdtkTiles(authored, "Meadowbrook")).toEqual([
      { layerIdentifier: "Ground", x: 8, y: 4, sourceX: 16, sourceY: 0, tileId: 1, flipX: true, flipY: false },
      { layerIdentifier: "Ground", x: 24, y: 4, sourceX: 32, sourceY: 0, tileId: 2, flipX: false, flipY: true }
    ]);
  });
  it("ignores malformed and out-of-bounds authored tiles", () => {
    const authored = {
      levels: [{
        identifier: "Meadowbrook",
        layerInstances: [{
          __identifier: "Ground", __gridSize: 16, __cWid: 1, __cHei: 1,
          gridTiles: [
            { px: [0, 0], src: [0, 0], f: 0, t: 0 },
            { px: [16, 0], src: [0, 0], f: 0, t: 0 },
            { px: ["bad", 0], src: [0, 0], f: 0, t: 0 }
          ]
        }]
      }]
    };
    expect(extractLdtkTiles(authored, "Meadowbrook")).toHaveLength(1);
  });
});
