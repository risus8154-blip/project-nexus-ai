#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REQUIRED_WORKER_SECRETS = Object.freeze([
  "TELEGRAM_BOT_TOKEN",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SUPABASE_AUDIT_SERVICE_ROLE_KEY",
  "NOVARA_SESSION_SECRET",
  "NOVARA_TURNSTILE_SITE_KEY",
  "NOVARA_TURNSTILE_SECRET_KEY"
]);

const EXPECTED_LIMITS = Object.freeze({
  NOVARA_USER_API_LIMITER: { limit: 60, period: 60 },
  NOVARA_SESSION_RATE_LIMITER: { limit: 10, period: 60 }
});

function secretNameSet(value, label, errors) {
  if (!Array.isArray(value)) {
    errors.push(label + " secret list is not a JSON array.");
    return new Set();
  }
  const names = value.map((entry) => typeof entry === "string" ? entry : entry?.name)
    .filter((name) => typeof name === "string" && name.length > 0);
  return new Set(names);
}

function requireWorkerSecrets(config, foundNames, label, errors) {
  const declared = new Set(Array.isArray(config?.secrets?.required) ? config.secrets.required : []);
  const declarationMissing = REQUIRED_WORKER_SECRETS.filter((name) => !declared.has(name));
  const remoteMissing = REQUIRED_WORKER_SECRETS.filter((name) => !foundNames.has(name));
  if (declarationMissing.length) {
    errors.push(label + " Wrangler config does not declare required secrets: " + declarationMissing.join(", "));
  }
  if (remoteMissing.length) {
    errors.push(label + " deployed Worker is missing required secrets: " + remoteMissing.join(", "));
  }
}

function readBindings(payload, label, errors) {
  if (payload?.success !== true || !Array.isArray(payload?.result?.bindings)) {
    errors.push(label + " Cloudflare Worker settings did not return a readable bindings array.");
    return [];
  }
  return payload.result.bindings;
}

function indexWorkerSettings(entries, errors) {
  if (!Array.isArray(entries)) {
    errors.push("Cloudflare account Worker inventory/settings is not an array.");
    return new Map();
  }
  const indexed = new Map();
  for (const entry of entries) {
    if (typeof entry?.name !== "string" || !entry.name || indexed.has(entry.name)) {
      errors.push("Cloudflare account Worker inventory contains a missing or duplicate Worker name.");
      continue;
    }
    indexed.set(entry.name, entry.settings);
  }
  for (const requiredName of ["novara-telegram-mini-game", "novara-staging-mini-game"]) {
    if (!indexed.has(requiredName)) errors.push("Cloudflare account inventory is missing required Worker: " + requiredName);
  }
  return indexed;
}

function compareRateLimitBindings(actualBindings, expectedBindings, label, errors) {
  const actual = actualBindings.filter((binding) => binding?.type === "ratelimit");
  if (actual.length !== expectedBindings.length) {
    errors.push(label + " deployed Worker has " + actual.length +
      " Rate Limiting bindings; expected " + expectedBindings.length + ".");
  }

  const actualByName = new Map();
  for (const binding of actual) {
    if (actualByName.has(binding.name)) {
      errors.push(label + " deployed Worker has duplicate Rate Limiting binding name: " + String(binding.name));
    }
    actualByName.set(binding.name, binding);
  }
  for (const expected of expectedBindings) {
    const deployed = actualByName.get(expected.name);
    if (!deployed) {
      errors.push(label + " deployed Worker is missing Rate Limiting binding: " + expected.name);
      continue;
    }
    if (String(deployed.namespace_id) !== String(expected.namespace_id)) {
      errors.push(label + " deployed namespace_id does not match Wrangler config for " + expected.name + ".");
    }
    if (deployed.simple?.limit !== expected.simple?.limit ||
        deployed.simple?.period !== expected.simple?.period) {
      errors.push(label + " deployed threshold does not match Wrangler config for " + expected.name + ".");
    }
  }
  for (const binding of actual) {
    if (!expectedBindings.some((expected) => expected.name === binding.name)) {
      errors.push(label + " deployed Worker has an unapproved Rate Limiting binding: " + String(binding.name));
    }
  }
}

