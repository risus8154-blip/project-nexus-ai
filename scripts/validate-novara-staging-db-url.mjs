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

const expectedHost = "db.hzritlnejleigokmrimy.supabase.co";
const valid =
  ["postgres:", "postgresql:"].includes(url.protocol) &&
  url.hostname === expectedHost &&
  Boolean(url.username && url.password) &&
  (!url.port || url.port === "5432") &&
  url.pathname === "/postgres" &&
  !url.hash &&
  ["require", "verify-ca", "verify-full"].includes(url.searchParams.get("sslmode"));

if (!valid) {
  console.error("Only the approved NOVARA Staging direct PostgreSQL host, database, port and SSL mode are allowed.");
  process.exit(1);
}

console.log("NOVARA Staging database target validated.");
