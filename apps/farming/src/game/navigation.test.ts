import { describe, expect, it } from "vitest";
import { findCourierRoute, findFarmerRoute } from "./navigation";

describe("farm courier navigation", () => {
  it("creates a route around the creek, cottage and field plots", () => {
    const route = findCourierRoute();
    expect(route.length).toBeGreaterThan(10);
    expect(route[0]).toEqual({ x: 42, y: 490 });
    expect(route.at(-1)).toEqual({ x: 518, y: 350 });
    expect(route.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))).toBe(true);
    for (const point of route) {
      const column = Math.floor(point.x / 28);
      const row = Math.floor(point.y / 28);
      const insidePlots = column >= 3 && column <= 14 && row >= 5 && row <= 16;
      const insideCottage = column >= 13 && column <= 19 && row >= 0 && row <= 4;
      expect(insidePlots || insideCottage).toBe(false);
    }
  });

  it("blocks a destination covered by an imported LDtk collision cell", () => {
    const collision = [{ x: 504, y: 336, width: 28, height: 28, value: 1 }];
    expect(findCourierRoute(collision)).toEqual([]);
    expect(findCourierRoute()).toEqual(findCourierRoute([]));
  });

  it("ignores malformed and out-of-bounds collision rectangles", () => {
    expect(findCourierRoute([
      { x: Number.NaN, y: 0, width: 16, height: 16, value: 1 },
      { x: -100, y: -100, width: 20, height: 20, value: 1 }
    ])).toEqual(findCourierRoute());
  });
  it("routes the farmer from Meadowbrook into the new greenhouse zone", () => {
    const route = findFarmerRoute(286, 151, 820, 300);
    expect(route.length).toBeGreaterThan(12);
    expect(route.at(-1)).toEqual({ x: 820, y: 300 });
    expect(route.every((point) => point.x >= 0 && point.x <= 1120 && point.y >= 0 && point.y <= 952)).toBe(true);
  });

  it("routes through the orchard lanes while avoiding tree trunks", () => {
    const route = findFarmerRoute(820, 300, 800, 700);
    expect(route.length).toBeGreaterThan(8);
    expect(route.at(-1)).toEqual({ x: 800, y: 700 });
    expect(route.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))).toBe(true);
  });

  it("avoids the six orchard trunk cells while crossing the new district", () => {
    const route = findFarmerRoute(820, 300, 800, 700);
    const trunkCells = new Set(["25:22", "29:21", "34:22", "26:26", "31:27", "36:26"]);
    for (const point of route) {
      const cell = `${Math.floor(point.x / 28)}:${Math.floor(point.y / 28)}`;
      expect(trunkCells.has(cell)).toBe(false);
    }
  });

  it("does not walk through the greenhouse footprint", () => {
    const route = findFarmerRoute(286, 151, 810, 220);
    expect(route.length).toBeGreaterThan(5);
    expect(route.at(-1)).not.toEqual({ x: 810, y: 220 });
  });
});
