import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const app = readFileSync(join(process.cwd(), "src/App.tsx"), "utf8");
const progressionSql = readFileSync(join(process.cwd(), "../../supabase/changes/20261213_novara_farming_xp_land_progression.sql"), "utf8");
const progressionForwardFixSql = readFileSync(join(process.cwd(), "../../supabase/changes/20261214_novara_farming_progression_xp_status_forward_fix.sql"), "utf8");

describe("NOVARA Level 100 XP remaining backend contract", () => {
  it("returns an explicit zero XP requirement at the server-side level cap", () => {
    expect(progressionSql).toMatch(/'xpToNextLevel',case when v_level<100 then v_need else 0 end/i);
    expect(progressionForwardFixSql).toMatch(/'xpToNextLevel',case when v_level<100 then v_need else 0 end/i);
  });
  it("preserves the server zero sentinel in the client", () => {
    expect(app).toContain("Number(data.xpToNextLevel??1206)");
    expect(app).not.toContain("Number(data.xpToNextLevel||1206)");
  });
});
