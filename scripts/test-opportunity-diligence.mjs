import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const html = await readFile("index.html", "utf8");
const config = JSON.parse(await readFile("config/nexus-opportunity-tracker.json", "utf8"));
const requiredIds = ["nxOppRewardType", "nxOppEligibility", "nxOppPayout", "nxOppVerifiedAt"];
for (const id of requiredIds) {
  assert.ok(html.includes('id="' + id + '"'), "Missing tracker control: " + id);
}
for (const field of ["rewardType", "eligibility", "payoutEvidence", "verifiedAt"]) {
  assert.ok(html.includes(field), "Missing persisted/exported field: " + field);
}
for (const field of ["reward_type", "eligibility_status", "payout_evidence_status", "last_verified_date"]) {
  assert.ok(config.tracking_fields.includes(field), "Config is missing " + field);
}
assert.ok(config.safety.manual_campaign_verification_required);
assert.ok(config.safety.human_review_before_submission);
assert.equal(config.safety.guaranteed_income_claims, false);
assert.ok(html.includes("safeHttps") && html.includes("csvCell"));
console.log("Opportunity diligence checks passed: controls, persisted/exported fields, HTTPS guard and manual-verification gates.");

assert.ok(html.includes('id="nxOppImportFile"'), "Missing CSV import control");
assert.ok(html.includes("parseCSV"), "Missing CSV parser");
assert.ok(html.includes("1024*1024"), "Missing CSV size limit");
assert.ok(html.includes("slice(0,500)"), "Missing CSV row limit");
