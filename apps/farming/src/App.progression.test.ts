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

const progressionSql = readFileSync(new URL("../../../supabase/changes/20261213_novara_farming_xp_land_progression.sql", import.meta.url), "utf8");
const progressionForwardFixSql = readFileSync(new URL("../../../supabase/changes/20261214_novara_farming_progression_xp_status_forward_fix.sql", import.meta.url), "utf8");

describe("NOVARA Level 100 XP remaining contract", () => {
  it("returns an explicit zero XP requirement at the server-side level cap", () => {
    expect(progressionSql).toMatch(/'xpToNextLevel',case when v_level<100 then v_need else 0 end/i);
    expect(progressionForwardFixSql).toMatch(/'xpToNextLevel',case when v_level<100 then v_need else 0 end/i);
  });

  it("preserves the server's zero XP requirement in the client", () => {
    expect(app).toContain("Number(data.xpToNextLevel??1206)");
    expect(app).not.toContain("Number(data.xpToNextLevel||1206)");
  });
});

describe("NOVARA fixed land pricing presentation", () => {
  it("does not expose a player-specific recovery horizon", () => {
    expect(app).not.toContain("landUpgradeRecoveryDays");
    expect(app).not.toContain("Recovery period");
    expect(app).not.toContain("45-day reward cap");
  });

  it("keeps land upgrade eligibility separate from the fixed NOVARA price", () => {
    expect(app).toContain("landUpgradeEligible");
    expect(app).toContain("landUpgradeCost");
    expect(app).toContain("Fixed land price is not configured yet");
    expect(app).toContain("Upgrade land with NOVARA Tokens");
  });
});
