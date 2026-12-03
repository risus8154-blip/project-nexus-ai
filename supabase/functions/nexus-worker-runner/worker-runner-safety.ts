export const OPENROUTER_FREE_MODELS = [
  "openrouter/free",
  "nvidia/nemotron-3.5-lightning:free",
  "inclusionai/ling-3.2-flash:free",
] as const;

const MAX_PROVIDER_DIAGNOSTIC_LENGTH = 240;

/**
 * Keep provider failures useful for debugging without persisting credentials,
 * raw control characters, or unbounded upstream error responses.
 */
export function sanitizeProviderDiagnostic(raw: unknown, apiKey = ""): string {
  let message = raw instanceof Error
    ? raw.message
    : typeof raw === "string"
      ? raw
      : String(raw ?? "Unknown provider error");

  if (apiKey) message = message.split(apiKey).join("[redacted]");

  return message
    .replace(/sk-or-v1-[A-Za-z0-9_-]+/gi, "[redacted]")
    .replace(/\bBearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/\b(?:sk|rk|pk)-[A-Za-z0-9_-]{16,}\b/gi, "[redacted]")
    .replace(/((?:api[_-]?key|access[_-]?token|refresh[_-]?token|secret|token|password|passwd|authorization)\s*[:=]\s*)["']?[^\s"',;]+/gi, "$1[redacted]")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[^\x20-\x7E]/g, "")
    .slice(0, MAX_PROVIDER_DIAGNOSTIC_LENGTH);
}
