import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("championship banner clearly labels the prize pool as planned and unfunded", async () => {
  const app = await readFile(new URL("../apps/farming/src/App.tsx", import.meta.url), "utf8");
  const bannerStart = app.indexOf('id="level-100-championship"');
  assert.notEqual(bannerStart, -1, "Level 100 championship banner must exist");

  const banner = app.slice(bannerStart, bannerStart + 2200);
  assert.match(banner, /PLANNED CHAMPIONSHIP PRIZE POOL/i);
  assert.match(banner, /Funding is not yet confirmed/i);
  assert.match(banner, /Final award, eligibility and payment terms will be reviewed/i);
});
