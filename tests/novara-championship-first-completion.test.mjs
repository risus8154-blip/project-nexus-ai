import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/changes/20261214_novara_championship_z_first_completion.sql", import.meta.url), "utf8");
const ipMigration = readFileSync(new URL("../supabase/changes/20261214_novara_championship_ip_eligibility.sql", import.meta.url), "utf8");

test("first Level 100 completion is recorded from server XP updates, not client requests", () => {
  assert.match(migration, /after update of xp on public\.novara_farms/i);
  assert.match(migration, /public\.novara_farm_level_from_xp\(new\.xp\) < 100/i);
  assert.match(migration, /execute function public\.novara_championship_record_first_completion\(\)/i);
  assert.doesNotMatch(migration, /p_completed_at|body\.completedAt|client_timestamp/i);
});

test("only one eligible first-place winner can be recorded under concurrent completion", () => {
  assert.match(migration, /winner_slot smallint primary key default 1 check \(winner_slot = 1\)/i);
  assert.match(migration, /on conflict \(winner_slot\) do nothing/i);
  assert.match(migration, /verification_status text not null default 'pending_manual_review'/i);
});

test("winner record requires active 18+ player, Telegram binding and prior IP eligibility", () => {
  assert.match(migration, /join public\.novara_championship_ip_claims/i);
  assert.match(migration, /p\.status = 'active'/i);
  assert.match(migration, /p\.declared_age_years between 18 and 120/i);
  assert.match(migration, /p\.age_attested_at is not null/i);
  assert.match(migration, /b\.revoked_at is null/i);
  assert.match(ipMigration, /ip_digest text not null unique/i);
});

test("winner storage is private and does not automatically pay or mint the planned prize", () => {
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /revoke all on public\.novara_championship_first_completion from public, anon, authenticated/i);
  assert.doesNotMatch(migration, /insert into public\.novara_token_ledger|update public\.novara_token_ledger|transfer|payout/i);
});
