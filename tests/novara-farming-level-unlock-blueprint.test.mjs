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

test('blueprint uses a monotonic XP curve that reaches level 100 in about 20 years at the daily cap', () => {
  const requirements = Array.from({ length: 99 }, (_, index) => Math.ceil(1192.5 + 13 * (index + 1)));
  assert.equal(requirements.reduce((sum, value) => sum + value, 0), 182457);
  assert.ok(requirements.every((value, index) => index === 0 || value > requirements[index - 1]));
  assert.ok(Math.abs(182457 / 25 / 365 - 20) < 0.01);
});

test('blueprint preserves server-authoritative XP, UTC cap and sequential land gates', () => {
  assert.match(spec, /ceil\(1192\.5 \+ 13 × current_level\)/);
  assert.match(spec, /182,457 XP/);
  assert.match(spec, /approximately \*\*20\.0 years\*\*/);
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
  assert.match(spec, /not an activated economy/);
  assert.match(spec, /Fishing migration has not been applied/);
  assert.match(spec, /Cooking.*Migration not applied/s);
  assert.match(spec, /No Supabase migration or production deployment is authorized/);
});

test('existing core products are explicitly protected', () => {
  for (const product of ['Mining', 'wallet', 'Telegram auth']) {
    assert.ok(spec.includes(product), `Missing protection for ${product}`);
  }
  // Ludo was explicitly retired; it must not be presented as an active product.
  assert.doesNotMatch(spec, /Ludo/i);
  assert.match(spec, /no fingerprinting/i);
});
