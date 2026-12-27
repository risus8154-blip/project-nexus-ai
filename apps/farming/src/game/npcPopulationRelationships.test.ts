import { describe, expect, it } from "vitest";
import { generateNpcPopulation } from "./npcPopulationGenerator";
import { buildNpcHouseholdGraph } from "./npcPopulationRelationships";

describe("NOVARA NPC household and kinship graph", () => {
  it("groups members into settlement-local households", () => {
    const records = [...generateNpcPopulation({
      worldSeed: "novara-family-world",
      targetPopulation: 300,
      majorAuthoredTarget: 0,
    })];
    const graph = buildNpcHouseholdGraph(records);
    const recordsById = new Map(records.map((record) => [record.identity.id, record]));
    expect(graph.households.length).toBeGreaterThan(0);
    for (const household of graph.households) {
      for (const memberId of household.memberNpcIds) {
        expect(recordsById.get(memberId)?.identity.currentSettlementId).toBe(household.settlementId);
      }
    }
  });

  it("creates reciprocal kinship edges with consistent inverse types", () => {
    const records = [...generateNpcPopulation({
      worldSeed: "novara-kinship-world",
      targetPopulation: 500,
      majorAuthoredTarget: 0,
    })];
    const graph = buildNpcHouseholdGraph(records);
    const relationshipKeys = new Set(graph.relationships.map((edge) => [edge.fromNpcId, edge.toNpcId, edge.type].join("|")));
    expect(graph.relationships.length).toBeGreaterThan(0);
    for (const edge of graph.relationships) {
      const inverse = edge.type === "parent" ? "child" :
        edge.type === "child" ? "parent" :
        edge.type === "guardian" ? "dependant" :
        edge.type === "dependant" ? "guardian" : edge.type;
      expect(relationshipKeys.has([edge.toNpcId, edge.fromNpcId, inverse].join("|"))).toBe(true);
    }
  });

  it("records a household role for every household member", () => {
    const records = [...generateNpcPopulation({
      worldSeed: "novara-household-role-world",
      targetPopulation: 80,
      majorAuthoredTarget: 0,
    })];
    const graph = buildNpcHouseholdGraph(records);
    for (const household of graph.households) {
      expect(Object.keys(household.householdRoleByNpcId).sort()).toEqual([...household.memberNpcIds].sort());
    }
  });
});
