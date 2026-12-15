import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const script = await readFile(new URL('../scripts/novara-worker-load.k6.js', import.meta.url), 'utf8');
const docs = await readFile(new URL('../docs/NOVARA_WORKER_LOAD_HARNESS.md', import.meta.url), 'utf8');
const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

test('NOVARA load harness defaults to localhost and GET', () => {
  assert.match(script, /NOVARA_LOAD_TARGET \|\| "http:\/\/127\.0\.0\.1:8787"/);
  assert.match(script, /NOVARA_LOAD_METHOD \|\| "GET"/);
});

test('NOVARA load harness blocks production Worker targets', () => {
  assert.match(script, /Production targets are blocked by this harness/);
  assert.match(script, /novara-telegram-mini-game\.risus8154\.workers\.dev/);
});

test('NOVARA load harness requires explicit Staging opt-in', () => {
  assert.match(script, /NOVARA_LOAD_ALLOW_STAGING === "true"/);
  assert.match(script, /Staging requires NOVARA_LOAD_ALLOW_STAGING=true/);
});

test('NOVARA load harness blocks POST unless mutation opt-in and credentials are present', () => {
  assert.match(script, /NOVARA_LOAD_ALLOW_MUTATIONS === "true"/);
  assert.match(script, /POST is blocked unless NOVARA_LOAD_ALLOW_MUTATIONS=true/);
  assert.match(script, /NOVARA_LOAD_BEARER_TOKEN/);
  assert.match(script, /NOVARA_LOAD_BODY/);
});

test('NOVARA load harness exposes a package command and documents staged ramp gates', () => {
  assert.equal(packageJson.scripts['load:novara:worker'], 'k6 run scripts/novara-worker-load.k6.js');
  assert.match(docs, /100 → 1k → 10k → 50k → 100k/);
  assert.match(docs, /No player fixtures are created/);
});
