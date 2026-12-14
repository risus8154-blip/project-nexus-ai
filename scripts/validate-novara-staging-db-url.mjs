const raw = process.env.STAGING_DB_URL;

if (!raw) {
  console.error("NOVARA_STAGING_DB_URL is missing.");
  process.exit(1);
}

let url;
try {
  url = new URL(raw);
} catch {
  console.error("NOVARA_STAGING_DB_URL is not a valid PostgreSQL URL.");
  process.exit(1);
}

// GitHub-hosted Actions runners use IPv4. Supabase's shared session pooler
// is IPv4-compatible on every plan; direct endpoints are IPv6-only unless
// the project has the paid IPv4 add-on.
const checks = {
  protocol: ["postgres:", "postgresql:"].includes(url.protocol),
  staging_session_pooler_host: /^aws-\d+-ap-southeast-1\.pooler\.supabase\.com$/.test(url.hostname),
  staging_pooler_username: url.username === "postgres.hzritlnejleigokmrimy",
  password_present: Boolean(url.password),
  session_mode_port: url.port === "5432",
  database: url.pathname === "/postgres",
  no_fragment: !url.hash,
  sslmode: ["require", "verify-ca", "verify-full"].includes(url.searchParams.get("sslmode")),
};

const failedChecks = Object.entries(checks)
  .filter(([, passed]) => !passed)
  .map(([name]) => name);

if (failedChecks.length > 0) {
  console.error("NOVARA Staging IPv4 session-pooler URL rejected. Failed checks: " + failedChecks.join(", "));
  process.exit(1);
}

console.log("NOVARA Staging IPv4 session-pooler target validated.");
