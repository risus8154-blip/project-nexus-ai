import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const workflows = [
  ".github/workflows/novara-preview-e2e.yml",
  ".github/workflows/novara-staging-telegram-bot-setup.yml"
];

test("Staging Telegram bootstrap secret cleanup uses supported Wrangler CLI syntax", () => {
  for (const path of workflows) {
    const source = readFileSync(new URL("../" + path, import.meta.url), "utf8");
    const commands = source.split("\n").filter((line) =>
      /wrangler@4\\.170\\.0 secret delete NOVARA_WEBHOOK_SETUP_SECRET/.test(line)
    );

    assert.equal(commands.length, 1, path + " must contain exactly one cleanup command");
    assert.match(
      commands[0],
      /secret delete NOVARA_WEBHOOK_SETUP_SECRET --name novara-staging-mini-game --config wrangler\\.staging\\.jsonc$/,
      path + " must target only the dedicated Staging Worker"
    );
    assert.doesNotMatch(commands[0], /--force|--skip-confirmation/,
      path + " must not pass unsupported confirmation flags to wrangler secret delete");
  }
});
