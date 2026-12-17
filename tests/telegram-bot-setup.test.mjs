import test from "node:test";
import assert from "node:assert/strict";
import { configureTelegramBot } from "../scripts/configure-telegram-bot.mjs";

const token = "123456789:abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
const webhookUrl = "https://novara-telegram-mini-game.risus8154.workers.dev/api/telegram-webhook";
const miniAppUrl = "https://novara-telegram-mini-game.risus8154.workers.dev";

function response(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" }
  });
}

function createTelegramMock(failMethod = null) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    const method = url.split("/").at(-1);
    calls.push(method);

    if (method === failMethod) {
      return response({
        ok: false,
        error_code: 400,
        description: "Bad Request: simulated test failure"
      }, 400);
    }

    if (method === "getMe") {
      return response({ ok: true, result: { is_bot: true, username: "NovaraTapGameBot" } });
    }
    if (method === "getWebhookInfo") {
      return response({ ok: true, result: { url: webhookUrl, allowed_updates: ["message"] } });
    }
    return response({ ok: true, result: true });
  };
  return { calls, fetchImpl };
}

test("Telegram setup configures webhook and Mini App menu in the expected order", async () => {
  const mock = createTelegramMock();
  const result = await configureTelegramBot({
    token,
    webhookUrl,
    miniAppUrl,
    fetchImpl: mock.fetchImpl
  });

  assert.deepEqual(mock.calls, ["getMe", "setWebhook", "setChatMenuButton", "getWebhookInfo"]);
  assert.equal(result.webhookUrl, webhookUrl);
  assert.equal(result.miniAppUrl, miniAppUrl);
});

test("Telegram API failures identify the safe method and status without leaking the token", async () => {
  for (const method of ["getMe", "setWebhook", "setChatMenuButton", "getWebhookInfo"]) {
    const mock = createTelegramMock(method);
    await assert.rejects(
      () => configureTelegramBot({ token, webhookUrl, miniAppUrl, fetchImpl: mock.fetchImpl }),
      (error) => {
        assert.match(error.message, new RegExp("Telegram Bot API rejected " + method + " \\(HTTP 400, Telegram code 400\\)"));
        assert.match(error.message, /simulated test failure/);
        assert.equal(error.message.includes(token), false);
        return true;
      }
    );
  }
});
