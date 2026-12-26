import { describe, expect, it } from "vitest";
import { getMiraSchedule, stepNpcTowards } from "./havenNpcSchedule";

describe("Mira's local schedule prototype", () => {
  it("uses deterministic day phases", () => {
    expect(getMiraSchedule(10).activity).toBe("checking_journal");
    expect(getMiraSchedule(60).activity).toBe("helping_residents");
    expect(getMiraSchedule(130).activity).toBe("studying_notes");
    expect(getMiraSchedule(165).activity).toBe("resting");
    expect(getMiraSchedule(190).activity).toBe("checking_journal");
  });

  it("moves toward a waypoint without overshooting", () => {
    const next = stepNpcTowards({ x: 0, z: 0 }, { x: 1, z: 0 }, .05);
    expect(next.x).toBeCloseTo(.036);
    expect(next.z).toBe(0);
    expect(next.moving).toBe(true);
    expect(stepNpcTowards({ x: .99, z: 0 }, { x: 1, z: 0 }, .05).x).toBe(1);
  });

  it("does not move on invalid or zero delta", () => {
    expect(stepNpcTowards({ x: 0, z: 0 }, { x: 1, z: 0 }, 0)).toEqual({ x: 0, z: 0, moving: false });
  });
});
