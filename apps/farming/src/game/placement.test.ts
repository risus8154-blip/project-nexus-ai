import { describe, expect, it } from "vitest";
import { canPlace, footprint, parseSavedLayout, rotatePlaceable, snapFarmPoint, validateLayout, type Placeable } from "./placement";

const bounds = { x: 0, y: 0, width: 400, height: 300 };
const house: Placeable = { id: "house", kind: "building", x: 100, y: 100, width: 80, height: 60, rotation: 0 };

describe("farm placement rules", () => {
  it("snaps to the placement grid", () => {
    expect(snapFarmPoint({ x: 23, y: 41 }, 16)).toEqual({ x: 16, y: 48 });
  });
  it("swaps the footprint after a quarter turn", () => {
    expect(footprint({ width: 80, height: 60, rotation: 90 })).toEqual({ width: 60, height: 80 });
    expect(rotatePlaceable(house).rotation).toBe(90);
    expect(rotatePlaceable(house, -1).rotation).toBe(270);
  });
  it("accepts an in-bounds snapped placement", () => {
    const result = canPlace({ ...house, x: 121, y: 121 }, [], bounds, 16);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.item).toMatchObject({ x: 128, y: 128 });
  });
  it("rejects placement outside the island bounds", () => {
    expect(canPlace({ ...house, x: 10, y: 10 }, [], bounds)).toMatchObject({ ok: false, reason: "outside-bounds" });
  });
  it("rejects collisions but ignores the item being moved", () => {
    expect(canPlace({ ...house, id: "moving-house", x: 112, y: 112 }, [house], bounds)).toMatchObject({ ok: false, reason: "overlap" });
    expect(canPlace(house, [house], bounds).ok).toBe(true);
  });
  it("respects locked items and rejects invalid dimensions", () => {
    expect(canPlace({ ...house, locked: true }, [], bounds)).toMatchObject({ ok: false, reason: "locked" });
    expect(canPlace({ ...house, width: 0 }, [], bounds)).toMatchObject({ ok: false, reason: "invalid" });
  });
  it("validates a whole layout without accepting overlapping items", () => {
    const result = validateLayout([house, { ...house, id: "tree", kind: "tree" }], bounds);
    expect(result.ok).toBe(false);
    expect(result.items).toHaveLength(1);
    expect(result.errors).toEqual([{ id: "tree", reason: "overlap" }]);
  });
  it("safely parses saved layout data", () => {
    expect(parseSavedLayout(null)).toEqual([]);
    expect(parseSavedLayout("{bad json")).toEqual([]);
    expect(parseSavedLayout(JSON.stringify([house, { id: "bad", kind: "tree" }]))).toEqual([house]);
  });
});
