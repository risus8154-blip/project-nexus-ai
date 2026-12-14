#!/usr/bin/env bash
set -euo pipefail
export PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGPASSWORD=postgres PGDATABASE=postgres
psql -v ON_ERROR_STOP=1 -f tests/sql/novara-farming-concurrency-harness.sql

# Twenty independent psql processes race on one player. Advisory lock + 250ms
# guard must allow exactly one fresh action and reject the other nineteen.
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"; psql -v ON_ERROR_STOP=1 -c "drop schema if exists novara_farm_concurrency_test cascade" >/dev/null' EXIT
for i in $(seq 1 20); do
  id="$(printf '00000000-0000-4000-8000-%012d' "$i")"
  (psql -At -v ON_ERROR_STOP=1 -c "select novara_farm_concurrency_test.apply_action(900000001,'$id'::uuid)" > "$tmp/$i") &
done
wait
successes="$(grep -hxc 'ok' "$tmp"/* | awk '{s+=$1} END{print s+0}')"
limited="$(grep -hxc 'field_action_rate_limited' "$tmp"/* | awk '{s+=$1} END{print s+0}')"
test "$successes" -eq 1
test "$limited" -eq 19

# Replay of the successful action UUID must not consume quota.
first_id="$(grep -l '^ok$' "$tmp"/* | head -n1 | xargs -r basename)"
replay_id="$(printf '00000000-0000-4000-8000-%012d' "$first_id")"
replay="$(psql -At -v ON_ERROR_STOP=1 -c "select novara_farm_concurrency_test.apply_action(900000001,'$replay_id'::uuid)")"
test "$replay" = "ok:duplicate"
count="$(psql -At -c "select action_count from novara_farm_concurrency_test.rate_limits where telegram_user_id=900000001")"
test "$count" = "1"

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
echo "PASS: 20-session race (1 success/19 rate-limited), idempotent replay, daily cap, transaction rollback."
