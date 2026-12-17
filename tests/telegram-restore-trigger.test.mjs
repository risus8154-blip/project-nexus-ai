import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("Production Telegram restore trigger remains explicit and readiness-gated", () => {
  const workflow = readFileSync(
    new URL("../.github/workflows/novara-telegram-bot-setup.yml", import.meta.url),
    "utf8"
  );
  assert.ok(workflow.includes(".github/workflows/novara-telegram-restore.trigger"));
  assert.ok(workflow.includes("[NOVARA-PRODUCTION-TELEGRAM-RESTORE-APPROVED]"));
  assert.ok(workflow.includes("NOVARA_PRODUCTION_READY"));
  assert.ok(workflow.includes("NOVARA_STAGING_TELEGRAM_BOT_TOKEN"));
  assert.ok(workflow.includes("secret put TELEGRAM_BOT_TOKEN"));
  assert.ok(workflow.includes("https://novara-telegram-mini-game.risus8154.workers.dev/api/health"));
  assert.ok(workflow.includes("https://novara-telegram-mini-game.risus8154.workers.dev/api/telegram-webhook"));
  assert.ok(workflow.includes("https://novara-telegram-mini-game.risus8154.workers.dev"));
  assert.ok(workflow.includes("github.event_name == 'workflow_dispatch'"));
  assert.ok(workflow.includes("github.event_name == 'push'"));
});
