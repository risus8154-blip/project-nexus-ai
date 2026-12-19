import { describe, expect, it } from "vitest";
import {
  clampFarmCameraScroll,
  clampFarmZoom,
  farmCameraScrollAfterZoom,
  farmCameraScrollForCenter,
  FARM_CAMERA_BOUNDS
} from "./camera";

describe("farm camera helpers", () => {
  it("clamps zoom to a safe mobile-friendly range", () => {
    expect(clampFarmZoom(-3)).toBe(0.18);
    expect(clampFarmZoom(9)).toBe(2.2);
    expect(clampFarmZoom(Number.NaN)).toBe(1);
  });

  it("keeps camera scroll inside the explorable meadow bounds", () => {
    expect(clampFarmCameraScroll(-9999, 9999, 560, 520, 1)).toEqual({
      scrollX: FARM_CAMERA_BOUNDS.x,
      scrollY: FARM_CAMERA_BOUNDS.y + FARM_CAMERA_BOUNDS.height - 520
    });
  });

  it("keeps the selected screen point anchored when zooming", () => {
    const before = { scrollX: 0, scrollY: 0, zoom: 1 };
    const anchor = { x: 280, y: 260 };
    const next = farmCameraScrollAfterZoom(
      before.scrollX, before.scrollY,
      anchor.x, anchor.y,
      before.zoom, 1.5,
      560, 520
    );
    expect(next.scrollX + anchor.x / 1.5).toBeCloseTo(280);
    expect(next.scrollY + anchor.y / 1.5).toBeCloseTo(260);
  });

  it("allows bounded camera jumps to the greenhouse, orchard and market on mobile", () => {
    expect(FARM_CAMERA_BOUNDS.x + FARM_CAMERA_BOUNDS.width).toBeGreaterThanOrEqual(1600);
    expect(FARM_CAMERA_BOUNDS.y + FARM_CAMERA_BOUNDS.height).toBeGreaterThanOrEqual(1450);
    const orchard = clampFarmCameraScroll(650, 450, 390, 480, 1.05);
    expect(orchard.scrollX).toBeGreaterThan(560);
    expect(orchard.scrollY).toBeGreaterThan(400);
    const market = clampFarmCameraScroll(560, 140, 390, 480, 0.9);
    expect(market.scrollX).toBe(560);
    expect(market.scrollY).toBe(140);
  });

  it("keeps oversized portrait viewports centred on the island instead of below it", () => {
    expect(FARM_CAMERA_BOUNDS.y + FARM_CAMERA_BOUNDS.height / 2).toBe(338);
  });

  it("fits a portrait viewport around the island using the resized dimensions", () => {
    const zoom = Math.min(412 / 1840, 839 / 1450);
    const scroll = farmCameraScrollForCenter(420, 325, 412, 839, zoom);
    expect(scroll.scrollX + 412 / (2 * zoom)).toBeCloseTo(420);
    expect(scroll.scrollY + 839 / (2 * zoom)).toBeCloseTo(325);
  });

  it("centres the viewport when it is larger than the available bounds", () => {
    const bounds = { x: -10, y: -20, width: 100, height: 80 };
    expect(clampFarmCameraScroll(500, 500, 400, 300, 1, bounds)).toEqual({
      scrollX: -160,
      scrollY: -130
    });
  });
});
