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
    NOVARA_TURNSTILE_SITE_KEY: "test-turnstile-site-key",
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    ASSETS: {
      fetch: async () => new Response("asset not found", { status: 404 })
    },
    FETCH: async (url) => {
      if (String(url).includes("/rpc/novara_get_player_stats")) {
        return Response.json({ ok: false, code: "account_review" });
      }
      if (String(url).includes("/novara_security_events?")) {
        return Response.json([]);
      }
      return new Response("not found", { status: 404 });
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
      primaryReachable: true,
      auditReachable: true,
      turnstileConfigured: true,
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
      NOVARA_SESSION_SECRET: "",
      NOVARA_TURNSTILE_SITE_KEY: "",
      NOVARA_TURNSTILE_SECRET_KEY: ""
    })
  );
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(body.configured, false);
  assert.equal(body.auditConfigured, false);
  assert.equal(body.primaryReachable, false);
  assert.equal(body.auditReachable, false);
  assert.equal(body.turnstileConfigured, false);
});

test("health check reports unreachable Supabase endpoints without exposing errors", async () => {
  const response = await worker.fetch(
    new Request("https://novara.example/api/health"),
    mockEnv({
      FETCH: async () => new Response("unauthorized", { status: 401 })
    })
  );
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.configured, true);
  assert.equal(body.turnstileConfigured, true);
  assert.equal(body.auditConfigured, true);
  assert.equal(body.primaryReachable, false);
  assert.equal(body.auditReachable, false);
});


test("Cloudflare routes the public health path through the Worker", async () => {
  const config = JSON.parse((await import("node:fs/promises")).readFile
    ? await (await import("node:fs/promises")).readFile("wrangler.jsonc", "utf8")
    : "{}");
  assert.ok(config.assets.run_worker_first.includes("/api/*"));
  assert.ok(config.assets.run_worker_first.includes("/health"));
});

test("API responses include the full hardened security header set", async () => {
  const response = await worker.fetch(
    new Request("https://novara.example/api/health"),
    mockEnv()
  );
  assert.equal(response.headers.get("strict-transport-security"), "max-age=31536000; includeSubDomains");
  assert.equal(response.headers.get("cross-origin-resource-policy"), "same-origin");
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.equal(response.headers.get("permissions-policy"), "camera=(self), microphone=(), geolocation=(), payment=(), usb=()");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.match(response.headers.get("content-security-policy") || "", /default-src 'self'/);
});

test("CORS preflight responses also include hardened security headers", async () => {
  const response = await worker.fetch(
    new Request("https://novara.example/api/health", { method: "OPTIONS" }),
    mockEnv()
  );
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("strict-transport-security"), "max-age=31536000; includeSubDomains");
  assert.equal(response.headers.get("cross-origin-resource-policy"), "same-origin");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
});
