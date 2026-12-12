import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("AI security team has no production or user-punishment permissions", () => {
  const config = JSON.parse(fs.readFileSync("config/novara-security-team.json", "utf8"));
  assert.equal(config.purpose, "security_review_only");
  assert.equal(config.execution_mode, "read_only");
  assert.equal(config.permissions.modify_production_database, false);
  assert.equal(config.permissions.ban_users, false);
  assert.equal(config.permissions.merge_pull_requests, false);
  assert.equal(config.permissions.deploy_production, false);
});

test("frontend uses Telegram initData and has no biometric gate", () => {
  const js = fs.readFileSync("scripts/novara-miniapp.js", "utf8");
  const html = fs.readFileSync("index.html", "utf8");
  assert.match(js, /tg\.initData/);
  assert.match(js, /startSession/);
  assert.doesNotMatch(js, /BiometricManager|biometricToken|fingerprint|initDataUnsafe|localStorage|sessionStorage/i);
  assert.doesNotMatch(html, /fingerprint|biometric/i);
});

test("database preview contains server-only points and human challenge invariants", () => {
  const sql = fs.readFileSync("supabase/changes/novara_core_schema_preview.sql", "utf8").toLowerCase();
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on table/);
  assert.match(sql, /grant execute on function public\.novara_award_tap/);
  assert.match(sql, /idempotency_key/);
  assert.match(sql, /800 milliseconds/);
  assert.match(sql, /v_today >= 500/);
  assert.match(sql, /mod\(v_today, 20\) = 0/);
  assert.match(sql, /90 seconds/);
  assert.match(sql, /p_choice is distinct from 'turnstile_verified'/);
  assert.doesNotMatch(sql, /'target',\s*v_target/);
  assert.doesNotMatch(sql, /'target',\s*v_pending\.target_choice/);
  assert.match(sql, /novara_challenges_player_time_idx/);
  assert.match(sql, /novara_telegram_account_bindings/);
  assert.doesNotMatch(sql, /novara_device_bindings|biometric_token_hash|device_id_hash/);
  const accountOnly = fs.readFileSync("supabase/changes/novara_telegram_account_only.sql", "utf8").toLowerCase();
  assert.match(accountOnly, /create table if not exists public\.novara_telegram_account_bindings/);
  assert.match(accountOnly, /drop table if exists public\.novara_device_bindings/);
  assert.match(accountOnly, /drop column if exists device_id_hash/);
  const previewWorkflow = fs.readFileSync(".github/workflows/novara-preview-e2e.yml", "utf8");
  assert.doesNotMatch(previewWorkflow, /p_device_id_hash|p_biometric_token_hash/);
  assert.match(accountOnly, /novara_bind_telegram_account/);
  assert.match(accountOnly, /revoked_at/);
  assert.doesNotMatch(accountOnly, /where revoked_at is null/);
  assert.doesNotMatch(accountOnly, /biometric_token_hash|fingerprint token/);
  const awardFunction = sql.split("create or replace function public.novara_award_tap")[1]
    .split("create or replace function public.novara_solve_challenge")[0];
  assert.match(awardFunction, /elsif found and v_pending\.status = 'expired' then\s+v_force_challenge := true;/);
  assert.ok(awardFunction.indexOf("if v_force_challenge then") < awardFunction.indexOf("insert into public.novara_points_ledger"));
});


test("audit schema accepts the Telegram-only authentication security events", () => {
  const sql = fs.readFileSync("supabase/changes/novara_telegram_audit_events.sql", "utf8").toLowerCase();
  assert.match(sql, /telegram_account_bound/);
  assert.match(sql, /telegram_account_binding_rejected/);
  assert.match(sql, /drop constraint if exists novara_security_events_event_code_check/);
  assert.match(sql, /add constraint novara_security_events_event_code_check/);
});


