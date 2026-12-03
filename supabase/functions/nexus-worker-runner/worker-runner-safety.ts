export const OPENROUTER_FREE_MODELS = [
  "baidu/ernie-5.5-flash-preview:free",
  "nvidia/nemotron-3.5-super-vl:free",
] as const;

export function extractOpenRouterText(content: unknown): string {
  if (typeof content === "string") return content.trim();

  if (!Array.isArray(content)) return "";

  return content
    .map(part => {
      if (!part || typeof part !== "object") return "";
      const block = part as Record<string, unknown>;
      if (typeof block.text === "string") return block.text;
      if (typeof block.content === "string") return block.content;
      return "";
    })
    .filter(Boolean)
    .join("\n")
    .trim();
}


export async function parseOpenRouterResponse(
  response: Response,
  fallbackModel: string,
  apiKey = "",
): Promise<{ model: string; answer: string }> {
  let body: string;

  try {
    body = await response.text();
  } catch (error) {
    throw new Error(
      "OpenRouter response body could not be read: " +
        sanitizeProviderDiagnostic(error, apiKey),
    );
  }

  if (!response.ok) {
    let detail = body;
    try {
      const parsed = JSON.parse(body);
      detail = parsed?.error?.message || parsed?.message || body;
    } catch {
      // Preserve only a short sanitized provider diagnostic below.
    }
    throw new Error(
      "OpenRouter HTTP " + response.status + ": " + sanitizeProviderDiagnostic(detail, apiKey),
    );
  }

  let payload: any;
  try {
    payload = JSON.parse(body);
  } catch (error) {
    throw new Error(
      "OpenRouter returned invalid JSON: " +
        sanitizeProviderDiagnostic(error, apiKey),
    );
  }

  const answer = extractOpenRouterText(payload?.choices?.[0]?.message?.content);
  if (!answer) throw new Error("OpenRouter returned an empty text response.");

  const model = sanitizeProviderDiagnostic(payload?.model || fallbackModel, apiKey);
  return { model: model.slice(0, 160), answer };
}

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
