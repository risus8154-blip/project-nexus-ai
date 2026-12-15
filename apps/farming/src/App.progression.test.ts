import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("./App.tsx", import.meta.url), "utf8");

describe("NOVARA initial XP progression display", () => {
  it("uses the level-1 XP requirement from the server progression curve", () => {
    // ceil(1192.5 + 13 * 1) = 1206 XP.
    expect(app).toContain("xpToNextLevel:1206");
    expect(app).toContain("Number(data.xpToNextLevel??1206)");
    expect(app).not.toContain("Number(data.xpToNextLevel||1206)");
  });

  it("preserves the server zero sentinel at the Level 100 cap", () => {
    // The server returns 0 at Level 100; a truthy fallback would incorrectly show 1,206 XP remaining.
    expect(app).toContain("Number(data.xpToNextLevel??1206)");
  });

  it("keeps the shared daily XP cap at 25", () => {
    expect(app).toContain("xpDailyCap:25");
    expect(app).toContain("Number(data.xpDailyCap||25)");
  });
});
