#!/usr/bin/env bash
set -euo pipefail

: "${STAGING_DB_URL:?STAGING_DB_URL is required}"
readonly TEST_USER_ID="9000000000000000000"
readonly ACTION_ID="f4e9d1a2-6b3c-4d5e-8f70-123456789abc"
readonly SOURCE_EVENT_ID="e2a1c9b8-7d6e-4f50-9a12-abcdef012345"
readonly SOURCE_LEDGER_ID="d3b2a1c0-9e8f-4d76-a543-abcdef012345"
readonly TMP_DIR="$(mktemp -d)"
FIXTURE_CREATED=0

psql_staging() {
  psql "$STAGING_DB_URL" -X -v ON_ERROR_STOP=1 "$@"
}

cleanup() {
  local exit_code=$?
  if [[ "$FIXTURE_CREATED" -eq 1 ]]; then
    if ! psql_staging >/dev/null <<SQL
begin;
delete from public.novara_farm_actions where telegram_user_id = $TEST_USER_ID;
delete from public.novara_farm_action_rate_limits where telegram_user_id = $TEST_USER_ID;
delete from public.novara_farm_token_ledger where telegram_user_id = $TEST_USER_ID;
delete from public.novara_farm_seeds where telegram_user_id = $TEST_USER_ID;
delete from public.novara_farm_inventory where telegram_user_id = $TEST_USER_ID;
delete from public.novara_farm_plots where telegram_user_id = $TEST_USER_ID;
delete from public.novara_farm_fruit_plots where telegram_user_id = $TEST_USER_ID;
delete from public.novara_farms where telegram_user_id = $TEST_USER_ID;
delete from public.novara_token_ledger
 where beneficiary_user_id = $TEST_USER_ID or source_telegram_user_id = $TEST_USER_ID;
delete from public.novara_telegram_account_bindings where telegram_user_id = $TEST_USER_ID;
delete from public.novara_players where telegram_user_id = $TEST_USER_ID;
commit;
SQL
    then
      echo "::error::Synthetic Staging fixture cleanup failed; manual cleanup is required."
      exit_code=1
    fi
  fi
  rm -rf "$TMP_DIR"
  exit "$exit_code"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Refuse to touch an existing account. The ID is reserved only for this disposable test.
psql_staging -v test_user="$TEST_USER_ID" <<'SQL'
do $guard$
begin
  if exists(select 1 from public.novara_players where telegram_user_id=9000000000000000000)
     or exists(select 1 from public.novara_farms where telegram_user_id=9000000000000000000)
     or exists(select 1 from public.novara_token_ledger where beneficiary_user_id=9000000000000000000 or source_telegram_user_id=9000000000000000000)
     or exists(select 1 from public.novara_farm_actions where action_id='f4e9d1a2-6b3c-4d5e-8f70-123456789abc'::uuid)
     or exists(select 1 from public.novara_token_ledger where source_event_id='e2a1c9b8-7d6e-4f50-9a12-abcdef012345'::uuid) then
    raise exception 'Reserved synthetic test identity already exists; aborting without changes';
  end if;
end
$guard$;
begin;
insert into public.novara_players(telegram_user_id,status,display_name,declared_age_years,age_attested_at)
values(9000000000000000000,'active','NOVARA staging RPC test',30,clock_timestamp());
insert into public.novara_telegram_account_bindings(telegram_user_id)
values(9000000000000000000);
insert into public.novara_token_ledger
  (beneficiary_user_id,event_type,amount,idempotency_key,source_event_id,source_telegram_user_id)
values
  (9000000000000000000,'mining',1,
   'd3b2a1c0-9e8f-4d76-a543-abcdef012345',
   'e2a1c9b8-7d6e-4f50-9a12-abcdef012345',
   9000000000000000000);
commit;
SQL
FIXTURE_CREATED=1

# Eight independent real Staging sessions submit the same idempotency UUID.
# The live RPC must serialize them: exactly one new purchase, seven replays.
for i in $(seq 1 8); do
  (
    psql_staging -qAt -c "begin; set local role service_role; select public.novara_farm_action($TEST_USER_ID,'buy_seed',null,'sunflower','$ACTION_ID'::uuid); commit;" > "$TMP_DIR/$i.json"
  ) &
done
wait

node --input-type=module - "$TMP_DIR" <<'NODE'
import { readdirSync, readFileSync } from "node:fs";
const dir = process.argv[2];
const files = readdirSync(dir).filter(x => x.endsWith(".json"));
if (files.length !== 8) throw new Error(`Expected 8 RPC responses, got ${files.length}`);
let fresh = 0, duplicates = 0;
for (const file of files) {
  const raw = readFileSync(`${dir}/${file}`, "utf8").trim().split("\n").at(-1);
  const result = JSON.parse(raw);
  if (result.ok !== true) throw new Error(`Live RPC returned failure: ${result.code ?? "unknown"}`);
  if (result.duplicate === true) duplicates++;
  else fresh++;
}
if (fresh !== 1 || duplicates !== 7) throw new Error(`Expected 1 fresh + 7 duplicate results; got ${fresh} + ${duplicates}`);
console.log("PASS: live RPC same-key race produced exactly one purchase and seven idempotent replays.");
NODE

state="$(psql_staging -qAt -c "select r.action_count || '|' || s.quantity || '|' || count(l.id) from public.novara_farm_action_rate_limits r join public.novara_farm_seeds s using(telegram_user_id) join public.novara_farm_token_ledger l using(telegram_user_id) where r.telegram_user_id=$TEST_USER_ID and s.item_id='sunflower' and l.event_type='farm_seed_purchase' group by r.action_count,s.quantity")"
test "$state" = "1|1|1"

# Race distinct action UUIDs against the final daily quota slot. Exactly one
# transaction may purchase; all other independent sessions must be rejected.
psql_staging -c "update public.novara_farm_action_rate_limits set action_count=9999,last_action_at=null where telegram_user_id=$TEST_USER_ID" >/dev/null
for i in $(seq 1 8); do
  case "$i" in
    1) id="30000000-0000-4000-8000-000000000001" ;;
    2) id="30000000-0000-4000-8000-000000000002" ;;
    3) id="30000000-0000-4000-8000-000000000003" ;;
    4) id="30000000-0000-4000-8000-000000000004" ;;
    5) id="30000000-0000-4000-8000-000000000005" ;;
    6) id="30000000-0000-4000-8000-000000000006" ;;
    7) id="30000000-0000-4000-8000-000000000007" ;;
    8) id="30000000-0000-4000-8000-000000000008" ;;
  esac
  (psql_staging -qAt -c "begin; set local role service_role; select public.novara_farm_action($TEST_USER_ID,'buy_seed',null,'sunflower','$id'::uuid); commit;" > "$TMP_DIR/distinct-$i.json") &
