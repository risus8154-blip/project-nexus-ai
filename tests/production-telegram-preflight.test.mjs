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

test("Production Telegram restore uses the current verified token and synchronizes the Worker secret", () => {
  const restoreWorkflow = fs.readFileSync(
    ".github/workflows/novara-telegram-bot-setup.yml",
    "utf8"
  );
  assert.match(restoreWorkflow, /environment:\s*\n\s*name: novara-staging/);
  assert.match(restoreWorkflow, /NOVARA_STAGING_TELEGRAM_BOT_TOKEN:\s*\$\{\{\s*secrets\.NOVARA_STAGING_TELEGRAM_BOT_TOKEN\s*\}\}/);
  assert.match(restoreWorkflow, /getMe/);
  assert.match(restoreWorkflow, /wrangler@4\.170\.0 secret put TELEGRAM_BOT_TOKEN --name novara-telegram-mini-game --config wrangler\.jsonc/);
  assert.match(restoreWorkflow, /Production Worker Telegram bot token secret updated/);
  assert.doesNotMatch(restoreWorkflow, /NOVARA_PRODUCTION_TELEGRAM_BOT_TOKEN/);
});

test("Production Worker code deployment preserves the separately managed Telegram token secret", () => {
  const workflow = fs.readFileSync(
    ".github/workflows/novara-production-deploy.yml",
    "utf8"
  );
  assert.match(workflow, /PROD_TELEGRAM_BOT_TOKEN:\s*\$\{\{\s*secrets\.NOVARA_STAGING_TELEGRAM_BOT_TOKEN\s*\}\}/);
  assert.match(workflow, /environment:\s*\n\s*name: novara-staging/);
  assert.match(workflow, /TELEGRAM_BOT_TOKEN is managed by the guarded Telegram setup workflow/);
  assert.doesNotMatch(workflow, /NOVARA_PRODUCTION_TELEGRAM_BOT_TOKEN/);
});