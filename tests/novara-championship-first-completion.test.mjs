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

test("eligible Level 100 completions are serialized into an auditable order", () => {
  assert.match(migration, /completion_order bigint generated always as identity primary key/i);
  assert.match(migration, /pg_advisory_xact_lock\(7429011001\)/i);
  assert.match(migration, /verification_status text not null default 'pending_manual_review'/i);
  assert.match(migration, /order by c\.completion_order asc/i);
  assert.match(migration, /grant execute on function public\.novara_championship_get_first_verified_completion\(\) to service_role/i);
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
  assert.match(migration, /revoke all on public\.novara_championship_completions from public, anon, authenticated/i);
  assert.doesNotMatch(migration, /insert into public\.novara_token_ledger|update public\.novara_token_ledger|payout/i);
});
