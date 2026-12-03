import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

const root = process.cwd();
const migrationDirectory = path.join(root, "supabase", "migrations");
const manifestPath = path.join(migrationDirectory, "manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

if (manifest.snapshot_source !== "supabase_migrations.schema_migrations") {
  throw new Error("Unexpected migration snapshot source.");
}

const expectedFiles = manifest.migrations.map(item => item.file).sort();
const actualFiles = fs.readdirSync(migrationDirectory)
  .filter(file => file.endsWith(".sql"))
  .sort();

if (JSON.stringify(actualFiles) !== JSON.stringify(expectedFiles)) {
  throw new Error("Recovered migration filenames do not match the snapshot manifest.");
}

for (const migration of manifest.migrations) {
  if (migration.version.length !== 14 || ![...migration.version].every(char => char >= "0" && char <= "9")) {
    throw new Error("Invalid migration version: " + migration.version);
  }
  if (migration.file !== migration.version + "_" + migration.name + ".sql") {
    throw new Error("Migration filename does not match its version and name: " + migration.file);
  }

  const filePath = path.join(migrationDirectory, migration.file);
  const contents = fs.readFileSync(filePath);
  const actualHash = createHash("sha256").update(contents).digest("hex");

  if (actualHash !== migration.sha256) {
    throw new Error("Recovered migration checksum mismatch: " + migration.file);
  }

  console.log("Verified applied migration snapshot:", migration.version, migration.name);
}

console.log("Supabase migration snapshot integrity passed. No SQL was executed.");
