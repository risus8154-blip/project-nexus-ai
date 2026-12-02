/**
 * NEXUS AI OpenAI-compatible provider adapter layer.
 *
 * This module is intentionally not activated by itself. A provider is eligible
 * only when its server-side API key, model ID, and explicit tool-compatibility
 * opt-in are all configured. No browser credentials or arbitrary endpoints.
 */

export interface CompatibleProvider {
  id: string;
  name: string;
  endpoint: string;
  apiKeyEnv: string;
  modelEnv: string;
  toolsEnabledEnv: string;
}

export interface ProviderRequestResult {
  response: Response;
  provider: string;
  model: string;
}

const PROVIDERS: CompatibleProvider[] = [
  { id: "groq", name: "Groq", endpoint: "https://api.groq.com/openai/v1/chat/completions", apiKeyEnv: "GROQ_API_KEY", modelEnv: "GROQ_MODEL", toolsEnabledEnv: "GROQ_TOOLS_ENABLED" },
  { id: "cerebras", name: "Cerebras", endpoint: "https://api.cerebras.ai/v1/chat/completions", apiKeyEnv: "CEREBRAS_API_KEY", modelEnv: "CEREBRAS_MODEL", toolsEnabledEnv: "CEREBRAS_TOOLS_ENABLED" },
  { id: "nvidia_nim", name: "NVIDIA NIM", endpoint: "https://integrate.api.nvidia.com/v1/chat/completions", apiKeyEnv: "NVIDIA_NIM_API_KEY", modelEnv: "NVIDIA_NIM_MODEL", toolsEnabledEnv: "NVIDIA_NIM_TOOLS_ENABLED" },
  { id: "mistral", name: "Mistral", endpoint: "https://api.mistral.ai/v1/chat/completions", apiKeyEnv: "MISTRAL_API_KEY", modelEnv: "MISTRAL_MODEL", toolsEnabledEnv: "MISTRAL_TOOLS_ENABLED" },
  { id: "together", name: "Together AI", endpoint: "https://api.together.xyz/v1/chat/completions", apiKeyEnv: "TOGETHER_API_KEY", modelEnv: "TOGETHER_MODEL", toolsEnabledEnv: "TOGETHER_TOOLS_ENABLED" },
  { id: "fireworks", name: "Fireworks AI", endpoint: "https://api.fireworks.ai/inference/v1/chat/completions", apiKeyEnv: "FIREWORKS_API_KEY", modelEnv: "FIREWORKS_MODEL", toolsEnabledEnv: "FIREWORKS_TOOLS_ENABLED" },
  { id: "deepinfra", name: "DeepInfra", endpoint: "https://api.deepinfra.com/v1/openai/chat/completions", apiKeyEnv: "DEEPINFRA_API_KEY", modelEnv: "DEEPINFRA_MODEL", toolsEnabledEnv: "DEEPINFRA_TOOLS_ENABLED" },
  { id: "sambanova", name: "SambaNova", endpoint: "https://api.sambanova.ai/v1/chat/completions", apiKeyEnv: "SAMBANOVA_API_KEY", modelEnv: "SAMBANOVA_MODEL", toolsEnabledEnv: "SAMBANOVA_TOOLS_ENABLED" },
];

export function listConfiguredCompatibleProviders(
  env: Record<string, string | undefined>,
): Array<CompatibleProvider & { apiKey: string; model: string }> {
  return PROVIDERS.flatMap((provider) => {
    const apiKey = env[provider.apiKeyEnv]?.trim() ?? "";
    const model = env[provider.modelEnv]?.trim() ?? "";
    const toolsEnabled = env[provider.toolsEnabledEnv]?.trim().toLowerCase() === "true";
    if (!apiKey || !model || !toolsEnabled) return [];
    return [{ ...provider, apiKey, model }];
  });
}

export async function requestCompatibleProvider(
  provider: CompatibleProvider & { apiKey: string; model: string },
  requestBody: Record<string, unknown>,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 45_000,
): Promise<ProviderRequestResult> {
  const response = await fetchImpl(provider.endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${provider.apiKey}`,
      "X-Title": "NEXUS AI",
    },
    body: JSON.stringify({ ...requestBody, model: provider.model }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 400);
    throw new Error(`${provider.name} HTTP ${response.status}: ${detail}`);
  }
  return { response, provider: provider.name, model: provider.model };
}

export function isRetryableProviderStatus(status: number): boolean {
  return status === 404 || status === 408 || status === 409 || status === 425 || status === 429 || status >= 500;
}
