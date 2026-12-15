#!/usr/bin/env bash
set -euo pipefail
export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGPASSWORD=postgres PGDATABASE=postgres
psql -v ON_ERROR_STOP=1 -f tests/sql/novara-farming-concurrency-harness.sql

# Twenty independent psql processes race on one player. Advisory lock + 250ms
# guard must allow exactly one fresh action and reject the other nineteen.
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"; psql -v ON_ERROR_STOP=1 -c "drop schema if exists novara_farm_concurrency_test cascade" >/dev/null' EXIT
for i in $(seq 1 20); do
  id="00000000-0000-4000-8000-000000000001"
  (psql -At -v ON_ERROR_STOP=1 -c "select novara_farm_concurrency_test.apply_action(900000001,'$id'::uuid)" > "$tmp/$i") &
done
wait
successes="$(grep -hxc 'ok' "$tmp"/* | awk '{s+=$1} END{print s+0}')"
duplicates="$(grep -hxc 'ok:duplicate' "$tmp"/* | awk '{s+=$1} END{print s+0}')"
test "$successes" -eq 1
test "$duplicates" -eq 19

# Replay of the same action UUID must not consume quota.
replay="$(psql -At -v ON_ERROR_STOP=1 -c "select novara_farm_concurrency_test.apply_action(900000001,'00000000-0000-4000-8000-000000000001'::uuid)")"
test "$replay" = "ok:duplicate"
count="$(psql -At -c "select action_count from novara_farm_concurrency_test.rate_limits where telegram_user_id=900000001")"
test "$count" = "1"

# Rate guard is tested with a future timestamp to avoid scheduler-dependent 250ms races.
psql -v ON_ERROR_STOP=1 -c "update novara_farm_concurrency_test.rate_limits set last_action_at=clock_timestamp()+interval '1 hour' where telegram_user_id=900000001" >/dev/null
rate="$(psql -At -v ON_ERROR_STOP=1 -c "select novara_farm_concurrency_test.apply_action(900000001,'00000000-0000-4000-8000-000000000002'::uuid)")"
test "$rate" = "field_action_rate_limited"

# Daily cap guard is independently exercised.
psql -v ON_ERROR_STOP=1 -c "update novara_farm_concurrency_test.rate_limits set action_count=10000,last_action_at=null where telegram_user_id=900000001" >/dev/null
cap="$(psql -At -v ON_ERROR_STOP=1 -c "select novara_farm_concurrency_test.apply_action(900000001,'00000000-0000-4000-8000-999999999999'::uuid)")"
test "$cap" = "field_action_daily_limit"

# PostgreSQL transactional rollback smoke: test-only DDL/data disappear on rollback.
psql -v ON_ERROR_STOP=1 <<'SQL'
begin;
create table novara_farm_concurrency_test.rollback_probe(id integer);
insert into novara_farm_concurrency_test.rollback_probe values (1);
rollback;
SQL
exists="$(psql -At -c "select to_regclass('novara_farm_concurrency_test.rollback_probe') is not null")"
test "$exists" = "f"
echo "PASS: 20-session same-key race (1 success/19 duplicates), replay, rate guard, daily cap, transaction rollback."
