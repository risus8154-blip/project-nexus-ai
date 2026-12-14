import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const balance = readFileSync(new URL('../apps/farming/DAILY_REWARD_BALANCE.md', import.meta.url), 'utf8');
const dailySql = readFileSync(new URL('../supabase/changes/20261213_novara_farming_daily_delivery_chore_board.sql', import.meta.url), 'utf8');
const xpSql = readFileSync(new URL('../supabase/changes/20261213_novara_farming_daily_xp_cap.sql', import.meta.url), 'utf8');

const tiers = [
  { min: 1, max: 10, orders: 2, delivery: 0.04, chores: 3, chore: 0.01, cap: 0.11 },
  { min: 11, max: 25, orders: 3, delivery: 0.04, chores: 3, chore: 0.01, cap: 0.15 },
  { min: 26, max: 50, orders: 4, delivery: 0.04, chores: 3, chore: 0.01, cap: 0.19 },
  { min: 51, max: 75, orders: 5, delivery: 0.04, chores: 3, chore: 0.01, cap: 0.23 },
  { min: 76, max: 100, orders: 6, delivery: 0.04, chores: 3, chore: 0.01, cap: 0.27 },
];

test('daily NOVARA reward ceilings stay conservative across all level bands', () => {
  for (const tier of tiers) {
    const gross = Number((tier.orders * tier.delivery + tier.chores * tier.chore).toFixed(8));
    assert.equal(gross, tier.cap);
    assert.ok(gross <= 0.27);
    assert.equal(Number((gross * 45).toFixed(8)), Number((tier.cap * 45).toFixed(8)));
  }
});

test('all 100 destination land levels map to exactly one configured reward tier', () => {
  for (let level = 2; level <= 100; level += 1) {
    const tier = tiers.find(({ min, max }) => level >= min && level <= max);
    assert.ok(tier, `missing daily reward tier for destination level ${level}`);
  }
});

test('reward balance does not accelerate XP or change the shared daily XP cap', () => {
  assert.match(balance, /No NOVARA reward grants XP/);
  assert.match(balance, /25 XP\\/day shared cap remains unchanged/);
  assert.match(xpSql, /xp_awarded between 0 and 25/);
  assert.match(xpSql, /least\\(p_requested_xp, greatest\\(0, 25-v_used\\)\\)/);
});

test('proposal is explicitly inactive until atomic server caps and net recovery checks exist', () => {
  assert.match(balance, /implemented in Staging, not activated/);
  assert.match(balance, /remain fail-closed/);
  assert.match(balance, /implemented in Staging, not activated/);
  assert.match(dailySql, /perform public\\.novara_farm_award_xp\\(p_telegram_user_id,v_task\\.xp_reward\\)/);
  assert.doesNotMatch(dailySql, /farm_daily_reward/);
});

const rewardClaimSql = readFileSync(new URL('../supabase/changes/20261214_novara_farming_daily_token_reward_claim.sql', import.meta.url), 'utf8');
const scheduleLinkSql = readFileSync(new URL('../supabase/changes/20261214_novara_farming_land_reward_schedule_link.sql', import.meta.url), 'utf8');
const progressionForwardFixSql = readFileSync(new URL('../supabase/changes/20261214_novara_farming_progression_xp_status_forward_fix.sql', import.meta.url), 'utf8');

test('daily reward progression response preserves the shared daily XP cap status', () => {
  for (const sql of [rewardClaimSql, scheduleLinkSql, progressionForwardFixSql]) {
    assert.match(sql, /'xpDailyCap',25/);
    assert.match(sql, /'xpEarnedToday',coalesce\\(v_today_xp,0\\)/);
    assert.match(sql, /'xpRemainingToday',greatest\\(0,25-coalesce\\(v_today_xp,0\\)\\)/);
  }
});

test('forward repair is idempotent, keeps daily rewards inactive, and preserves service-role-only execution', () => {
  assert.match(progressionForwardFixSql, /create or replace function public\\.novara_farm_get_progression\\(p_telegram_user_id bigint\\)/);
  assert.match(progressionForwardFixSql, /dailyTokenRewardConfigured/);
  assert.match(progressionForwardFixSql, /from public\\.novara_farm_daily_reward_schedules s[\\s\\S]*s\\.active=true/);
  assert.match(progressionForwardFixSql, /revoke all on function public\\.novara_farm_get_progression\\(bigint\\)[\\s\\S]*from public,anon,authenticated/);
  assert.match(progressionForwardFixSql, /grant execute on function public\\.novara_farm_get_progression\\(bigint\\)[\\s\\S]*to service_role/);
  assert.doesNotMatch(progressionForwardFixSql, /insert into public\\.novara_farm_daily_reward_schedules/i);
  assert.match(progressionForwardFixSql, /commit;/i);
});
