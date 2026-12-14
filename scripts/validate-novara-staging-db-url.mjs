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

const checks = {
  protocol: ["postgres:", "postgresql:"].includes(url.protocol),
  host: url.hostname === "db.hzritlnejleigokmrimy.supabase.co",
  username_present: Boolean(url.username),
  password_present: Boolean(url.password),
  port: !url.port || url.port === "5432",
  database: url.pathname === "/postgres",
  no_fragment: !url.hash,
  sslmode: ["require", "verify-ca", "verify-full"].includes(url.searchParams.get("sslmode")),
};

const failedChecks = Object.entries(checks)
  .filter(([, passed]) => !passed)
  .map(([name]) => name);

if (failedChecks.length > 0) {
  console.error("NOVARA Staging database URL rejected. Failed checks: " + failedChecks.join(", "));
  process.exit(1);
}

console.log("NOVARA Staging database target validated.");
