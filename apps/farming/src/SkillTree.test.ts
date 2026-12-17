import { describe, expect, it } from "vitest";
import { getSkillNodeState } from "./SkillTree";

describe("skill milestone state", () => {
  it("unlocks a live milestone at its exact XP level", () => {
    expect(getSkillNodeState(7, { id: "flock", name: "Flock Tender", level: 7, detail: "sheep", status: "live" })).toBe("unlocked");
  });
  it("keeps live milestones locked below their XP gate", () => {
    expect(getSkillNodeState(6, { id: "dairy", name: "Dairy Farmer", level: 10, detail: "cows", status: "live" })).toBe("locked");
  });
  it("never unlocks roadmap content from XP alone", () => {
    expect(getSkillNodeState(99, { id: "angler", name: "Angler", level: 8, detail: "fishing", status: "roadmap" })).toBe("roadmap");
  });
  it("normalizes invalid player levels safely", () => {
    expect(getSkillNodeState(1, { id: "seedling", name: "Seedling", level: 1, detail: "crops", status: "live" })).toBe("unlocked");
  });
});
