import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const DEFAULT_WEBHOOK_URL = "https://novara-telegram-mini-game.risus8154.workers.dev/api/telegram-webhook";
const DEFAULT_MINIAPP_URL = "https://novara-telegram-mini-game.risus8154.workers.dev";

function deriveWebhookSecret(botToken) {
  return crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode("NOVARA_TELEGRAM_WEBHOOK_V1:" + botToken)
  ).then((digest) =>
    [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("")
  );
}

async function telegramApi(token, method, payload, fetchImpl) {
  const response = await fetchImpl("https://api.telegram.org/bot" + token + "/" + method, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000)
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.ok !== true) {
    const apiCode = Number.isInteger(result?.error_code) ? ", Telegram code " + result.error_code : "";
    const description = typeof result?.description === "string"
      ? result.description.replace(/[\\r\\n\\t]+/g, " ").slice(0, 180)
      : "No safe diagnostic returned.";
    throw new Error("Telegram Bot API rejected " + method + " (HTTP " + response.status + apiCode + "): " + description);
  }
  return result.result;
}

function validateHttpsUrl(value, label) {
  let parsed;
  try { parsed = new URL(value); } catch { throw new Error(label + " must be a valid URL."); }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error(label + " must be a clean HTTPS URL without credentials, query or fragment.");
  }
  return parsed.toString().replace(/\/$/, "");
}

export async function configureTelegramBot({
  token,
  webhookUrl = DEFAULT_WEBHOOK_URL,
  miniAppUrl = DEFAULT_MINIAPP_URL,
  expectedBotUsername = "NovaraTapGameBot",
  fetchImpl = fetch
}) {
  if (typeof token !== "string" || token.trim().length < 20) {
    throw new Error("TELEGRAM_BOT_TOKEN is missing or invalid.");
  }
  const safeWebhookUrl = validateHttpsUrl(webhookUrl, "NOVARA_WEBHOOK_URL");
  const safeMiniAppUrl = validateHttpsUrl(miniAppUrl, "NOVARA_MINIAPP_URL");
  const identity = await telegramApi(token, "getMe", {}, fetchImpl);
  if (identity?.is_bot !== true ||
      String(identity?.username || "").toLowerCase() !== expectedBotUsername.toLowerCase()) {
    throw new Error("Production Telegram token did not resolve to the expected @" + expectedBotUsername + " bot.");
  }
  const secretToken = await deriveWebhookSecret(token);

  await telegramApi(token, "setWebhook", {
    url: safeWebhookUrl,
    secret_token: secretToken,
    allowed_updates: ["message"],
    drop_pending_updates: false
  }, fetchImpl);

  await telegramApi(token, "setChatMenuButton", {
    menu_button: {
      type: "web_app",
      text: "Play NOVARA",
      web_app: { url: safeMiniAppUrl }
    }
  }, fetchImpl);

  const info = await telegramApi(token, "getWebhookInfo", {}, fetchImpl);
  if (info?.url !== safeWebhookUrl) {
    throw new Error("Telegram webhook verification failed: URL does not match.");
  }
  if (Array.isArray(info.allowed_updates) && !info.allowed_updates.includes("message")) {
    throw new Error("Telegram webhook verification failed: message updates are not enabled.");
  }
  return {
    webhookUrl: safeWebhookUrl,
    miniAppUrl: safeMiniAppUrl,
    allowedUpdates: info.allowed_updates || ["message"],
    pendingUpdateCount: Number.isSafeInteger(info.pending_update_count) ? info.pending_update_count : null
  };
}

async function main() {
  const token = process.env.TELEGRAM_BOT_TOKEN || "";
  await configureTelegramBot({
    token,
    webhookUrl: process.env.NOVARA_WEBHOOK_URL || DEFAULT_WEBHOOK_URL,
    miniAppUrl: process.env.NOVARA_MINIAPP_URL || DEFAULT_MINIAPP_URL,
    expectedBotUsername: process.env.NOVARA_EXPECTED_TELEGRAM_BOT_USERNAME || "NovaraTapGameBot"
  });
  // Do not log values derived from environment variables or the Bot API.
  console.log("NOVARA Telegram webhook configured and verified for @NovaraTapGameBot.");
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => {
    // Surface only sanitized method/status diagnostics; never log the bot token or request URL.
    const message = error instanceof Error ? error.message : "Unknown Telegram setup failure.";
    const safeMessage = message
      .replace(/https:\\/\\/api\\.telegram\\.org\\/bot[^/\\s]+/g, "https://api.telegram.org/bot[REDACTED]")
      .replace(/[\\r\\n\\t]+/g, " ")
      .slice(0, 320);
    console.error("NOVARA Telegram setup failed:", safeMessage);
    process.exitCode = 1;
  });
}
