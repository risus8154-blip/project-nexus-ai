export const OPENROUTER_FREE_MODELS = [
  "openrouter/free",
  "baidu/ernie-5.5-flash-preview:free",
] as const;

export class OpenRouterRateLimitError extends Error {
  readonly retryAfterSeconds: number;

  constructor(message: string, retryAfterSeconds: number) {
    super(message);
    this.name = "OpenRouterRateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function readRetryAfterSeconds(response: Response): number {
  const raw = response.headers.get("retry-after") || "";
  let seconds = Number(raw);

  if (!Number.isFinite(seconds) || seconds <= 0) {
    const date = Date.parse(raw);
    seconds = Number.isFinite(date)
      ? Math.ceil((date - Date.now()) / 1000)
      : 900;
  }

  // Respect provider backoff but cap a bad header to six hours.
  return Math.max(15, Math.min(21_600, Math.ceil(seconds)));
}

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
    const safeDetail = sanitizeProviderDiagnostic(detail, apiKey);
    if (response.status === 429) {
      throw new OpenRouterRateLimitError(
        "OpenRouter HTTP 429: " + safeDetail,
        readRetryAfterSeconds(response),
      );
    }
    throw new Error(
      "OpenRouter HTTP " + response.status + ": " + safeDetail,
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

  const choice = payload?.choices?.[0] || {};
  const message = choice?.message || {};
  const content = message.content;
  const answer = extractOpenRouterText(content);
  if (!answer) {
    const finishReason = typeof choice.finish_reason === "string"
      ? choice.finish_reason.slice(0, 40)
      : "unknown";
    const contentType = Array.isArray(content)
      ? "blocks"
      : content === null || content === undefined
        ? "null"
        : typeof content;
    const reasoningOnly = typeof message.reasoning === "string" && message.reasoning.length > 0;
    const completionTokens = Number.isFinite(payload?.usage?.completion_tokens)
      ? payload.usage.completion_tokens
      : "unknown";
    const reasoningTokens = Number.isFinite(payload?.usage?.completion_tokens_details?.reasoning_tokens)
      ? payload.usage.completion_tokens_details.reasoning_tokens
      : "unknown";
    throw new Error(
      "OpenRouter empty text (finish_reason=" + finishReason +
      ", content_type=" + contentType +
      ", reasoning_only=" + reasoningOnly +
      ", completion_tokens=" + completionTokens +
      ", reasoning_tokens=" + reasoningTokens + ").",
    );
  }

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


import { getWorkerRetryPlan } from "./retry-policy.mjs";
export { getWorkerRetryPlan };