export function validateCloudflareReadiness({
  productionConfig,
  stagingConfig,
  productionSecretList,
  stagingSecretList,
  accountWorkerSettings
}) {
  const errors = [];
  const productionSecrets = secretNameSet(productionSecretList, "Production", errors);
  const stagingSecrets = secretNameSet(stagingSecretList, "Staging", errors);

  if (productionConfig?.name !== "novara-telegram-mini-game") {
    errors.push("Production Wrangler config must target novara-telegram-mini-game.");
  }
  if (stagingConfig?.name !== "novara-staging-mini-game") {
    errors.push("Staging Wrangler config must target novara-staging-mini-game.");
  }

  if (productionConfig?.ratelimits !== undefined && productionConfig.ratelimits !== null &&
      (!Array.isArray(productionConfig.ratelimits) || productionConfig.ratelimits.length > 0)) {
    errors.push("Production config must not enable Worker Rate Limiting bindings.");
  }
  if (productionConfig?.vars?.NOVARA_RATE_LIMITING_REQUIRED !== undefined) {
    errors.push("Production config must not enable NOVARA_RATE_LIMITING_REQUIRED.");
  }
  if (stagingConfig?.vars?.NOVARA_RATE_LIMITING_REQUIRED !== "true") {
    errors.push("Staging config must set NOVARA_RATE_LIMITING_REQUIRED to true.");
  }

  const expectedBindings = stagingConfig?.ratelimits;
  if (!Array.isArray(expectedBindings) || expectedBindings.length !== Object.keys(EXPECTED_LIMITS).length) {
    errors.push("Staging config must contain exactly the two approved Rate Limiting bindings.");
  } else {
    const names = expectedBindings.map((binding) => binding?.name);
    if (new Set(names).size !== names.length) {
      errors.push("Staging Rate Limiting binding names must be unique.");
    }
    const namespaceIds = expectedBindings.map((binding) => String(binding?.namespace_id ?? ""));
    if (namespaceIds.some((id) => !/^[1-9][0-9]*$/.test(id))) {
      errors.push("Every Staging Rate Limiting namespace_id must be a positive integer string.");
    }
    if (new Set(namespaceIds).size !== namespaceIds.length) {
      errors.push("Staging Rate Limiting namespace IDs must be unique within the config.");
    }
    for (const [name, expected] of Object.entries(EXPECTED_LIMITS)) {
      const binding = expectedBindings.find((item) => item?.name === name);
      if (!binding) {
        errors.push("Staging Rate Limiting binding is missing: " + name);
        continue;
      }
      if (binding.simple?.limit !== expected.limit || binding.simple?.period !== expected.period) {
        errors.push(name + " must be configured for " + expected.limit + " requests per " + expected.period + " seconds.");
      }
    }
    for (const name of names) {
      if (!Object.hasOwn(EXPECTED_LIMITS, name)) errors.push("Unapproved Staging Rate Limiting binding: " + String(name));
    }
  }

  const productionPrimary = productionConfig?.vars?.SUPABASE_URL;
  const productionAudit = productionConfig?.vars?.SUPABASE_AUDIT_URL;
  const stagingPrimary = stagingConfig?.vars?.SUPABASE_URL;
  const stagingAudit = stagingConfig?.vars?.SUPABASE_AUDIT_URL;
  if (!productionPrimary || !productionAudit || !stagingPrimary || !stagingAudit) {
    errors.push("Production and Staging configs must declare both Supabase project URLs.");
  } else if (productionPrimary === stagingPrimary || productionPrimary === stagingAudit ||
      productionAudit === stagingPrimary || productionAudit === stagingAudit) {
    errors.push("Production and Staging Supabase projects must remain isolated.");
  }

  if (productionConfig?.vars?.NOVARA_MINIAPP_URL !==
      "https://novara-telegram-mini-game.risus8154.workers.dev") {
    errors.push("Production Mini App URL does not match the NOVARA Production Worker.");
  }
  if (stagingConfig?.vars?.NOVARA_MINIAPP_URL !==
      "https://novara-staging-mini-game.risus8154.workers.dev") {
    errors.push("Staging Mini App URL does not match the isolated NOVARA Staging Worker.");
  }

  const settingsByName = indexWorkerSettings(accountWorkerSettings, errors);
  const productionSettings = settingsByName.get("novara-telegram-mini-game");
  const stagingSettings = settingsByName.get("novara-staging-mini-game");
  const productionBindings = readBindings(productionSettings, "Production", errors);
  const stagingBindings = readBindings(stagingSettings, "Staging", errors);

  if (productionSettings?.success === true && Array.isArray(productionSettings?.result?.bindings)) {
    compareRateLimitBindings(productionBindings, [], "Production", errors);
  }
  if (stagingSettings?.success === true && Array.isArray(stagingSettings?.result?.bindings) &&
      Array.isArray(expectedBindings)) {
    compareRateLimitBindings(stagingBindings, expectedBindings, "Staging", errors);
  }

  const stagingNamespaceIds = new Set(
    Array.isArray(expectedBindings) ? expectedBindings.map((binding) => String(binding?.namespace_id ?? "")) : []
  );
  for (const [workerName, settings] of settingsByName) {
    if (workerName === "novara-telegram-mini-game" || workerName === "novara-staging-mini-game") continue;
    const bindings = readBindings(settings, "Worker " + workerName, errors);
    for (const binding of bindings.filter((item) => item?.type === "ratelimit")) {
      if (stagingNamespaceIds.has(String(binding.namespace_id))) {
        errors.push("Staging namespace_id is already used by another account Worker: " + workerName + ".");
      }
    }
  }

  requireWorkerSecrets(productionConfig, productionSecrets, "Production", errors);
  requireWorkerSecrets(stagingConfig, stagingSecrets, "Staging", errors);

  return {
    ok: errors.length === 0,
    errors,
    productionSecretCount: productionSecrets.size,
    stagingSecretCount: stagingSecrets.size,
    requiredSecretCount: REQUIRED_WORKER_SECRETS.length,
    accountWorkerCount: settingsByName.size,
    stagingRateLimitBindingCount: Array.isArray(expectedBindings) ? expectedBindings.length : 0
  };
}

