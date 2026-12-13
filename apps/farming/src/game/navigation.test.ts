import { describe, expect, it } from "vitest";
import { findCourierRoute } from "./navigation";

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

  it("respects imported LDtk collision rectangles without changing default routing", () => {
    const collision = [{ x: 140, y: 476, width: 392, height: 28, value: 1 }];
    const route = findCourierRoute(collision);
    expect(route.length).toBeGreaterThan(10);
    for (const point of route) {
      const insideImportedWall = point.x >= 140 && point.x < 532 && point.y >= 476 && point.y < 504;
      expect(insideImportedWall).toBe(false);
    }
    expect(findCourierRoute()).toEqual(findCourierRoute([]));
  });

  it("ignores malformed and out-of-bounds collision rectangles", () => {
    expect(findCourierRoute([
      { x: Number.NaN, y: 0, width: 16, height: 16, value: 1 },
      { x: -100, y: -100, width: 20, height: 20, value: 1 }
    ])).toEqual(findCourierRoute());
  });
});
