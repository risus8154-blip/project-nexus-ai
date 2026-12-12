-- Tighten null handling for Ludo entry and player-profile validation.
begin;
create or replace function public.novara_ludo_queue(
  p_telegram_user_id bigint,
  p_stake numeric
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_age smallint;
  v_name text;
  v_existing public.novara_ludo_matches%rowtype;
  v_match public.novara_ludo_matches%rowtype;
  v_balance numeric(24,8);
  v_state jsonb;
  v_match_id uuid;
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0 then
    return jsonb_build_object('ok', false, 'code', 'invalid_player');
  end if;
  if p_stake is null or p_stake not in (1, 3, 5) then
    return jsonb_build_object('ok', false, 'code', 'invalid_stake');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  perform pg_catalog.pg_advisory_xact_lock(734192821, 2);

  select status, declared_age_years, display_name
    into v_status, v_age, v_name
  from public.novara_players
  where telegram_user_id = p_telegram_user_id;
  if v_status is distinct from 'active' then
    return jsonb_build_object('ok', false, 'code', 'account_review');
  end if;
  if v_name is null or v_age is null or v_age not between 18 and 120 then
    return jsonb_build_object('ok', false, 'code', 'profile_required');
  end if;
  if not exists (
    select 1 from public.novara_telegram_account_bindings
    where telegram_user_id = p_telegram_user_id and revoked_at is null
  ) then
    return jsonb_build_object('ok', false, 'code', 'account_binding_required');
  end if;

  select * into v_existing
  from public.novara_ludo_matches
  where (player_one_id = p_telegram_user_id or player_two_id = p_telegram_user_id)
    and status in ('waiting', 'active')
  order by created_at desc
  limit 1
  for update;

  if found and v_existing.status = 'waiting' and v_existing.expires_at <= now() then
    insert into public.novara_ludo_wallet_ledger
      (match_id, telegram_user_id, event_type, delta)
    values (v_existing.id, v_existing.player_one_id, 'refund', v_existing.stake_amount)
    on conflict (match_id, telegram_user_id, event_type) do nothing;
    update public.novara_ludo_matches
      set status = 'cancelled', cancel_reason = 'queue_timeout', updated_at = now()
      where id = v_existing.id;
    v_existing := null;
  elsif found then
    if v_existing.status = 'active' then
      return jsonb_build_object('ok', true, 'matchId', v_existing.id,
        'status', v_existing.status, 'stake', v_existing.stake_amount,
        'code', 'existing_match');
    end if;
    return jsonb_build_object('ok', true, 'matchId', v_existing.id,
      'status', v_existing.status, 'stake', v_existing.stake_amount,
      'code', case when v_existing.stake_amount = p_stake
        then 'already_queued' else 'cancel_existing_queue_first' end);
  end if;

  select
    coalesce((select sum(amount) from public.novara_token_ledger
      where beneficiary_user_id = p_telegram_user_id), 0) +
    coalesce((select sum(delta) from public.novara_ludo_wallet_ledger
      where telegram_user_id = p_telegram_user_id), 0)
    into v_balance;

  if v_balance < p_stake then
    return jsonb_build_object('ok', false, 'code', 'insufficient_balance',
      'balance', v_balance, 'required', p_stake);
  end if;

  select m.* into v_match
  from public.novara_ludo_matches m
  join public.novara_players p on p.telegram_user_id = m.player_one_id and p.status = 'active'
  join public.novara_telegram_account_bindings b
    on b.telegram_user_id = m.player_one_id and b.revoked_at is null
  where m.status = 'waiting'
    and m.player_two_id is null
    and m.stake_amount = p_stake
    and m.player_one_id <> p_telegram_user_id
    and m.expires_at > now()
  order by m.created_at
  limit 1
  for update of m skip locked;

  if found then
    insert into public.novara_ludo_wallet_ledger
      (match_id, telegram_user_id, event_type, delta)
    values (v_match.id, p_telegram_user_id, 'entry_fee', -p_stake);

    v_state := jsonb_build_object(
      'red', jsonb_build_object('progress', jsonb_build_array(-1, -1, -1, -1)),
      'blue', jsonb_build_object('progress', jsonb_build_array(-1, -1, -1, -1)),
      'turn', 'red',
      'dice', null,
      'legal', jsonb_build_array()
    );
    update public.novara_ludo_matches
      set player_two_id = p_telegram_user_id,
          status = 'active',
          board_state = v_state,
          current_turn_user_id = player_one_id,
          expires_at = null,
          started_at = now(),
          updated_at = now()
      where id = v_match.id;
    return jsonb_build_object('ok', true, 'matchId', v_match.id,
      'status', 'active', 'stake', p_stake, 'code', 'match_found');
  end if;

  insert into public.novara_ludo_matches
    (stake_amount, player_one_id, status, board_state, expires_at)
  values (
    p_stake, p_telegram_user_id, 'waiting',
    jsonb_build_object(
      'red', jsonb_build_object('progress', jsonb_build_array(-1, -1, -1, -1)),
      'blue', null,
      'turn', 'red',
      'dice', null,
      'legal', jsonb_build_array()
    ),
    now() + interval '5 minutes'
  )
  returning id into v_match_id;

  insert into public.novara_ludo_wallet_ledger
    (match_id, telegram_user_id, event_type, delta)
  values (v_match_id, p_telegram_user_id, 'entry_fee', -p_stake);

  return jsonb_build_object('ok', true, 'matchId', v_match_id,
    'status', 'waiting', 'stake', p_stake, 'code', 'waiting_for_opponent');
end;
$$;


notify pgrst, 'reload schema';
commit;