async function fetchAccountWorkerSettings(accountId, apiToken) {
  if (!accountId || !apiToken) throw new Error("Cloudflare account ID/API token is missing.");
  const headers = { Authorization: "Bearer " + apiToken };
  const base = "https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(accountId) + "/workers/scripts";

  const inventoryResponse = await fetch(base, { headers });
  const inventory = await inventoryResponse.json();
  if (!inventoryResponse.ok || inventory?.success !== true || !Array.isArray(inventory?.result)) {
    throw new Error("Could not read the Cloudflare account Worker inventory.");
  }
  const names = inventory.result.map((worker) => worker?.id);
  if (names.some((name) => typeof name !== "string" || !name) || new Set(names).size !== names.length) {
    throw new Error("Cloudflare returned an invalid or duplicate Worker inventory.");
  }

  const settings = await Promise.all(names.map(async (workerName) => {
    const response = await fetch(base + "/" + encodeURIComponent(workerName) + "/settings", { headers });
    const payload = await response.json();
    if (!response.ok || payload?.success !== true || !Array.isArray(payload?.result?.bindings)) {
      throw new Error("Could not read binding metadata for Cloudflare Worker: " + workerName);
    }
    return { name: workerName, settings: payload };
  }));
  return settings;
}

function readJson(filePath, label) {
  if (!filePath) throw new Error(label + " JSON path was not supplied.");
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedPath && invokedPath === fileURLToPath(import.meta.url)) {
  try {
    const root = process.cwd();
    const productionConfig = JSON.parse(fs.readFileSync(path.join(root, "wrangler.jsonc"), "utf8"));
    const stagingConfig = JSON.parse(fs.readFileSync(path.join(root, "wrangler.staging.jsonc"), "utf8"));
    const accountWorkerSettings = await fetchAccountWorkerSettings(
      process.env.CLOUDFLARE_ACCOUNT_ID,
      process.env.CLOUDFLARE_API_TOKEN
    );
    const result = validateCloudflareReadiness({
      productionConfig,
      stagingConfig,
      productionSecretList: readJson(process.argv[2], "Production secret list"),
      stagingSecretList: readJson(process.argv[3], "Staging secret list"),
      accountWorkerSettings
    });

    console.log("Production Worker: " + productionConfig.name);
    console.log("Staging Worker: " + stagingConfig.name);
    console.log("Account Workers inspected: " + result.accountWorkerCount);
    console.log("Required secrets: " + result.requiredSecretCount);
    console.log("Production secrets found: " + result.productionSecretCount);
    console.log("Staging secrets found: " + result.stagingSecretCount);
    console.log("Staging Rate Limiting bindings: " + result.stagingRateLimitBindingCount);
    if (!result.ok) {
      for (const error of result.errors) console.error("FAIL: " + error);
      process.exitCode = 1;
    } else {
      console.log("NOVARA Cloudflare Production/Staging readiness checks passed (read-only).");
    }
  } catch (error) {
    console.error("NOVARA Cloudflare readiness check failed: " +
      (error instanceof Error ? error.message : "unknown error"));
    process.exitCode = 1;
  }
}
