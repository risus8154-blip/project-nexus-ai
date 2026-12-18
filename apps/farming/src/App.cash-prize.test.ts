import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("./App.tsx", import.meta.url), "utf8");

describe("NOVARA Farming token-only presentation", () => {
  it("does not advertise unconfirmed cash prizes or payment terms", () => {
    expect(app).not.toContain("$100,000");
    expect(app).not.toContain("USD PRIZE POOL");
    expect(app).not.toContain("payment terms");
    expect(app).not.toContain("championship-banner");
    expect(app).not.toContain("level-100-championship");
  });

  it("does not perform unrelated public-IP championship eligibility checks during farm sign-in", () => {
    expect(app).not.toContain("getChampionshipEligibility");
    expect(app).not.toContain("refreshChampionshipEligibility");
  });

  it("preserves NOVARA XP and land progression in the Farming UI", () => {
    expect(app).toContain("xpLevel");
    expect(app).toContain("Land Expansion");
    expect(app).toContain("NOVARA Tokens");
  });
});
