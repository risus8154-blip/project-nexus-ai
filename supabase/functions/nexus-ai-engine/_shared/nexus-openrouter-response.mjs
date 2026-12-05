const GEMINI_FREE_MODEL_PATTERN = /^google\/gemini-[a-z0-9][a-z0-9._-]*:free$/i;

export function getOpenRouterModelCandidates(configuredModel, fallbackModels) {
  const configured = typeof configuredModel === "string" ? configuredModel.trim() : "";
  const fallbacks = Array.isArray(fallbackModels)
    ? fallbackModels.filter((model) => typeof model === "string" && model.trim())
    : [];

  if (!configured) return [...fallbacks];
  if (!GEMINI_FREE_MODEL_PATTERN.test(configured)) {
    throw new Error(
      "NEXUS_OPENROUTER_MODEL must be an OpenRouter Google Gemini model ID ending in :free. Paid or unverified model IDs are blocked.",
    );
  }
  return [...new Set([configured, ...fallbacks])];
}

function textFromContent(content) {
  if (typeof content === "string") return content.trim();
  if (!Array.isArray(content)) return "";

  return content.map((part) => {
    if (typeof part === "string") return part;
    if (!part || typeof part !== "object") return "";
    if (
      (part.type === "text" || part.type === "output_text" || part.type === "text_delta") &&
      typeof part.text === "string"
    ) return part.text;
    return "";
  }).filter(Boolean).join("\n").trim();
}

export function extractOpenRouterAssistant(data) {
  const raw = data?.choices?.[0]?.message;
  const assistant = raw && typeof raw === "object"
    ? raw
    : typeof data?.output_text === "string" && data.output_text.trim()
      ? { role: "assistant", content: data.output_text }
      : null;
  const toolCalls = Array.isArray(assistant?.tool_calls) ? assistant.tool_calls : [];
  const text = textFromContent(assistant?.content) ||
    (typeof assistant?.refusal === "string" ? assistant.refusal.trim() : "") ||
    (typeof data?.output_text === "string" ? data.output_text.trim() : "");

  return { assistant, toolCalls, text };
}
