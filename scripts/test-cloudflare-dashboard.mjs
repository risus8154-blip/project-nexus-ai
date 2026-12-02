#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync('index.html', 'utf8');
const marker = '/* NEXUS Cloudflare read-only monitoring UI */';
const markerAt = html.indexOf(marker);
assert.notEqual(markerAt, -1, 'Cloudflare dashboard script marker must exist');
const scriptOpen = html.lastIndexOf('<script', markerAt);
const scriptOpenEnd = html.indexOf('>', scriptOpen);
const scriptClose = html.indexOf('</script>', markerAt);
assert.ok(scriptOpen >= 0 && scriptOpenEnd >= 0 && scriptClose > markerAt, 'Cloudflare script block must be complete');
const source = html.slice(scriptOpenEnd + 1, scriptClose);

class FakeElement {
  constructor(id = '') {
    this.id = id;
    this.children = [];
    this.style = {};
    this.disabled = false;
    this.className = '';
    this._textContent = '';
    this.listeners = {};
  }
  set textContent(value) {
    this._textContent = String(value ?? '');
    this.children = [];
  }
  get textContent() {
    return this._textContent;
  }
  set innerHTML(_) {
    throw new Error('Unsafe innerHTML assignment is forbidden in the dashboard test harness');
  }
  get innerHTML() {
    return '';
  }
  append(...nodes) {
    this.children.push(...nodes);
  }
  replaceChildren(...nodes) {
    this.children = [...nodes];
    this._textContent = '';
  }
  addEventListener(type, callback) {
    this.listeners[type] = callback;
  }
  async click(type = 'click') {
    if (this.listeners[type]) return await this.listeners[type]();
  }
}

function makeHarness({ fetchImpl, auth = true } = {}) {
  const ids = [
    'cfRefreshBtn', 'cfDiagnostic', 'cfConnectionStatus', 'cfConnectionHint',
    'cfWorkerList', 'cfWorkerCount', 'cfLastChecked'
  ];
  const elements = Object.fromEntries(ids.map((id) => [id, new FakeElement(id)]));
  const nav = new FakeElement('cloudflare-nav');
  const document = {
    getElementById: (id) => elements[id] || null,
    createElement: (tag) => new FakeElement(tag),
    querySelector: (selector) => selector === '[data-page="cloudflare"]' ? nav : null
  };
  const calls = [];
  const window = {};
  if (auth) {
    window.NEXUS_AUTH = {
      async fetch(...args) {
        calls.push(args);
        return await fetchImpl(...args);
      }
    };
  }
  vm.runInNewContext(source, { window, document, JSON, Date, console });
  return { elements, nav, calls, window };
}

const response = (status, payload) => ({
  status,
  ok: status >= 200 && status < 300,
  async text() { return typeof payload === 'string' ? payload : JSON.stringify(payload); }
});

{
  const harness = makeHarness({
    fetchImpl: async () => response(200, {
      ok: true,
      service: 'nexus-cloudflare-readonly',
      workers_count: 1,
      permissions: 'READ ONLY',
      checked_at: '2026-12-02T12:00:00.000Z',
      workers: [{
        name: '<img src=x onerror=alert(1)>',
        compatibility_date: '2026-01-01',
        modified_on: '2026-12-01T12:00:00.000Z'
      }]
    })
  });
  await harness.elements.cfRefreshBtn.click();
  assert.equal(harness.calls.length, 1, 'refresh must call the authenticated connector');
  assert.equal(harness.calls[0][0], 'https://wqhtyceefghgubfagcym.supabase.co/functions/v1/nexus-cloudflare-readonly');
  assert.equal(harness.calls[0][1].method, 'POST');
  assert.equal(harness.calls[0][1].body, '{}');
  assert.equal(harness.calls[0][2], true, 'connector request must require authentication');
  assert.equal(harness.elements.cfConnectionStatus.textContent, 'Connected');
  assert.equal(harness.elements.cfWorkerCount.textContent, '1');
  assert.equal(harness.elements.cfWorkerList.children.length, 1);
  assert.equal(harness.elements.cfWorkerList.children[0].children[0].children[0].textContent, '<img src=x onerror=alert(1)>');
  assert.equal(harness.elements.cfRefreshBtn.disabled, false, 'refresh button must be re-enabled');
  assert.equal(harness.elements.cfRefreshBtn.textContent, '↻ Refresh Workers');
  console.log('PASS: authenticated success path and text-only Worker rendering');
}

{
  const harness = makeHarness({ fetchImpl: async () => response(403, { ok: false, error: 'Unauthorized' }) });
  await harness.elements.cfRefreshBtn.click();
  assert.equal(harness.elements.cfConnectionStatus.textContent, 'Error');
  assert.equal(harness.elements.cfWorkerCount.textContent, '—');
  assert.equal(harness.elements.cfWorkerList.children.length, 1, 'error path should render an empty-state row');
  assert.equal(harness.elements.cfRefreshBtn.disabled, false);
  console.log('PASS: HTTP/authentication error path');
}

{
  const harness = makeHarness({ fetchImpl: async () => response(200, '<html>not JSON</html>') });
  await harness.elements.cfRefreshBtn.click();
  assert.equal(harness.elements.cfConnectionStatus.textContent, 'Error');
  assert.match(harness.elements.cfDiagnostic.textContent, /unreadable response/);
  assert.equal(harness.elements.cfRefreshBtn.disabled, false);
  console.log('PASS: malformed connector response path');
}

{
  const harness = makeHarness({ fetchImpl: async () => { throw new Error('network unavailable'); } });
  await harness.elements.cfRefreshBtn.click();
  assert.equal(harness.elements.cfConnectionStatus.textContent, 'Error');
  assert.match(harness.elements.cfDiagnostic.textContent, /network unavailable/);
  assert.equal(harness.elements.cfRefreshBtn.disabled, false);
  console.log('PASS: network failure path and button recovery');
}

{
  const harness = makeHarness({ auth: false });
  assert.equal(harness.elements.cfRefreshBtn.listeners.click, undefined, 'dashboard must not bind an unauthenticated request handler');
  console.log('PASS: no connector call handler without the authenticated session helper');
}

console.log('NEXUS Cloudflare dashboard runtime tests passed.');
