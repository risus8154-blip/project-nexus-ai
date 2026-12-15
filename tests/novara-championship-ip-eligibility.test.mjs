import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const worker = readFileSync(new URL("../worker/index.js", import.meta.url), "utf8");
const migration = readFileSync(new URL("../supabase/changes/20261214_novara_championship_ip_eligibility.sql", import.meta.url), "utf8");
const policy = readFileSync(new URL("../apps/farming/CHAMPIONSHIP_IP_ELIGIBILITY.md", import.meta.url), "utf8");

test("championship IP eligibility is derived from the Cloudflare edge header, never client JSON", () => {
  assert.match(worker, /request\.headers\.get\("cf-connecting-ip"\)/);
  assert.match(worker, /NOVARA_CHAMPIONSHIP_IP_SECRET/);
  assert.match(worker, /novara_championship_claim_ip/);
  assert.doesNotMatch(worker, /body\.ipAddress|body\.ip_address|body\.clientIp/);
});

test("only one Telegram account can claim a public-IP digest", () => {
  assert.match(migration, /telegram_user_id bigint primary key/i);
  assert.match(migration, /ip_digest text not null unique/i);
  assert.match(migration, /on conflict do nothing/i);
  assert.match(migration, /ip_already_claimed/i);
  assert.match(migration, /grant execute on function public\.novara_championship_claim_ip\(bigint,text\) to service_role/i);
});

test("raw IP addresses are not stored and missing verification fails championship eligibility closed", () => {
  assert.match(migration, /ip_digest text not null/i);
  assert.match(policy, /Raw IP addresses are never stored/i);
  assert.match(worker, /championshipEligible = false/);
  assert.match(worker, /ordinary NOVARA login remains available/i);
});

test("eligible players can refresh championship status after completing their profile", () => {
  const app = readFileSync(new URL("../apps/farming/src/App.tsx", import.meta.url), "utf8");
  const auth = readFileSync(new URL("../apps/farming/src/game/auth.ts", import.meta.url), "utf8");
  assert.match(worker, /handleChampionshipEligibility/);
  assert.match(worker, /\/api\/championship\/eligibility/);
  assert.match(auth, /getChampionshipEligibility/);
  assert.match(app, /refreshChampionshipEligibility\(sessionToken\)/);
  assert.match(app, /\$100,000/);
  assert.match(app, /PLANNED CHAMPIONSHIP PRIZE POOL/);
  assert.match(app, /Funding is not yet confirmed/);
  assert.match(app, /One public IP can qualify one player/);
});

test("the restriction is championship-only and preserves normal play for shared-IP users", () => {
  assert.match(policy, /Other legitimate accounts sharing that IP may still log in and play the normal game/i);
  assert.match(policy, /not eligible for this championship/i);
  assert.match(policy, /No browser\/device fingerprinting is used/i);
});
