import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("championship banner promotes the planned prize positively without promising a guaranteed payout", async () => {
  const app = await readFile(new URL("../apps/farming/src/App.tsx", import.meta.url), "utf8");
  const bannerStart = app.indexOf('id="level-100-championship"');
  assert.notEqual(bannerStart, -1, "Level 100 championship banner must exist");

  const banner = app.slice(bannerStart, bannerStart + 2200);
  assert.match(banner, /\$100,000<\/span> USD PRIZE POOL/i);
  assert.match(banner, /A \$100,000 USD championship prize pool is planned/i);
  assert.match(banner, /make NOVARA history/i);
  assert.match(banner, /rules, eligibility and award details will be announced before the event/i);
  assert.doesNotMatch(banner, /guaranteed|confirmed funding|funding is not yet confirmed/i);
});
