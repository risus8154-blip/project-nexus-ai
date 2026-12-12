-- NOVARA 1v1 Ludo Arena.
-- Uses only existing non-transferable, non-redeemable in-game points.
-- Entry choices are fixed at 1 / 3 / 5; 90% of the pot goes to the winner
-- and 10% is returned to the existing 3B game pool.
begin;

create table if not exists public.novara_ludo_matches (
  id uuid primary key default gen_random_uuid(),
  stake_amount numeric(24,8) not null check (stake_amount in (1, 3, 5)),
  player_one_id bigint not null references public.novara_players(telegram_user_id) on delete restrict,
  player_two_id bigint references public.novara_players(telegram_user_id) on delete restrict,
  status text not null default 'waiting'
    check (status in ('waiting', 'active', 'completed', 'cancelled')),
  board_state jsonb not null default '{}'::jsonb,
  current_turn_user_id bigint references public.novara_players(telegram_user_id) on delete restrict,
  winner_user_id bigint references public.novara_players(telegram_user_id) on delete restrict,
  prize_amount numeric(24,8) not null default 0 check (prize_amount >= 0),
  pool_cut numeric(24,8) not null default 0 check (pool_cut >= 0),
  cancel_reason text,
  last_action_id uuid,
  expires_at timestamptz not null default (now() + interval '5 minutes'),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint novara_ludo_two_different_players
    check (player_two_id is null or player_two_id <> player_one_id),
  constraint novara_ludo_winner_is_player
    check (winner_user_id is null or winner_user_id in (player_one_id, player_two_id))
);
create index if not exists novara_ludo_waiting_queue_idx
  on public.novara_ludo_matches (stake_amount, created_at)
  where status = 'waiting' and player_two_id is null;
create index if not exists novara_ludo_player_history_idx
  on public.novara_ludo_matches (player_one_id, player_two_id, created_at desc);

create table if not exists public.novara_ludo_wallet_ledger (
  id bigint generated always as identity primary key,
  match_id uuid not null references public.novara_ludo_matches(id) on delete restrict,
  telegram_user_id bigint not null references public.novara_players(telegram_user_id) on delete restrict,
  event_type text not null check (event_type in ('entry_fee', 'winner_prize', 'refund')),
  delta numeric(24,8) not null check (delta <> 0),
  created_at timestamptz not null default now(),
  constraint novara_ludo_wallet_event_unique unique (match_id, telegram_user_id, event_type)
);
create index if not exists novara_ludo_wallet_player_idx
  on public.novara_ludo_wallet_ledger (telegram_user_id, created_at desc);

alter table public.novara_ludo_matches enable row level security;
alter table public.novara_ludo_wallet_ledger enable row level security;
revoke all on table public.novara_ludo_matches from public, anon, authenticated;
revoke all on table public.novara_ludo_wallet_ledger from public, anon, authenticated;
grant all on table public.novara_ludo_matches to service_role;
grant all on table public.novara_ludo_wallet_ledger to service_role;
grant usage, select on sequence public.novara_ludo_wallet_ledger_id_seq to service_role;

create or replace function public.novara_ludo_wallet_adjustment(
  p_telegram_user_id bigint
) returns numeric
language sql
security definer
set search_path = ''
as $$
  select coalesce(sum(delta), 0)::numeric(24,8)
  from public.novara_ludo_wallet_ledger
  where telegram_user_id = p_telegram_user_id;
$$;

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
  if p_stake not in (1, 3, 5) then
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
  if v_name is null or v_age not between 18 and 120 then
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

