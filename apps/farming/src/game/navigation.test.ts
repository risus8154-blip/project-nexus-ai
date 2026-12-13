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
});
