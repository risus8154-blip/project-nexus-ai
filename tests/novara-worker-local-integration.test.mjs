import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';

const env = {
  ASSETS: { fetch: async () => new Response('asset', { status: 200 }) }
};

test('Worker rejects cross-origin API requests before route processing', async () => {
  const response = await worker.fetch(new Request('https://novara.local/api/config', {
    headers: { origin: 'https://attacker.example' }
  }), env);
  assert.equal(response.status, 403);
  assert.equal((await response.json()).ok, false);
});

test('Worker answers API preflight without contacting external services', async () => {
  const response = await worker.fetch(new Request('https://novara.local/api/session', {
    method: 'OPTIONS'
  }), env);
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('Worker fails closed when public Turnstile configuration is absent', async () => {
  const response = await worker.fetch(new Request('https://novara.local/api/config'), env);
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /Security verification is not configured/);
});

test('Worker refuses session creation when backend secrets are absent', async () => {
  const response = await worker.fetch(new Request('https://novara.local/api/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ initData: 'synthetic-test-only' })
  }), env);
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /backend secrets are not configured/);
});

test('Telegram webhook rejects non-POST methods without requiring secrets', async () => {
  const response = await worker.fetch(new Request('https://novara.local/api/telegram-webhook'), env);
  assert.equal(response.status, 405);
  assert.equal(response.headers.get('allow'), 'POST');
});


const configuredEnv = {
  ...env,
  SUPABASE_URL: 'https://novara-staging.supabase.co',
  SUPABASE_AUDIT_URL: 'https://novara-audit.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'dummy-primary-key-for-local-tests',
  SUPABASE_AUDIT_SERVICE_ROLE_KEY: 'dummy-audit-key-for-local-tests',
  TELEGRAM_BOT_TOKEN: '123456:dummy-local-test-token',
  NOVARA_SESSION_SECRET: 'dummy-session-secret-at-least-32-characters',
  NOVARA_TURNSTILE_SITE_KEY: 'dummy-turnstile-site-key',
  NOVARA_TURNSTILE_SECRET_KEY: 'dummy-turnstile-secret-at-least-32-characters',
  FETCH: async () => { throw new Error('External network access is forbidden in this test.'); }
};

test('Worker rejects session requests without JSON content type before external calls', async () => {
  const response = await worker.fetch(new Request('https://novara.local/api/session', {
    method: 'POST',
    body: 'initData=not-json'
  }), configuredEnv);
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /Content-Type application\/json is required/);
});

test('Worker rejects malformed JSON before external calls', async () => {
  const response = await worker.fetch(new Request('https://novara.local/api/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{"initData":'
  }), configuredEnv);
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /valid JSON body is required/);
});

test('Worker rejects oversized session payloads before external calls', async () => {
  const response = await worker.fetch(new Request('https://novara.local/api/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ initData: 'x'.repeat(9000) })
  }), configuredEnv);
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /Request is too large/);
});

test('Worker API error responses include baseline security headers', async () => {
  const response = await worker.fetch(new Request('https://novara.local/api/config'), env);
  assert.equal(response.status, 503);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('cache-control'), 'no-store, private');
  assert.ok(response.headers.get('content-security-policy'));
});
