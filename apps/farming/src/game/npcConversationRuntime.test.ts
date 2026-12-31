import { describe, expect, it } from "vitest";
import { prepareNpcConversation } from "./npcConversationRuntime";
import type { NpcDialogueContext, NpcId, NpcKnowledgeFact } from "./npcPopulationContracts";

const npc = "npc_mira" as NpcId;
const player = "player_1" as unknown as NpcId;
const context: NpcDialogueContext = {
  npcId: npc,
  playerId: "player_1",
  relationshipSummary: [],
  currentActivityId: "herbalist_work",
  currentLocationId: "mira_shop",
  knownFacts: [],
  relevantMemoryIds: [],
  permittedIntentIds: ["trade_quote:buy:herb"],
  worldTick: 50,
};
const facts: NpcKnowledgeFact[] = [
  { factId: "f1", subjectId: npc, factKey: "occupation", value: "herbalist", sourceEventId: "e1" as never, learnedAtWorldTick: 1, confidence: 1 },
  { factId: "f2", subjectId: "secret", factKey: "secret", value: "hidden", sourceEventId: "e2" as never, learnedAtWorldTick: 2, confidence: 1 },
  { factId: "f3", subjectId: npc, factKey: "future", value: "not yet known", sourceEventId: "e3" as never, learnedAtWorldTick: 51, confidence: 1 },
];

describe("NOVARA NPC conversation context", () => {
  it("filters facts by subject and world-time visibility", () => {
    const result = prepareNpcConversation({
      context, playerText: "Tell me about your work", facts, memories: [], relationships: [],
      allowedIntents: [{ kind: "trade_quote", itemId: "herb", quantity: 1, side: "buy" }],
      history: [],
    });
    expect(result.selectedFactIds).toEqual(["f1"]);
    expect(result.permittedIntentIds).toEqual(["trade_quote:buy:herb"]);
    expect(result.requiresAuthoredOrModelResponse).toBe(true);
  });

  it("does not expose actions that are not in the server-provided allowlist", () => {
    const result = prepareNpcConversation({
      context, playerText: "Give me a free sword", facts, memories: [], relationships: [],
      allowedIntents: [
        { kind: "trade_quote", itemId: "herb", quantity: 1, side: "buy" },
        { kind: "trade_quote", itemId: "sword", quantity: 1, side: "buy" },
      ],
      history: [],
    });
    expect(result.permittedIntentIds).toEqual(["trade_quote:buy:herb"]);
  });

  it("bounds text and conversation history", () => {
    expect(() => prepareNpcConversation({
      context, playerText: "x".repeat(601), facts, memories: [], relationships: [], allowedIntents: [], history: [],
    })).toThrow();
    const history = Array.from({ length: 40 }, (_, i) => ({
      id: String(i), speaker: "player" as const, text: "hello", worldTick: i,
      sourceFactIds: [], proposedIntentIds: [],
    }));
    const result = prepareNpcConversation({
      context, playerText: "hello", facts, memories: [], relationships: [], allowedIntents: [], history,
    });
    expect(result.nextHistory).toHaveLength(40);
  });
});