create or replace function public.novara_ludo_get_state(
  p_telegram_user_id bigint,
  p_match_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match public.novara_ludo_matches%rowtype;
  v_state jsonb;
  v_my_color text;
  v_other_color text;
  v_opponent_id bigint;
  v_current_turn_id bigint;
  v_you_name text;
  v_opponent_name text;
begin
  select * into v_match
  from public.novara_ludo_matches
  where id = p_match_id
    and (player_one_id = p_telegram_user_id or player_two_id = p_telegram_user_id)
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'match_not_found');
  end if;

  if v_match.status = 'waiting' and v_match.expires_at <= now() then
    insert into public.novara_ludo_wallet_ledger
      (match_id, telegram_user_id, event_type, delta)
    values (v_match.id, v_match.player_one_id, 'refund', v_match.stake_amount)
    on conflict (match_id, telegram_user_id, event_type) do nothing;
    update public.novara_ludo_matches
      set status = 'cancelled', cancel_reason = 'queue_timeout', updated_at = now()
      where id = v_match.id;
    v_match.status := 'cancelled';
  end if;

  v_my_color := case when p_telegram_user_id = v_match.player_one_id then 'red' else 'blue' end;
  v_other_color := case when v_my_color = 'red' then 'blue' else 'red' end;
  v_opponent_id := case when v_my_color = 'red' then v_match.player_two_id else v_match.player_one_id end;

  select coalesce(display_name, 'Player') into v_you_name
  from public.novara_players where telegram_user_id = p_telegram_user_id;
  if v_opponent_id is null then
    v_opponent_name := 'Waiting for opponent';
  else
    select coalesce(display_name, 'Opponent') into v_opponent_name
    from public.novara_players where telegram_user_id = v_opponent_id;
  end if;

  v_state := v_match.board_state;
  if v_state ? 'turn' then
    v_current_turn_id := case when v_state->>'turn' = 'red'
      then v_match.player_one_id else v_match.player_two_id end;
  end if;

  return jsonb_build_object(
    'ok', true,
    'matchId', v_match.id,
    'status', v_match.status,
    'stake', v_match.stake_amount,
    'prize', v_match.prize_amount,
    'poolCut', v_match.pool_cut,
    'youName', v_you_name,
    'opponentName', v_opponent_name,
    'myColor', v_my_color,
    'yourPieces', coalesce(v_state->v_my_color->'progress', jsonb_build_array(-1, -1, -1, -1)),
    'opponentPieces', coalesce(v_state->v_other_color->'progress', jsonb_build_array(-1, -1, -1, -1)),
    'currentTurnColor', v_state->>'turn',
    'isYourTurn', (v_current_turn_id = p_telegram_user_id and v_match.status = 'active'),
    'dice', v_state->'dice',
    'legalTokenIndices', coalesce(v_state->'legal', jsonb_build_array()),
    'winnerIsYou', (v_match.winner_user_id = p_telegram_user_id),
    'cancelReason', v_match.cancel_reason,
    'expiresAt', v_match.expires_at
  );
end;
$$;

create or replace function public.novara_ludo_cancel_waiting(
  p_telegram_user_id bigint,
  p_match_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match public.novara_ludo_matches%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  select * into v_match
  from public.novara_ludo_matches
  where id = p_match_id and player_one_id = p_telegram_user_id
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'match_not_found');
  end if;
  if v_match.status <> 'waiting' then
    return jsonb_build_object('ok', false, 'code', 'match_not_waiting');
  end if;

  insert into public.novara_ludo_wallet_ledger
    (match_id, telegram_user_id, event_type, delta)
  values (v_match.id, p_telegram_user_id, 'refund', v_match.stake_amount)
  on conflict (match_id, telegram_user_id, event_type) do nothing;
  update public.novara_ludo_matches
    set status = 'cancelled', cancel_reason = 'cancelled_by_player', updated_at = now()
    where id = v_match.id;
  return jsonb_build_object('ok', true, 'status', 'cancelled', 'refunded', v_match.stake_amount);
end;
$$;

