import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.js";

function mockEnv(overrides = {}) {
  return {
    SUPABASE_URL: "https://primary.supabase.co",
    SUPABASE_AUDIT_URL: "https://audit.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "test-primary-service-key",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY: "test-audit-service-key",
    TELEGRAM_BOT_TOKEN: "test-telegram-token",
    NOVARA_SESSION_SECRET: "x".repeat(64),
    ASSETS: {
      fetch: async () => new Response("asset not found", { status: 404 })
    },
    ...overrides
  };
}

for (const path of ["/health", "/api/health"]) {
  test(`GET ${path} returns NOVARA health status`, async () => {
    const response = await worker.fetch(
      new Request(`https://novara.example${path}`),
      mockEnv()
    );
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.deepEqual(body, {
      ok: true,
      configured: true,
      auditConfigured: true,
      product: "NOVARA Telegram Mini Game"
    });
    assert.equal(JSON.stringify(body).includes("test-primary-service-key"), false);
    assert.equal(JSON.stringify(body).includes("test-audit-service-key"), false);
  });
}

test("health check remains readable when Worker secrets are missing without exposing values", async () => {
  const response = await worker.fetch(
    new Request("https://novara.example/health"),
    mockEnv({
      SUPABASE_SERVICE_ROLE_KEY: "",
      SUPABASE_AUDIT_SERVICE_ROLE_KEY: "",
      TELEGRAM_BOT_TOKEN: "",
      NOVARA_SESSION_SECRET: ""
    })
  );
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(body.configured, false);
  assert.equal(body.auditConfigured, false);
});


test("Cloudflare routes the public health path through the Worker", async () => {
  const config = JSON.parse((await import("node:fs/promises")).readFile
    ? await (await import("node:fs/promises")).readFile("wrangler.jsonc", "utf8")
    : "{}");
  assert.ok(config.assets.run_worker_first.includes("/api/*"));
  assert.ok(config.assets.run_worker_first.includes("/health"));
});
