import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const spec = readFileSync(
  new URL('../apps/farming/LEVEL_1_100_UNLOCK_BLUEPRINT.md', import.meta.url),
  'utf8',
);

test('unlock blueprint defines every level from 1 through 100 exactly once', () => {
  const levels = [...spec.matchAll(/^\|\s*(\d{1,3})\s*\|/gm)]
    .map((match) => Number(match[1]));
  assert.deepEqual(levels, Array.from({ length: 100 }, (_, index) => index + 1));
});

test('delivery bands match the implemented five-tier progression', () => {
  for (const row of [
    '| 1–10 | Starter Farm | 2 | 3 |',
    '| 11–25 | Village Farm | 3 | 3 |',
    '| 26–50 | Advanced Farm | 4 | 3 |',
    '| 51–75 | Grand Estate | 5 | 3 |',
    '| 76–100 | NOVARA Farming Kingdom | 6 | 3 |',
  ]) assert.ok(spec.includes(row), `Missing progression band: ${row}`);
});

test('blueprint preserves server-authoritative XP, UTC cap and sequential land gates', () => {
  assert.match(spec, /ceil\(100 \+ 25 × current_level\^1\.5\)/);
  assert.match(spec, /25 XP per player per UTC day/);
  assert.match(spec, /destination land level cannot exceed XP level/);
  assert.match(spec, /Fail closed/);
});

test('plot capacity is explicitly marked proposed and bounded to 214 at level 100', () => {
  assert.match(spec, /Proposed plot schedule/);
  assert.match(spec, /16 \+ 2 × \(land_level - 1\)/);
  assert.match(spec, /reaching 214 at land level 100/);
});

test('unapproved token rewards and unapplied migrations remain inactive', () => {
  assert.match(spec, /remains inactive/);
  assert.match(spec, /Fishing migration has not been applied/);
  assert.match(spec, /Cooking.*Migration not applied/s);
  assert.match(spec, /No Supabase migration or production deployment is authorized/);
});

test('existing core products are explicitly protected', () => {
  for (const product of ['Mining', 'wallet', 'Ludo', 'Telegram auth']) {
    assert.ok(spec.includes(product), `Missing protection for ${product}`);
  }
  assert.match(spec, /no fingerprinting/i);
});