create or replace function public.novara_ludo_roll(
  p_telegram_user_id bigint,
  p_match_id uuid,
  p_roll smallint,
  p_action_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match public.novara_ludo_matches%rowtype;
  v_state jsonb;
  v_color text;
  v_progress integer[];
  v_legal integer[] := array[]::integer[];
  v_i integer;
  v_current_turn_id bigint;
begin
  if p_roll not between 1 and 6 or p_action_id is null then
    return jsonb_build_object('ok', false, 'code', 'invalid_roll');
  end if;
  select * into v_match from public.novara_ludo_matches
  where id = p_match_id and (player_one_id = p_telegram_user_id or player_two_id = p_telegram_user_id)
  for update;
  if not found or v_match.status <> 'active' then
    return jsonb_build_object('ok', false, 'code', 'match_not_active');
  end if;

  if v_match.last_action_id = p_action_id then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  v_state := v_match.board_state;
  v_color := v_state->>'turn';
  v_current_turn_id := case when v_color = 'red'
    then v_match.player_one_id else v_match.player_two_id end;
  if v_current_turn_id <> p_telegram_user_id then
    return jsonb_build_object('ok', false, 'code', 'not_your_turn');
  end if;
  if v_state->'dice' is not null and v_state->'dice' <> 'null'::jsonb then
    return jsonb_build_object('ok', false, 'code', 'move_required');
  end if;

  select array_agg(value::integer order by ordinality)
    into v_progress
  from jsonb_array_elements_text(v_state->v_color->'progress')
    with ordinality as t(value, ordinality);

  for v_i in 1..4 loop
    if v_progress[v_i] = -1 then
      if p_roll = 6 then v_legal := array_append(v_legal, v_i - 1); end if;
    elsif v_progress[v_i] + p_roll <= 57 then
      v_legal := array_append(v_legal, v_i - 1);
    end if;
  end loop;

  if cardinality(v_legal) = 0 then
    v_state := jsonb_set(v_state, '{turn}',
      to_jsonb(case when v_color = 'red' then 'blue' else 'red' end), false);
    v_state := jsonb_set(v_state, '{dice}', 'null'::jsonb, false);
    v_state := jsonb_set(v_state, '{legal}', '[]'::jsonb, false);
    update public.novara_ludo_matches
      set board_state = v_state, current_turn_user_id = case
        when v_color = 'red' then player_two_id else player_one_id end,
        last_action_id = p_action_id, updated_at = now()
      where id = p_match_id;
    return jsonb_build_object('ok', true, 'noLegalMove', true, 'nextTurn', true);
  end if;

  v_state := jsonb_set(v_state, '{dice}', to_jsonb(p_roll), false);
  v_state := jsonb_set(v_state, '{legal}', to_jsonb(v_legal), false);
  update public.novara_ludo_matches
    set board_state = v_state, last_action_id = p_action_id, updated_at = now()
    where id = p_match_id;
  return jsonb_build_object('ok', true, 'dice', p_roll, 'legalTokenIndices', to_jsonb(v_legal));
end;
$$;

create or replace function public.novara_ludo_move(
  p_telegram_user_id bigint,
  p_match_id uuid,
  p_token_index smallint,
  p_action_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match public.novara_ludo_matches%rowtype;
  v_state jsonb;
  v_color text;
  v_other_color text;
  v_progress integer[];
  v_other_progress integer[];
  v_dice integer;
  v_new_position integer;
  v_global_position integer;
  v_start_offset integer;
  v_other_offset integer;
  v_i integer;
  v_legal integer[];
  v_won boolean := false;
  v_prize numeric(24,8);
  v_cut numeric(24,8);
  v_current_turn_id bigint;
  v_safe integer[] := array[0, 8, 13, 21, 26, 34, 39, 47];
begin
  if p_token_index not between 0 and 3 or p_action_id is null then
    return jsonb_build_object('ok', false, 'code', 'invalid_move');
  end if;
  select * into v_match from public.novara_ludo_matches
  where id = p_match_id and (player_one_id = p_telegram_user_id or player_two_id = p_telegram_user_id)
  for update;
  if not found or v_match.status <> 'active' then
    return jsonb_build_object('ok', false, 'code', 'match_not_active');
  end if;

  if v_match.last_action_id = p_action_id then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  v_state := v_match.board_state;
  v_color := v_state->>'turn';
  v_other_color := case when v_color = 'red' then 'blue' else 'red' end;
  v_current_turn_id := case when v_color = 'red'
    then v_match.player_one_id else v_match.player_two_id end;
  if v_current_turn_id <> p_telegram_user_id then
    return jsonb_build_object('ok', false, 'code', 'not_your_turn');
  end if;
  if v_state->'dice' is null or v_state->'dice' = 'null'::jsonb then
    return jsonb_build_object('ok', false, 'code', 'roll_required');
  end if;

  select array_agg(value::integer order by ordinality)
    into v_progress
  from jsonb_array_elements_text(v_state->v_color->'progress')
    with ordinality as t(value, ordinality);
  select array_agg(value::integer order by ordinality)
    into v_legal
  from jsonb_array_elements_text(v_state->'legal')
    with ordinality as t(value, ordinality);
  if not (p_token_index = any(v_legal)) then
    return jsonb_build_object('ok', false, 'code', 'token_not_legal');
  end if;

  v_dice := (v_state->>'dice')::integer;
  v_new_position := case when v_progress[p_token_index + 1] = -1
    then 0 else v_progress[p_token_index + 1] + v_dice end;
  if v_new_position > 57 then
    return jsonb_build_object('ok', false, 'code', 'invalid_move');
  end if;
  v_progress[p_token_index + 1] := v_new_position;
  v_state := jsonb_set(v_state, array[v_color, 'progress'], to_jsonb(v_progress), false);

  -- Two-player Ludo uses opposite start squares. Safe squares cannot be captured.
  v_start_offset := case when v_color = 'red' then 0 else 26 end;
  v_other_offset := case when v_other_color = 'red' then 0 else 26 end;
  if v_new_position between 0 and 51 then
    v_global_position := (v_start_offset + v_new_position) % 52;
    if not (v_global_position = any(v_safe)) then
      select array_agg(value::integer order by ordinality)
        into v_other_progress
      from jsonb_array_elements_text(v_state->v_other_color->'progress')
        with ordinality as t(value, ordinality);
      for v_i in 1..4 loop
        if v_other_progress[v_i] between 0 and 51 and
          ((v_other_offset + v_other_progress[v_i]) % 52) = v_global_position then
          v_other_progress[v_i] := -1;
        end if;
      end loop;
      v_state := jsonb_set(v_state, array[v_other_color, 'progress'],
        to_jsonb(v_other_progress), false);
    end if;
  end if;

  select coalesce(bool_and(value::integer = 57), false) into v_won
  from jsonb_array_elements_text(v_state->v_color->'progress') as t(value);

  if v_won then
    v_prize := round(v_match.stake_amount * 2 * 0.90, 8);
    v_cut := round(v_match.stake_amount * 2 * 0.10, 8);
    insert into public.novara_ludo_wallet_ledger
      (match_id, telegram_user_id, event_type, delta)
    values (p_match_id, p_telegram_user_id, 'winner_prize', v_prize)
    on conflict (match_id, telegram_user_id, event_type) do nothing;

    update public.novara_game_economy
      set pool_used = pool_used - v_cut, updated_at = now()
      where id = 1 and pool_used >= v_cut;
    if not found then
      raise exception 'NOVARA game pool cannot accept this Ludo pool cut.';
    end if;

    v_state := jsonb_set(v_state, '{dice}', 'null'::jsonb, false);
    v_state := jsonb_set(v_state, '{legal}', '[]'::jsonb, false);
    update public.novara_ludo_matches
      set board_state = v_state, status = 'completed',
          winner_user_id = p_telegram_user_id,
          current_turn_user_id = p_telegram_user_id,
          prize_amount = v_prize, pool_cut = v_cut,
          last_action_id = p_action_id,
          completed_at = now(), updated_at = now()
      where id = p_match_id;
    return jsonb_build_object('ok', true, 'status', 'completed',
      'winner', true, 'prize', v_prize, 'poolCut', v_cut);
  end if;

  if v_dice = 6 then
    v_state := jsonb_set(v_state, '{turn}', to_jsonb(v_color), false);
    v_current_turn_id := p_telegram_user_id;
  else
    v_state := jsonb_set(v_state, '{turn}',
      to_jsonb(case when v_color = 'red' then 'blue' else 'red' end), false);
    v_current_turn_id := case when v_color = 'red'
      then v_match.player_two_id else v_match.player_one_id end;
  end if;
  v_state := jsonb_set(v_state, '{dice}', 'null'::jsonb, false);
  v_state := jsonb_set(v_state, '{legal}', '[]'::jsonb, false);

  update public.novara_ludo_matches
    set board_state = v_state, current_turn_user_id = v_current_turn_id,
        last_action_id = p_action_id, updated_at = now()
    where id = p_match_id;
  return jsonb_build_object('ok', true, 'status', 'active', 'extraTurn', v_dice = 6);
end;
$$;

revoke all on function public.novara_ludo_wallet_adjustment(bigint) from public, anon, authenticated;
revoke all on function public.novara_ludo_queue(bigint, numeric) from public, anon, authenticated;
revoke all on function public.novara_ludo_get_state(bigint, uuid) from public, anon, authenticated;
revoke all on function public.novara_ludo_cancel_waiting(bigint, uuid) from public, anon, authenticated;
revoke all on function public.novara_ludo_roll(bigint, uuid, smallint, uuid) from public, anon, authenticated;
revoke all on function public.novara_ludo_move(bigint, uuid, smallint, uuid) from public, anon, authenticated;
grant execute on function public.novara_ludo_wallet_adjustment(bigint) to service_role;
grant execute on function public.novara_ludo_queue(bigint, numeric) to service_role;
grant execute on function public.novara_ludo_get_state(bigint, uuid) to service_role;
grant execute on function public.novara_ludo_cancel_waiting(bigint, uuid) to service_role;
grant execute on function public.novara_ludo_roll(bigint, uuid, smallint, uuid) to service_role;
grant execute on function public.novara_ludo_move(bigint, uuid, smallint, uuid) to service_role;

notify pgrst, 'reload schema';
commit;
