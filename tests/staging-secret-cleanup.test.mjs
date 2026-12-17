import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const workflows = [
  ".github/workflows/novara-preview-e2e.yml",
  ".github/workflows/novara-staging-telegram-bot-setup.yml"
];

test("Staging Telegram bootstrap cleanup uses non-interactive Wrangler secret bulk deletion", () => {
  for (const path of workflows) {
    const source = readFileSync(new URL("../" + path, import.meta.url), "utf8");
    const commands = source.split("\n").filter((line) =>
      line.includes("wrangler@4.170.0 secret bulk")
    );

    assert.equal(commands.length, 1, path + " must contain exactly one non-interactive cleanup command");
    assert.ok(
      commands[0].includes("secret bulk \"$cleanup_file\" --name novara-staging-mini-game --config wrangler.staging.jsonc"),
      path + " must target only the dedicated Staging Worker"
    );
    assert.ok(
      source.includes('{"NOVARA_WEBHOOK_SETUP_SECRET":null}'),
      path + " must delete only the temporary setup secret using JSON null"
    );
    assert.ok(
      !source.includes("wrangler@4.170.0 secret delete NOVARA_WEBHOOK_SETUP_SECRET"),
      path + " must not use the interactive secret delete command in CI"
    );
    assert.ok(
      source.includes("secret-names-after-cleanup.json"),
      path + " must verify that the temporary secret is absent after cleanup"
    );
  }
});
