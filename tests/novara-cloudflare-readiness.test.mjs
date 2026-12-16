import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { validateCloudflareReadiness, REQUIRED_WORKER_SECRETS } from "../scripts/novara-cloudflare-readiness.mjs";

const productionConfig = JSON.parse(fs.readFileSync("wrangler.jsonc", "utf8"));
const stagingConfig = JSON.parse(fs.readFileSync("wrangler.staging.jsonc", "utf8"));
const fullSecretList = REQUIRED_WORKER_SECRETS.map((name) => ({ name, type: "secret_text" }));
const productionSettings = { success: true, result: { bindings: [] } };
const stagingSettings = {
  success: true,
  result: {
    bindings: stagingConfig.ratelimits.map((binding) => ({ ...binding, type: "ratelimit" }))
  }
};

function evaluate(overrides = {}) {
  return validateCloudflareReadiness({
    productionConfig,
    stagingConfig,
    productionSecretList: fullSecretList,
    stagingSecretList: fullSecretList,
    productionSettings,
    stagingSettings,
    ...overrides
  });
}

test("current Production and isolated Staging Worker configuration and deployed bindings pass readiness", () => {
  const result = evaluate();
  assert.equal(result.ok, true, result.errors.join("; "));
  assert.equal(result.stagingRateLimitBindingCount, 2);
  assert.equal(result.requiredSecretCount, 6);
});

test("Production must not receive Staging rate-limit bindings or the enforcement flag", () => {
  const result = evaluate({
    productionConfig: {
      ...productionConfig,
      vars: { ...productionConfig.vars, NOVARA_RATE_LIMITING_REQUIRED: "true" },
      ratelimits: stagingConfig.ratelimits
    },
    productionSettings: {
      success: true,
      result: { bindings: stagingSettings.result.bindings }
    }
  });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.includes("Production config must not enable Worker Rate Limiting")));
  assert.ok(result.errors.some((error) => error.includes("NOVARA_RATE_LIMITING_REQUIRED")));
  assert.ok(result.errors.some((error) => error.includes("Production deployed Worker has 2 Rate Limiting bindings")));
});

test("Staging requires exactly the approved two unique limiter bindings and thresholds", () => {
  const duplicateNamespaceConfig = {
    ...stagingConfig,
    ratelimits: stagingConfig.ratelimits.map((binding) => ({
      ...binding,
      namespace_id: stagingConfig.ratelimits[0].namespace_id
    }))
  };
  const duplicateResult = evaluate({ stagingConfig: duplicateNamespaceConfig });
  assert.equal(duplicateResult.ok, false);
  assert.ok(duplicateResult.errors.some((error) => error.includes("namespace IDs must be unique")));

  const wrongThresholdConfig = {
    ...stagingConfig,
    ratelimits: stagingConfig.ratelimits.map((binding) =>
      binding.name === "NOVARA_USER_API_LIMITER"
        ? { ...binding, simple: { ...binding.simple, limit: 600 } }
        : binding
    )
  };
  const thresholdResult = evaluate({ stagingConfig: wrongThresholdConfig });
  assert.ok(thresholdResult.errors.some((error) => error.includes("60 requests per 60 seconds")));
});

test("live Staging rate-limit bindings must match the Wrangler config exactly", () => {
  const alteredSettings = {
    success: true,
    result: {
      bindings: stagingSettings.result.bindings.map((binding) =>
        binding.name === "NOVARA_SESSION_RATE_LIMITER"
          ? { ...binding, namespace_id: "9999999999" }
          : binding
      )
    }
  };
  const result = evaluate({ stagingSettings: alteredSettings });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.includes("deployed namespace_id does not match Wrangler config")));
});

test("both deployed Workers must expose all required secret names", () => {
  const stagingMissing = evaluate({
    stagingSecretList: fullSecretList.filter((secret) => secret.name !== "NOVARA_TURNSTILE_SECRET_KEY")
  });
  assert.equal(stagingMissing.ok, false);
  assert.ok(stagingMissing.errors.some((error) => error.includes("Staging deployed Worker is missing required secrets: NOVARA_TURNSTILE_SECRET_KEY")));

  const productionMissing = evaluate({
    productionSecretList: fullSecretList.filter((secret) => secret.name !== "NOVARA_SESSION_SECRET")
  });
  assert.equal(productionMissing.ok, false);
  assert.ok(productionMissing.errors.some((error) => error.includes("Production deployed Worker is missing required secrets: NOVARA_SESSION_SECRET")));
});

test("readiness workflow inspects deployed Production and Staging Worker bindings and secrets read-only", () => {
  const workflow = fs.readFileSync(".github/workflows/novara-cloudflare-readiness-check.yml", "utf8");
  assert.match(workflow, /secret list --name novara-telegram-mini-game --format json/);
  assert.match(workflow, /secret list --config wrangler\.staging\.jsonc --name novara-staging-mini-game --format json/);
  assert.match(workflow, /accounts\/\$\{CLOUDFLARE_ACCOUNT_ID\}\/workers\/scripts\/\$\{worker_name\}\/settings/);
  assert.match(workflow, /scripts\/novara-cloudflare-readiness\.mjs/);
  assert.doesNotMatch(workflow, /preview base-config secret list/);
  assert.doesNotMatch(workflow, /wrangler secret (?:put|delete|bulk)/);
  assert.match(workflow, /wrangler\.staging\.jsonc/);
});
