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
