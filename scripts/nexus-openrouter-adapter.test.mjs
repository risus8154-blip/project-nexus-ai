import test from "node:test";
import assert from "node:assert/strict";
import { extractOpenRouterAssistant, getOpenRouterModelCandidates } from "../supabase/functions/nexus-ai-engine/_shared/nexus-openrouter-response.mjs";

const defaults = [
  "openrouter/free",
  "nvidia/nemotron-3.5-lightning:free",
  "inclusionai/ling-3.2-flash:free",
];

test("uses the existing free route when no Gemini model is configured", () => {
  assert.deepEqual(getOpenRouterModelCandidates("", defaults), defaults);
});

test("prioritizes an explicitly configured free Gemini model through OpenRouter", () => {
  const models = getOpenRouterModelCandidates("google/gemini-2.5-flash:free", defaults);
  assert.equal(models[0], "google/gemini-2.5-flash:free");
  assert.deepEqual(models.slice(1), defaults);
});

test("blocks paid or non-Gemini model overrides before any provider request", () => {
  assert.throws(() => getOpenRouterModelCandidates("google/gemini-2.5-flash", defaults), /ending in :free/);
  assert.throws(() => getOpenRouterModelCandidates("openai/gpt-4.1", defaults), /Google Gemini/);
});

test("extracts normal OpenAI-compatible assistant string content", () => {
  const parsed = extractOpenRouterAssistant({
    choices: [{ message: { role: "assistant", content: "  Hello NEXUS  " } }],
  });
  assert.equal(parsed.text, "Hello NEXUS");
  assert.equal(parsed.toolCalls.length, 0);
});

test("extracts structured text content arrays from compatible adapters", () => {
  const parsed = extractOpenRouterAssistant({
    choices: [{
      message: {
        role: "assistant",
        content: [{ type: "text", text: "Gemini " }, { type: "output_text", text: "response" }],
      },
    }],
  });
  assert.equal(parsed.text, "Gemini \nresponse");
});

test("preserves tool calls even when assistant content is null", () => {
  const call = { id: "call_1", type: "function", function: { name: "web_search", arguments: "{}" } };
  const parsed = extractOpenRouterAssistant({
    choices: [{ message: { role: "assistant", content: null, tool_calls: [call] } }],
  });
  assert.equal(parsed.text, "");
  assert.deepEqual(parsed.toolCalls, [call]);
});

test("never treats private reasoning fields as user-facing answer text", () => {
  const parsed = extractOpenRouterAssistant({
    choices: [{ message: { role: "assistant", content: null, reasoning: "internal reasoning" } }],
  });
  assert.equal(parsed.text, "");
});
