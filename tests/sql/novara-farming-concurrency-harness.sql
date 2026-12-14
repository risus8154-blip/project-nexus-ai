\set ON_ERROR_STOP on
drop schema if exists novara_farm_concurrency_test cascade;
create schema novara_farm_concurrency_test;
create table novara_farm_concurrency_test.rate_limits (
  telegram_user_id bigint primary key,
  action_day date not null default (now() at time zone 'UTC')::date,
  action_count integer not null default 0,
  last_action_at timestamptz
);
create table novara_farm_concurrency_test.actions (
  telegram_user_id bigint not null,
  action_id uuid not null,
  response text not null,
  primary key (telegram_user_id, action_id)
);
create or replace function novara_farm_concurrency_test.apply_action(p_user bigint,p_action uuid)
returns text language plpgsql as $$
declare v_count integer; v_last timestamptz; v_response text;
begin
  perform pg_advisory_xact_lock(p_user);
  select response into v_response from novara_farm_concurrency_test.actions
    where telegram_user_id=p_user and action_id=p_action;
  if found then return v_response || ':duplicate'; end if;
  insert into novara_farm_concurrency_test.rate_limits(telegram_user_id)
    values(p_user) on conflict do nothing;
  select action_count,last_action_at into v_count,v_last
    from novara_farm_concurrency_test.rate_limits
    where telegram_user_id=p_user for update;
  if v_count>=10000 then return 'field_action_daily_limit'; end if;
  if v_last is not null and clock_timestamp()-v_last<interval '250 milliseconds'
    then return 'field_action_rate_limited'; end if;
  update novara_farm_concurrency_test.rate_limits
    set action_count=action_count+1,last_action_at=clock_timestamp()
    where telegram_user_id=p_user;
  insert into novara_farm_concurrency_test.actions values(p_user,p_action,'ok');
  return 'ok';
end $$;
