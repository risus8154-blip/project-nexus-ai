import { describe, expect, it } from "vitest";
import { extractLdtkEntities, ldtkWorldPosition } from "./ldtk";

describe("LDtk map adapter", () => {
  const project = {
    levels: [{
      identifier: "Meadowbrook", worldX: 320, worldY: 96,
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
});
