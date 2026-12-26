import { describe, expect, it } from "vitest";
import { stepPlayerMovement } from "./playerMovement";

describe("stepPlayerMovement", () => {
  it("does not move when no direction is pressed", () => {
    expect(stepPlayerMovement({ x: 1, z: 2, yaw: 0.5 }, {}, 1 / 30, 0))
      .toEqual({ x: 1, z: 2, yaw: 0.5, moving: false });
  });

  it("moves forward relative to the camera", () => {
    const result = stepPlayerMovement({ x: 0, z: 0, yaw: 0 }, { forward: true }, 0.05, 0);
    expect(result.x).toBeCloseTo(0);
    expect(result.z).toBeCloseTo(-0.16);
    expect(result.moving).toBe(true);
  });

  it("normalizes diagonal movement so it is not faster", () => {
    const straight = stepPlayerMovement({ x: 0, z: 0, yaw: 0 }, { forward: true }, 0.05, 0);
    const diagonal = stepPlayerMovement({ x: 0, z: 0, yaw: 0 }, { forward: true, right: true }, 0.05, 0);
    expect(Math.hypot(diagonal.x, diagonal.z)).toBeCloseTo(Math.hypot(straight.x, straight.z));
  });

  it("keeps the player inside the island movement boundary", () => {
    const result = stepPlayerMovement({ x: 8.49, z: 0, yaw: 0 }, { right: true }, 0.05, Math.PI / 2);
    expect(Math.hypot(result.x, result.z)).toBeLessThanOrEqual(8.5 + 1e-9);
  });

  it("caps large frame deltas to avoid movement jumps after a pause", () => {
    const result = stepPlayerMovement({ x: 0, z: 0, yaw: 0 }, { forward: true }, 5, 0);
    expect(Math.hypot(result.x, result.z)).toBeCloseTo(0.16);
  });
});