test("referral network is limited to six levels and deep links are handled by the bot webhook", () => {
  const worker = fs.readFileSync("worker/index.js", "utf8");
  const mini = fs.readFileSync("scripts/novara-miniapp.js", "utf8");
  const html = fs.readFileSync("index.html", "utf8");
  const migration = fs.readFileSync("supabase/changes/20261212_novara_six_level_referrals.sql", "utf8").toLowerCase();
  assert.match(worker, /novara_bind_telegram_account/);
  assert.match(worker, /startPayload/);
  assert.match(worker, /ref_\[a-f0-9\]\{16\}/);
  assert.match(mini, /\?start=/);
  assert.doesNotMatch(mini, /\?startapp=/);
  assert.match(html, /6 levels/);
  assert.match(migration, /referral_level between 1 and 6/);
  assert.match(migration, /n\.level < 6/);
  assert.match(migration, /a\.level < 6/);
  assert.doesNotMatch(migration, /level', 7|level < 7|between 1 and 7/);
  assert.equal(migration.includes("referral_payouts_enabled = true"), false);
});


test("every player must complete a server-enforced 18+ profile before mining", () => {
  const html = fs.readFileSync("index.html", "utf8");
  const mini = fs.readFileSync("scripts/novara-miniapp.js", "utf8");
  const worker = fs.readFileSync("worker/index.js", "utf8");
  const migration = fs.readFileSync("supabase/changes/20261212_novara_adult_profile_referral_join.sql", "utf8").toLowerCase();
  assert.match(html, /profileGate/);
  assert.match(html, /playerAge/);
  assert.match(html, /adultAttestation/);
  assert.match(mini, /\/api\/profile/);
  assert.match(worker, /novara_save_player_profile/);
  assert.match(migration, /declared_age_years between 18 and 120/);
  assert.match(migration, /p_adult_attested is distinct from true/);
  assert.match(migration, /profile_required/);
  assert.doesNotMatch(migration, /birth_date|date_of_birth|fingerprint|biometric/i);
});

test("existing players without an inviter can add exactly one referral code from the Referral page", () => {
  const html = fs.readFileSync("index.html", "utf8");
  const mini = fs.readFileSync("scripts/novara-miniapp.js", "utf8");
  const worker = fs.readFileSync("worker/index.js", "utf8");
  const migration = fs.readFileSync("supabase/changes/20261212_novara_adult_profile_referral_join.sql", "utf8").toLowerCase();
  assert.match(html, /manualReferralCode/);
  assert.match(html, /referralLockedNotice/);
  assert.match(mini, /\/api\/referral\/apply/);
  assert.match(worker, /novara_apply_referral_code/);
  assert.match(migration, /on conflict \(referred_user_id\) do nothing/);
  assert.match(migration, /referral_cycle_rejected/);
  assert.match(migration, /referral_depth_exceeded/);
  assert.match(migration, /v_existing_inviter/);
});


test("first-time and late referral graph writes share a lock and never exceed six levels", () => {
  const graph = fs.readFileSync("supabase/changes/20261212_novara_referral_graph_serialization.sql", "utf8").toLowerCase();
  assert.ok((graph.match(/pg_advisory_xact_lock\(734192821, 1\)/g) || []).length >= 2);
  assert.match(graph, /v_ancestor_depth >= 6/);
  assert.match(graph, /referral_depth_exceeded/);
});


test("public roadmap declares the mandatory 18+ adult profile phase", () => {
  const roadmap = JSON.parse(fs.readFileSync("config/novara-public-roadmap.json", "utf8"));
  assert.ok(["LIVE", "IN_DEVELOPMENT"].includes(roadmap.adultProfileGate?.status));
  assert.match(roadmap.adultProfileGate?.details || "", /18 or older/i);
  assert.match(roadmap.adultProfileGate?.details || "", /does not independently verify/i);
});

test("Monetag interstitials are automatic, disclosed, production-host-only and never reward players", () => {
  const html = fs.readFileSync("index.html", "utf8");
  const mini = fs.readFileSync("scripts/novara-miniapp.js", "utf8");
  const worker = fs.readFileSync("worker/index.js", "utf8");
  const roadmap = JSON.parse(fs.readFileSync("config/novara-public-roadmap.json", "utf8"));

  assert.doesNotMatch(html, /adConsentGate|Continue with ads|Continue without ads/);
  assert.match(html, /automatic, non-rewarded ads from Monetag/i);
  assert.match(html, /https:\/\/monetag\.com\/privacy\//);
  assert.doesNotMatch(mini, /showAdConsent|continueWithoutAds|enableAdsButton|continueWithoutAdsButton|continueWithAds/i);
  assert.match(mini, /function showGame\(\)\s*\{[\s\S]*?startMonetagInAppInterstitial\(\)/);
  assert.match(mini, /MONETAG_ZONE_ID = "12478231"/);
  assert.match(mini, /window\.location\.hostname !== MONETAG_PRODUCTION_HOST/);
  assert.match(mini, /type: "inApp"/);
  assert.match(mini, /frequency: 2/);
  assert.match(mini, /capping: 1/);
  assert.match(mini, /interval: 1800/);
  assert.match(mini, /timeout: 60/);
  assert.match(mini, /everyPage: false/);
  assert.match(mini, /https:\/\/libtl\.com\/sdk\.js/);
  assert.doesNotMatch(mini, /reward_event_type|giveReward|awardReward/i);

  const csp = worker.match(/content-security-policy", "([^"]+)"/)?.[1] || "";
  assert.match(csp, /script-src[^;]*https:\/\/libtl\.com/);
  assert.match(csp, /connect-src[^;]*https:\/\/libtl\.com/);
  assert.match(csp, /frame-src[^;]*https:\/\/libtl\.com/);
  assert.doesNotMatch(csp, /script-src[^;]*https:\s*(?:;|$)/);
  assert.equal(roadmap.phases.find((phase) => phase.name === "Game improvements and advertising")?.status, "IN_DEVELOPMENT");
});


test("1v1 Ludo uses server dice, validated moves, fixed point entries and the 10% game-pool return", () => {
  const html = fs.readFileSync("index.html", "utf8");
  const mini = fs.readFileSync("scripts/novara-miniapp.js", "utf8");
  const worker = fs.readFileSync("worker/index.js", "utf8");
  const migration = fs.readFileSync("supabase/changes/20261212_novara_ludo_1v1.sql", "utf8").toLowerCase();
  const guards = fs.readFileSync("supabase/changes/20261212_novara_ludo_queue_guards.sql", "utf8").toLowerCase();
  const expiry = fs.readFileSync("supabase/changes/20261212_novara_ludo_active_expiry.sql", "utf8").toLowerCase();
  const timeout = fs.readFileSync("supabase/changes/20261212_novara_ludo_turn_timeout.sql", "utf8").toLowerCase();
  const fkIndexes = fs.readFileSync("supabase/changes/20261212_novara_ludo_fk_indexes.sql", "utf8").toLowerCase();
  const eligibility = fs.readFileSync("supabase/changes/20261212_novara_ludo_player_eligibility.sql", "utf8").toLowerCase();

  assert.match(html, /data-tab="ludo"/);
  assert.match(html, /data-ludo-stake="1"/);
  assert.match(html, /data-ludo-stake="3"/);
  assert.match(html, /data-ludo-stake="5"/);
  assert.match(html, /ludoMatchArea/);
  assert.match(html, /ludoBoardGrid/);
  assert.match(mini, /function renderLudoBoard\(/);
  const trackSource = mini.match(/const LUDO_TRACK = \[([\s\S]*?)\];/)?.[1] || "";
  const trackCoordinates = [...trackSource.matchAll(/\[(\d+),(\d+)\]/g)]
    .map((match) => match[1] + "," + match[2]);
  assert.equal(trackCoordinates.length, 52);
  assert.equal(new Set(trackCoordinates).size, 52);
  assert.match(mini, /\/api\/ludo\/queue/);
  assert.match(mini, /\/api\/ludo\/state/);
  assert.match(mini, /\/api\/ludo\/roll/);
  assert.match(mini, /\/api\/ludo\/move/);
  assert.match(mini, /\/api\/ludo\/cancel/);

  assert.match(worker, /function secureDieRoll\(\)/);
  assert.match(worker, /crypto\.getRandomValues\(buffer\)/);
  assert.match(worker, /p_roll: secureDieRoll\(\)/);
  assert.doesNotMatch(worker, /p_roll:\s*body\.(?:roll|dice)/i);

  assert.match(migration, /stake_amount in \(1, 3, 5\)/);
  assert.match(migration, /'entry_fee'/);
  assert.match(migration, /'winner_prize'/);
  assert.match(migration, /p_token_index = any\(v_legal\)/);
  assert.match(migration, /round\(v_match\.stake_amount \* 2 \* 0\.90, 8\)/);
  assert.match(migration, /round\(v_match\.stake_amount \* 2 \* 0\.10, 8\)/);
  assert.match(migration, /pool_used = pool_used - v_cut/);
  assert.match(migration, /enable row level security/);
  assert.match(migration, /revoke all on function public\.novara_ludo_queue/);
  assert.match(guards, /p_stake is null or p_stake not in/);
  assert.match(guards, /v_age is null or v_age not between/);
  assert.match(expiry, /alter column expires_at drop not null/);
  assert.match(timeout, /turn_timeout_forfeit/);
  assert.match(timeout, /p_stake is null or p_stake not in/);
  assert.match(timeout, /v_age is null or v_age not between/);
  assert.match(timeout, /expires_at = now\(\) \+ interval '5 minutes'/);
  assert.match(timeout, /public\.novara_ludo_get_state\(p_telegram_user_id, p_match_id\)/);
  assert.match(fkIndexes, /novara_ludo_player_two_idx/);
  assert.match(fkIndexes, /novara_ludo_current_turn_idx/);
  assert.match(fkIndexes, /novara_ludo_winner_idx/);
  assert.match(eligibility, /age_attested_at is not null/);
  assert.match(eligibility, /player_not_eligible/);
  assert.match(eligibility, /p_roll is null or p_roll not between/);
  assert.match(eligibility, /p_token_index is null or p_token_index not between/);
});
