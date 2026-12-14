import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/changes/20261214_novara_championship_zz_late_eligibility_completion.sql", import.meta.url), "utf8");

test("a player who reaches Level 100 before IP claim is recorded when eligibility is later claimed", () => {
  assert.match(migration, /select f\.xp into v_xp[\s\S]*?where f\.telegram_user_id=p_telegram_user_id/i);
  assert.match(migration, /novara_championship_record_eligible_completion\(p_telegram_user_id,v_xp\)/i);
  assert.match(migration, /public\.novara_farm_level_from_xp\(p_xp\) < 100/i);
});

test("XP updates and late eligibility claims share one idempotent completion recorder", () => {
  assert.match(migration, /perform public\.novara_championship_record_eligible_completion\(new\.telegram_user_id, new\.xp\)/i);
  assert.match(migration, /on conflict \(telegram_user_id\) do nothing/i);
  assert.match(migration, /pg_advisory_xact_lock\(7429011001\)/i);
});

test("late eligibility completion preserves active adult and bound-account checks", () => {
  assert.match(migration, /p\.status = 'active'/i);
  assert.match(migration, /p\.declared_age_years between 18 and 120/i);
  assert.match(migration, /p\.age_attested_at is not null/i);
  assert.match(migration, /b\.revoked_at is null/i);
});

test("IP claims remain digest-only and service-role-only", () => {
  assert.match(migration, /ip_digest text not null/i);
  assert.match(migration, /grant execute on function public\.novara_championship_claim_ip\(bigint,text\) to service_role/i);
  assert.doesNotMatch(migration, /raw_ip|client_ip|inet\s*;/i);
});
