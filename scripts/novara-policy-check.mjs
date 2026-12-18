#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const required = [
  "README.md", "AGENTS.md", "index.html", "worker/index.js",
  "scripts/novara-miniapp.js", "config/novara-security-team.json",
  "docs/NOVARA_PRODUCT_SCOPE.md", "docs/NOVARA_SECURITY_ARCHITECTURE.md",
  "docs/NOVARA_UPSTREAM_REPOSITORIES.md", "docs/NOVARA_SETUP_AND_RELEASE.md", "docs/NOVARA_SECURITY_HARDENING.md",
  "supabase/changes/novara_core_schema_preview.sql", "supabase/changes/novara_telegram_audit_events.sql",
  "supabase/changes/novara_telegram_account_only.sql",
  "supabase/changes/20261212_novara_hourly_mining_referrals_supply.sql",
  "supabase/changes/20261212_novara_token_ledger_source_index.sql",
  "supabase/changes/20261212_novara_six_level_referrals.sql",
  "supabase/changes/20261212_novara_adult_profile_referral_join.sql",
  "supabase/changes/20261212_novara_referral_graph_serialization.sql",
  "docs/NOVARA_TOKENOMICS.md", "docs/NOVARA_ROADMAP.md", "docs/NOVARA_COMMUNITY_UPDATES.md",
  "config/novara-public-roadmap.json"
];
const failures = [];
for (const file of required) if (!fs.existsSync(path.join(root, file))) failures.push("Required file missing: " + file);
function read(file) { return fs.readFileSync(path.join(root, file), "utf8"); }