done
wait
node --input-type=module - "$TMP_DIR" <<'NODE'
import { readdirSync, readFileSync } from "node:fs";
const dir = process.argv[2];
const files = readdirSync(dir).filter(x => x.startsWith("distinct-") && x.endsWith(".json"));
if (files.length !== 8) throw new Error(`Expected 8 distinct-key RPC responses, got ${files.length}`);
let fresh = 0, rejected = 0;
for (const file of files) {
  const raw = readFileSync(`${dir}/${file}`, "utf8").trim().split("\\n").at(-1);
  const result = JSON.parse(raw);
  if (result.ok === true && result.duplicate !== true) fresh++;
  else if (result.ok === false && ["field_action_daily_limit", "field_action_rate_limited"].includes(result.code)) rejected++;
  else throw new Error(`Unexpected distinct-key race response: ${JSON.stringify(result)}`);
}
if (fresh !== 1 || rejected !== 7) throw new Error(`Expected 1 fresh + 7 rejected distinct-key actions; got ${fresh} + ${rejected}`);
console.log("PASS: distinct-key quota race produced exactly one purchase and seven guarded rejections.");
NODE
state="$(psql_staging -qAt -c "select r.action_count || '|' || s.quantity || '|' || count(l.id) from public.novara_farm_action_rate_limits r join public.novara_farm_seeds s using(telegram_user_id) join public.novara_farm_token_ledger l using(telegram_user_id) where r.telegram_user_id=$TEST_USER_ID and s.item_id='sunflower' and l.event_type='farm_seed_purchase' group by r.action_count,s.quantity")"
test "$state" = "10000|2|2"

# Execute a real purchase RPC inside a transaction and roll it back. The
# response must be successful inside the transaction, but no state may persist.
psql_staging -c "update public.novara_farm_action_rate_limits set action_count=0,last_action_at=null where telegram_user_id=$TEST_USER_ID" >/dev/null
rollback_response="$(psql_staging -qAt -c "begin; set local role service_role; select public.novara_farm_action($TEST_USER_ID,'buy_seed',null,'sunflower','40000000-0000-4000-8000-000000000001'::uuid); rollback;")"
ROLLBACK_RESPONSE="$rollback_response" node --input-type=module <<'NODE'
const raw = process.env.ROLLBACK_RESPONSE.trim().split("\\n")[0];
const result = JSON.parse(raw);
if (result.ok !== true || result.duplicate === true) throw new Error(`Expected a fresh successful RPC before rollback: ${raw}`);
NODE
state="$(psql_staging -qAt -c "select r.action_count || '|' || s.quantity || '|' || (select count(*) from public.novara_farm_token_ledger l where l.telegram_user_id=r.telegram_user_id and l.event_type='farm_seed_purchase') from public.novara_farm_action_rate_limits r join public.novara_farm_seeds s using(telegram_user_id) where r.telegram_user_id=$TEST_USER_ID and s.item_id='sunflower'")"
test "$state" = "0|2|2"

# Exercise the live 250ms guard with a future timestamp, then the daily cap.
psql_staging -c "update public.novara_farm_action_rate_limits set last_action_at=clock_timestamp()+interval '1 hour' where telegram_user_id=$TEST_USER_ID" >/dev/null
rate="$(psql_staging -qAt -c "begin; set local role service_role; select public.novara_farm_action($TEST_USER_ID,'buy_seed',null,'sunflower','11111111-2222-4333-8444-555555555555'::uuid)->>'code'; commit;")"
test "$(echo "$rate" | tail -n1)" = "field_action_rate_limited"

psql_staging -c "update public.novara_farm_action_rate_limits set action_count=10000,last_action_at=null where telegram_user_id=$TEST_USER_ID" >/dev/null
cap="$(psql_staging -qAt -c "begin; set local role service_role; select public.novara_farm_action($TEST_USER_ID,'buy_seed',null,'sunflower','22222222-3333-4444-8555-666666666666'::uuid)->>'code'; commit;")"
test "$(echo "$cap" | tail -n1)" = "field_action_daily_limit"

# Idempotent replay must be checked before quota/rate guards and never add a second debit.
replay="$(psql_staging -qAt -c "begin; set local role service_role; select public.novara_farm_action($TEST_USER_ID,'buy_seed',null,'sunflower','$ACTION_ID'::uuid)->>'duplicate'; commit;")"
test "$(echo "$replay" | tail -n1)" = "true"

echo "PASS: live Staging RPC idempotency race, 250ms guard, 10,000/day cap, and replay-before-limit."
