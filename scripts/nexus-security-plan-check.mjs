import fs from "node:fs";

const file = "docs/SECURITY_REMEDIATION_AND_SCHEMA_BASELINE.md";
const text = fs.readFileSync(file, "utf8");
const required = [
  "## Executive summary",
  "## 1. SECURITY DEFINER functions exposed to API roles",
  "## 2. RLS-enabled tables with no policies",
  "## 3. RLS performance",
  "## 4. Views",
  "## 5. Auth leaked-password protection",
  "## 6. Worker scheduling and model discovery",
  "## 7. Migration baseline and Supabase CLI v3",
  "## 8. Verification matrix before any production change",
  "Candidate SQL (NOT EXECUTED):",
];
const missing = required.filter(section => !text.includes(section));
if (missing.length) {
  console.error("Missing required audit sections:", missing.join(", "));
  process.exit(1);
}
if (!text.toLowerCase().includes("no production database changes were made")) {
  console.error("Audit must explicitly state that no production database changes were made.");
  process.exit(1);
}
if (!text.includes("REVOKE EXECUTE ON FUNCTION public.handle_new_user()") ||
    !text.includes("REVOKE EXECUTE ON FUNCTION public.rls_auto_enable()")) {
  console.error("Expected function-specific candidate revokes are missing.");
  process.exit(1);
}
console.log("PASS: security audit report has all required sections and explicitly unexecuted remediation SQL.");