if (fs.existsSync(path.join(root, "index.html"))) {
  const html = read("index.html");
  for (const forbidden of [/Airdrop/i, /Trading/i, /Backtesting/i, /Web3 Games Center/i, /Game Research/i, /crypto market/i]) {
    if (forbidden.test(html)) failures.push("Unrelated feature is still present in the Mini App shell.");
  }
  if (!/NOVARA/i.test(html) || !/Telegram account/i.test(html)) failures.push("Mini App shell must identify NOVARA and Telegram account access.");
  if (!html.includes('id="retryChallengeButton"')) failures.push("Mini App must provide a retry control for failed Turnstile challenges.");
}
if (fs.existsSync(path.join(root, "scripts/novara-miniapp.js"))) {
  const app = read("scripts/novara-miniapp.js");
  for (const requiredText of ["tg.initData", '"/api/session"', '"/api/mine"', "?start="]) {
    if (!app.includes(requiredText)) failures.push("Mini App is missing a security invariant: " + requiredText);
  }
  if (/BiometricManager|biometricToken|fingerprint|initDataUnsafe|localStorage|sessionStorage/i.test(app)) failures.push("Mini App must not use biometrics, trust initDataUnsafe, or persist session tokens in browser storage.");
  if (!app.includes('retryChallengeButton.addEventListener("click"')) failures.push("Mini App must allow retrying a failed Turnstile challenge.");
}
if (fs.existsSync(path.join(root, "worker/index.js"))) {
  const worker = read("worker/index.js");
  for (const pattern of [/verifyTelegramInitData/, /auth_date/, /WebAppData/, /constantTimeEqual/, /NOVARA_SESSION_SECRET/, /SUPABASE_SERVICE_ROLE_KEY/, /Cross-origin requests are not allowed/, /SESSION_TTL_SECONDS/, /novara_bind_telegram_account/, /novara_claim_mining/, /startParam/, /p_referral_code/, /seenKeys/]) {
    if (!pattern.test(worker)) failures.push("Worker is missing a required security boundary: " + pattern);
  }
  for (const requiredText of ["Content-Type application/json is required.", "if (!audited)"]) {
    if (!worker.includes(requiredText)) failures.push("Worker is missing a required security boundary: " + requiredText);
  }
  if (/sb_secret_[A-Za-z0-9_-]{10,}|SUPABASE_(?:AUDIT_)?SERVICE_ROLE_KEY\s*[:=]\s*["'][^"']+/i.test(worker)) failures.push("Do not embed Supabase secrets in source.");
  if (/deviceHash|p_device_id_hash|p_biometric_token_hash|novara_bind_device|fingerprint|biometric/i.test(worker)) failures.push("Worker must use Telegram account identity only, with no biometric or device binding.");
}
if (fs.existsSync(path.join(root, "supabase/changes/20261212_novara_hourly_mining_referrals_supply.sql"))) {
  const miningSql = read("supabase/changes/20261212_novara_hourly_mining_referrals_supply.sql").toLowerCase();
  if (!/referral_payouts_enabled boolean not null default false/.test(miningSql)) failures.push("Referral payouts must be disabled by default.");
  if ((miningSql.match(/if v_referral_payouts_enabled then/g) || []).length < 2) failures.push("Referral commission calculation and ledger credits must both be gated by the payout flag.");
}
if (fs.existsSync(path.join(root, "index.html"))) {
  const html = read("index.html");
  if (!html.includes("NOVARA Project Roadmap") || !html.includes("NOVARA Cloud ecosystem") || !html.includes("Token and exchange objective")) failures.push("Mini App must show the full project roadmap, Cloud ecosystem and future token/exchange phase beneath the supply dashboard.");
  for (const item of ["3,000,000,000", "2,000,000,000", "1,500,000,000", "500,000,000", "NOVARA Cloud ecosystem", "exchange listing"]) if (!html.includes(item)) failures.push("Mini App must display the complete proposed allocation and future ecosystem plan: " + item);
  if (!html.includes("Commission payouts remain disabled pending Indian legal review")) failures.push("Mini App must clearly disclose that referral payouts are disabled pending legal review.");
}
if (fs.existsSync(path.join(root, "config/novara-security-team.json"))) {
  const config = JSON.parse(read("config/novara-security-team.json"));
  if (config.purpose !== "security_review_only" || config.execution_mode !== "read_only") failures.push("AI team must be security-only and read-only.");
  for (const [key, value] of Object.entries(config.permissions || {})) {
    if (/(production|ban_users|wallet|merge|deploy)/i.test(key) && value === true) failures.push("Forbidden AI permission enabled: " + key);
  }
}
if (fs.existsSync(path.join(root, "supabase/changes/novara_core_schema_preview.sql"))) {
  const sql = read("supabase/changes/novara_core_schema_preview.sql").toLowerCase();
  for (const pattern of [/enable row level security/, /revoke all on table/, /to service_role/, /security definer/, /set search_path = ''/, /novara_award_tap/, /idempotency_key/, /800 milliseconds/, /v_today >= 500/]) {
    if (!pattern.test(sql)) failures.push("Database preview is missing a guardrail: " + pattern);
  }
}
if (fs.existsSync(path.join(root, "supabase/changes/20261212_novara_token_ledger_source_index.sql"))) {
  const indexSql = read("supabase/changes/20261212_novara_token_ledger_source_index.sql").toLowerCase();
  if (!/create index if not exists novara_token_ledger_source_user_idx/.test(indexSql)) {
    failures.push("Token ledger source account foreign key must have its covering index.");
  }
}
if (fs.existsSync(path.join(root, "config/novara-public-roadmap.json"))) {
  const roadmap = JSON.parse(read("config/novara-public-roadmap.json"));
  const allowed = ["LIVE", "IN_DEVELOPMENT", "PROPOSED", "NOT_DECIDED"];
  for (const field of ["currentGame", "hourlyMining", "adultProfileGate", "sixLevelReferrals", "gameSupply", "blockchainToken"]) {
    if (!allowed.includes(roadmap[field]?.status) || typeof roadmap[field]?.details !== "string" || !roadmap[field].details.trim()) {
      failures.push("Public roadmap status is missing or invalid: " + field);
    }
  }
  if (!Array.isArray(roadmap.nextMilestones) || roadmap.nextMilestones.length > 8) {
    failures.push("Public roadmap must contain at most eight approved next milestones.");
  }
  const tokenAllocation = roadmap.tokenAllocation;
  const categories = tokenAllocation?.allocations;
  const amountTotal = Array.isArray(categories) ? categories.reduce((sum, item) => sum + Number(item?.amount || 0), 0) : -1;
  const percentTotal = Array.isArray(categories) ? categories.reduce((sum, item) => sum + Number(item?.percent || 0), 0) : -1;
  const gameBucket = Array.isArray(categories) ? categories.find(item => item?.name === "Game mining and game rewards") : null;
  if (tokenAllocation?.total !== 10000000000 || tokenAllocation?.status !== "PROPOSED" ||
      tokenAllocation?.onlyGameAllocationMineable !== true || tokenAllocation?.otherAllocationsNotMineable !== true ||
      !Array.isArray(categories) || categories.length !== 7 || amountTotal !== 10000000000 ||
      percentTotal !== 100 || gameBucket?.amount !== 3000000000 || gameBucket?.percent !== 30 ||
      categories.some(item => item?.status !== "PROPOSED")) {
    failures.push("Proposed NOVARA supply allocation must total 10B/100%, with exactly 3B/30% as the only mineable game allocation.");
  }
}
if (fs.existsSync(path.join(root, "scripts/novara-community-update.mjs"))) {
  const announcer = read("scripts/novara-community-update.mjs");
  for (const text of ["NOVARA_PUBLIC_STATS_URL", "NOVARA_COMMUNITY_CHAT_ID", "sendMessage", "off-chain game units"]) {
    if (!announcer.includes(text)) failures.push("Community update publisher is missing safe reporting behavior: " + text);
  }
  if (/SUPABASE_SERVICE_ROLE_KEY|telegram_user_id|referral_code/i.test(announcer)) {
    failures.push("Community report publisher must not expose service keys or individual player/referral identifiers.");
  }
}
if (fs.existsSync(path.join(root, ".github/workflows/novara-community-updates.yml"))) {
  const updateWorkflow = read(".github/workflows/novara-community-updates.yml");
  if (!updateWorkflow.includes('cron: "30 15 * * *"') ||
      !updateWorkflow.includes('cron: "30 12 * * 0"') ||
      !updateWorkflow.includes('cron: "30 15 1 * *"') ||
      !updateWorkflow.includes("NOVARA_COMMUNITY_CHAT_ID") ||
      !updateWorkflow.includes("contents: read")) {
    failures.push("Community update workflow must include daily/weekly/monthly IST schedules and minimal permissions.");
  }
}
if (fs.existsSync(path.join(root, "supabase/changes/20261212_novara_hourly_mining_referrals_supply.sql"))) {
  const sql = read("supabase/changes/20261212_novara_hourly_mining_referrals_supply.sql").toLowerCase();
  for (const pattern of [
    /enable row level security/, /revoke all on table/, /to service_role/,
    /security definer/, /set search_path = ''/, /novara_claim_mining/,
    /interval '1 hour'/, /v_today_count >= 12/, /interval '24 hours'/,
    /10000000000/, /3000000000/, /0\.03/, /0\.02/, /0\.01/,
    /0\.005/, /0\.0025/, /0\.00125/,
    /referral_level is not null/, /on conflict \(referred_user_id\) do nothing/
  ]) {
    if (!pattern.test(sql)) failures.push("Mining/referral migration is missing a requirement: " + pattern);
  }
  if (/device_hash|biometric|fingerprint/i.test(sql)) failures.push("New mining/referral migration must not introduce device fingerprinting or biometrics.");
if (fs.existsSync(path.join(root, "supabase/changes/20261212_novara_six_level_referrals.sql"))) {
  const six = read("supabase/changes/20261212_novara_six_level_referrals.sql").toLowerCase();
  for (const pattern of [/referral_level between 1 and 6/, /n\.level < 6/, /a\.level < 6/, /referralnetworkbylevel/, /0\.00125/]) {
    if (!pattern.test(six)) failures.push("Six-level referral migration is missing a requirement: " + pattern);
  }
  if (/level', 7|level < 7|between 1 and 7/.test(six) || six.includes("0.000625")) failures.push("Six-level referral migration must not keep a seventh referral level.");
}
}

if (fs.existsSync(path.join(root, "supabase/changes/20261212_novara_adult_profile_referral_join.sql"))) {
  const adult = read("supabase/changes/20261212_novara_adult_profile_referral_join.sql").toLowerCase();
  for (const pattern of [
    /declared_age_years between 18 and 120/,
    /p_adult_attested is distinct from true/,
    /novara_save_player_profile/,
    /novara_apply_referral_code/,
    /referral_depth_exceeded/,
    /referral_cycle_rejected/,
    /age_attested_at is not null/,
    /profile_required/
  ]) {
    if (!pattern.test(adult)) failures.push("Adult profile / late referral migration is missing a guardrail: " + pattern);
  }
  if (/birth_date|date_of_birth|fingerprint|biometric|device_hash/i.test(adult)) {
    failures.push("Adult profile migration must not collect DOB or reintroduce device fingerprinting.");
  }
  if (!adult.includes("grant execute on function public.novara_save_player_profile") ||
      !adult.includes("grant execute on function public.novara_apply_referral_code") ||
      !adult.includes("from public, anon, authenticated")) {
    failures.push("Profile/referral RPCs must be service-role only.");
  }
}


if (fs.existsSync(path.join(root, "supabase/changes/20261212_novara_referral_graph_serialization.sql"))) {
  const graph = read("supabase/changes/20261212_novara_referral_graph_serialization.sql").toLowerCase();
  if ((graph.match(/pg_advisory_xact_lock\(734192821, 1\)/g) || []).length < 2 ||
      !graph.includes("v_ancestor_depth >= 6") ||
      !graph.includes("referral_depth_exceeded")) {
    failures.push("Referral graph writes must share the global lock and enforce the six-level cap on initial and late links.");
  }
  if (/referral_payouts_enabled\s*=\s*true/i.test(graph)) {
    failures.push("Referral graph serialization migration must not enable commission payouts.");
  }
}

if (fs.existsSync(path.join(root, ".github/workflows/novara-preview-e2e.yml"))) {
  const previewWorkflow = read(".github/workflows/novara-preview-e2e.yml");
  if ((previewWorkflow.match(/for attempt in 1 2 3 4 5/g) || []).length < 2) {
    failures.push("Isolated Preview unit and API security checks must each run five times.");
  }
  if (previewWorkflow.includes("p_device_id_hash") || previewWorkflow.includes("p_biometric_token_hash")) {
    failures.push("Preview API smoke test must call the Telegram-account-only RPC signature.");
  }
}
if (fs.existsSync(path.join(root, "supabase/changes/novara_telegram_audit_events.sql"))) {
  const auditSql = read("supabase/changes/novara_telegram_audit_events.sql").toLowerCase();
  for (const eventCode of ["daily_limit_reached", "turnstile_verification_rejected", "telegram_account_bound", "telegram_account_binding_rejected"]) {
    if (!auditSql.includes(eventCode)) failures.push("Audit schema does not permit event code: " + eventCode);
  }
  if (/device_bound|biometric_type_rejected|device_binding_rejected|fingerprint|biometric/i.test(auditSql)) {
    failures.push("NOVARA audit schema must not retain fingerprint or biometric event codes.");
  }
}
const productionWorkflowPath = path.join(root, ".github/workflows/novara-production-deploy.yml");
if (!fs.existsSync(productionWorkflowPath)) {
  failures.push("The single approved NOVARA Production deployment workflow is missing.");
} else {
  const productionWorkflow = read(".github/workflows/novara-production-deploy.yml");
  if (!productionWorkflow.includes("if [[ \"$EVENT_NAME\" != 'workflow_dispatch' ]]")) {
    failures.push("Production must never deploy automatically on push; manual workflow dispatch is required.");
  }
  const manualApprovalIsSafeChoice =
    productionWorkflow.includes("type: choice") &&
    productionWorkflow.includes("options:\n          - 'NO'\n          - 'YES'") &&
    productionWorkflow.includes("default: 'NO'") &&
    productionWorkflow.includes('if [[ "$CONFIRM_DEPLOY" != \'YES\' ]]');
  if (!manualApprovalIsSafeChoice) {
    failures.push("Production deployment must require an explicit manual NO/YES approval, defaulting to NO and deploying only when YES is selected.");
  }
  if (!productionWorkflow.includes("NOVARA_PRODUCTION_READY") ||
      !productionWorkflow.includes("if [[ \"$NOVARA_PRODUCTION_READY\" != 'true' ]]")) {
    failures.push("Production deployment must require the explicit Production readiness flag.");
  }
  if (!productionWorkflow.includes("NOVARA Staging Worker E2E") ||
      !productionWorkflow.includes("NOVARA Security CI") ||
      !productionWorkflow.includes("NOVARA CodeQL Security Analysis") ||
      !productionWorkflow.includes("NOVARA GitHub Actions Supply-Chain Security") ||
      !productionWorkflow.includes("NOVARA Full Git History Secret Scan")) {
    failures.push("Production must require every same-commit security and Staging workflow.");
  }
  if (!productionWorkflow.includes("Verify previous Worker version is healthy after rollback")) {
    failures.push("Production rollback must be followed by a health verification.");
  }
}
if (fs.existsSync(path.join(root, ".github/workflows/deploy-cloudflare-workers.yml"))) {
  failures.push("Legacy duplicate Cloudflare deployment workflow must be removed; use NOVARA Production Deployment only.");
}
if (fs.existsSync(path.join(root, "supabase/migrations"))) {
  const migrations = fs.readdirSync(path.join(root, "supabase/migrations"));
  if (!migrations.some((name) => name.endsWith(".sql"))) failures.push("Historical migration files must be retained.");
}
if (failures.length) {
  failures.forEach((failure) => console.error("FAIL: " + failure));
  process.exit(1);
}
console.log("NOVARA scope and security policy checks passed.");
