import { describe, expect, it } from "vitest";
import { getFishingBiteDelay } from "./FishingPractice";

describe("fishing practice timing", () => {
  it("keeps the bite delay inside the intended 1.2–3 second range", () => {
    expect(getFishingBiteDelay(0)).toBe(1200);
    expect(getFishingBiteDelay(0.5)).toBe(2100);
    expect(getFishingBiteDelay(0.999999)).toBeLessThan(3000);
  });

  it("clamps invalid and out-of-range random inputs safely", () => {
    expect(getFishingBiteDelay(-1)).toBe(1200);
    expect(getFishingBiteDelay(Number.NaN)).toBe(1200);
    expect(getFishingBiteDelay(2)).toBeLessThan(3000);
  });
});
