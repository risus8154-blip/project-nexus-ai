import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("Production release verifies the exact Telegram bot and live webhook before deployment", () => {
  const workflow = fs.readFileSync(
    ".github/workflows/novara-production-deploy.yml",
    "utf8"
  );

  assert.match(workflow, /getMe/);
  assert.match(workflow, /novaratapgamebot/);
  assert.match(workflow, /getWebhookInfo/);
  assert.match(workflow, /https:\/\/novara-telegram-mini-game\.risus8154\.workers\.dev\/api\/telegram-webhook/);
  assert.match(workflow, /allowed_updates/);
  assert.match(workflow, /includes\('message'\)/);
  assert.match(workflow, /Production Telegram webhook URL and message-update configuration preflight PASS/);
});
