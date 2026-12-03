import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const path = ".github/workflows/supabase-schema-only-backup.yml";
const source = readFileSync(path, "utf8");

assert.match(source, /^on:\n  workflow_dispatch:/m, "backup must be manual-only");
assert.doesNotMatch(source, /^  (push|pull_request|schedule):/m, "backup must not run on push, PR, or schedule");
assert.match(source, /SUPABASE_DB_URL:\s*\$\{\{ secrets\.SUPABASE_DB_URL \}\}/, "database URL must come from Actions secret");
assert.match(source, /supabase db dump --remote="\$\{SUPABASE_DB_URL\}" --schema public --file supabase-schema\.sql/, "must dump the explicit remote URL and public schema only");
assert.match(source, /--schema public\b/, "schema selection must be explicit");
assert.doesNotMatch(source, /--data-only|--role-only/, "must not export rows or cluster roles");
assert.match(source, /actions\/upload-artifact@v4/, "backup must be uploaded as a workflow artifact");
assert.match(source, /retention-days:\s*3\b/, "artifact retention must stay short");
assert.doesNotMatch(source, /echo[^\\n]*\\$\\{SUPABASE_DB_URL\\}|printenv|set -x/, "must not print secret values");

console.log("Supabase schema-only backup workflow safety checks passed.");
