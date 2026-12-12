-- Serialize referral-graph writes and enforce six-level depth on first-time bot links.
-- The same global graph lock is taken before each player's account lock in both RPCs.
begin;

create or replace function public.novara_bind_telegram_account(
  p_telegram_user_id bigint,
  p_referral_code text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_player_status text;
  v_existing boolean;
  v_bound bigint;
  v_new_rows integer := 0;
  v_code text;
  v_inviter bigint;
  v_ancestor_depth integer := 0;
  v_referral_status text := 'none';
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0 then
    return jsonb_build_object('ok', false, 'code', 'invalid_telegram_account');
  end if;

  if nullif(trim(coalesce(p_referral_code, '')), '') is not null then
    perform pg_catalog.pg_advisory_xact_lock(734192821, 1);
  end if;
  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);

  insert into public.novara_players (telegram_user_id)
  values (p_telegram_user_id)
  on conflict (telegram_user_id) do nothing;
  get diagnostics v_new_rows = row_count;

  select status into v_player_status
  from public.novara_players
  where telegram_user_id = p_telegram_user_id;

  if v_player_status is distinct from 'active' then
    return jsonb_build_object('ok', false, 'code', 'account_review');
  end if;

  select exists (
    select 1 from public.novara_telegram_account_bindings
    where telegram_user_id = p_telegram_user_id and revoked_at is null
  ) into v_existing;

  insert into public.novara_telegram_account_bindings (telegram_user_id)
  values (p_telegram_user_id)
  on conflict (telegram_user_id) do update
    set last_verified_at = now()
    where public.novara_telegram_account_bindings.revoked_at is null
  returning telegram_user_id into v_bound;

  if v_bound is null then
    return jsonb_build_object('ok', false, 'code', 'account_binding_revoked');
  end if;

  insert into public.novara_referral_codes (telegram_user_id, referral_code)
  values (p_telegram_user_id, lower(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16)))
  on conflict (telegram_user_id) do nothing;

  -- Referral attribution is accepted only once, at first player creation.
  -- Existing players cannot attach or replace an inviter by reopening a referral URL.
  if v_new_rows = 1 and nullif(trim(coalesce(p_referral_code, '')), '') is not null then
    v_code := lower(trim(p_referral_code));
    if left(v_code, 4) = 'ref_' then
      v_code := substr(v_code, 5);
    end if;

    if v_code !~ '^[a-f0-9]{16}$' then
      v_referral_status := 'invalid_code';
    else
      select c.telegram_user_id into v_inviter
      from public.novara_referral_codes c
      join public.novara_players p on p.telegram_user_id = c.telegram_user_id
      join public.novara_telegram_account_bindings b
        on b.telegram_user_id = c.telegram_user_id and b.revoked_at is null
      where c.referral_code = v_code and p.status = 'active';

      if v_inviter is null then
        v_referral_status := 'unknown_or_inactive_code';
      elsif v_inviter = p_telegram_user_id then
        v_referral_status := 'self_referral_rejected';
      else
        with recursive ancestors(user_id, depth, path) as (
          select r.inviter_user_id, 1, array[v_inviter, r.inviter_user_id]::bigint[]
          from public.novara_referrals r
          where r.referred_user_id = v_inviter
          union all
          select r.inviter_user_id, a.depth + 1, a.path || r.inviter_user_id
          from ancestors a
          join public.novara_referrals r on r.referred_user_id = a.user_id
          where a.depth < 7 and not (r.inviter_user_id = any(a.path))
        )
        select coalesce(max(depth), 0) into v_ancestor_depth from ancestors;

        if v_ancestor_depth >= 6 then
          v_referral_status := 'referral_depth_exceeded';
        else
          insert into public.novara_referrals
            (referred_user_id, inviter_user_id, referral_code)
          values (p_telegram_user_id, v_inviter, v_code)
          on conflict (referred_user_id) do nothing;
          if found then
            v_referral_status := 'linked';
          else
            v_referral_status := 'already_attributed';
          end if;
        end if;
      end if;
    end if;
  elsif v_new_rows = 0 and nullif(trim(coalesce(p_referral_code, '')), '') is not null then
    v_referral_status := 'existing_account_not_reassigned';
  end if;

  update public.novara_players set last_seen_at = now()
  where telegram_user_id = p_telegram_user_id;

  select referral_code into v_code
  from public.novara_referral_codes
  where telegram_user_id = p_telegram_user_id;

  return jsonb_build_object(
    'ok', true,
    'bound', true,
    'existing', v_existing,
    'referralCode', v_code,
    'referralStatus', v_referral_status
  );
end;
$$;

create or replace function public.novara_apply_referral_code(
  p_telegram_user_id bigint,
  p_referral_code text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_name text;
  v_age smallint;
  v_attested_at timestamptz;
  v_code text;
  v_inviter bigint;
  v_existing_inviter bigint;
  v_descendant_depth integer := 0;
  v_ancestor_depth integer := 0;
  v_cycle boolean := false;
  v_inserted integer := 0;
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0 then
    return jsonb_build_object('ok', false, 'code', 'invalid_telegram_account');
  end if;

  v_code := pg_catalog.lower(pg_catalog.btrim(coalesce(p_referral_code, '')));
  if pg_catalog.left(v_code, 4) = 'ref_' then
    v_code := pg_catalog.substr(v_code, 5);
  end if;
  if v_code !~ '^[a-f0-9]{16}$' then
    return jsonb_build_object('ok', false, 'code', 'invalid_referral_code',
      'error', 'Enter a valid NOVARA referral code.');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(734192821, 1);
  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  select status, display_name, declared_age_years, age_attested_at
    into v_status, v_name, v_age, v_attested_at
  from public.novara_players
  where telegram_user_id = p_telegram_user_id
  for update;

  if v_status is distinct from 'active' then
    return jsonb_build_object('ok', false, 'code', 'account_review');
  end if;
  if v_name is null or v_age not between 18 and 120 or v_attested_at is null then
    return jsonb_build_object('ok', false, 'code', 'profile_required');
  end if;
  if not exists (
    select 1 from public.novara_telegram_account_bindings
    where telegram_user_id = p_telegram_user_id and revoked_at is null
  ) then
    return jsonb_build_object('ok', false, 'code', 'account_binding_required');
  end if;

  select inviter_user_id into v_existing_inviter
  from public.novara_referrals where referred_user_id = p_telegram_user_id;
  if v_existing_inviter is not null then
    return jsonb_build_object('ok', true, 'referralStatus', 'already_attributed',
      'hasInviter', true, 'canAddReferralCode', false);
  end if;

  select c.telegram_user_id into v_inviter
  from public.novara_referral_codes c
  join public.novara_players p on p.telegram_user_id = c.telegram_user_id
  join public.novara_telegram_account_bindings b
    on b.telegram_user_id = c.telegram_user_id and b.revoked_at is null
  where c.referral_code = v_code and p.status = 'active'
  for share of p, b;

  if v_inviter is null then
    return jsonb_build_object('ok', false, 'code', 'unknown_or_inactive_code',
      'error', 'This referral code is invalid or inactive.');
  end if;
  if v_inviter = p_telegram_user_id then
    return jsonb_build_object('ok', false, 'code', 'self_referral_rejected',
      'error', 'You cannot use your own referral code.');
  end if;

  with recursive descendants(user_id, depth, path) as (
    select r.referred_user_id, 1,
      array[p_telegram_user_id, r.referred_user_id]::bigint[]
    from public.novara_referrals r
    where r.inviter_user_id = p_telegram_user_id
    union all
    select r.referred_user_id, d.depth + 1, d.path || r.referred_user_id
    from descendants d
    join public.novara_referrals r on r.inviter_user_id = d.user_id
    where d.depth < 7 and not (r.referred_user_id = any(d.path))
  )
  select coalesce(max(depth), 0), coalesce(bool_or(user_id = v_inviter), false)
    into v_descendant_depth, v_cycle
  from descendants;

  if v_cycle then
    return jsonb_build_object('ok', false, 'code', 'referral_cycle_rejected',
      'error', 'This referral would create a circular network and cannot be used.');
  end if;

  with recursive ancestors(user_id, depth, path) as (
    select r.inviter_user_id, 1, array[v_inviter, r.inviter_user_id]::bigint[]
    from public.novara_referrals r
    where r.referred_user_id = v_inviter
    union all
    select r.inviter_user_id, a.depth + 1, a.path || r.inviter_user_id
    from ancestors a
    join public.novara_referrals r on r.referred_user_id = a.user_id
    where a.depth < 7 and not (r.inviter_user_id = any(a.path))
  )
  select coalesce(max(depth), 0) into v_ancestor_depth from ancestors;

  if v_ancestor_depth + 1 + v_descendant_depth > 6 then
    return jsonb_build_object('ok', false, 'code', 'referral_depth_exceeded',
      'error', 'This code would exceed the six-level network limit.');
  end if;

  insert into public.novara_referrals (referred_user_id, inviter_user_id, referral_code)
  values (p_telegram_user_id, v_inviter, v_code)
  on conflict (referred_user_id) do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted = 1 then
    return jsonb_build_object('ok', true, 'referralStatus', 'linked',
      'hasInviter', true, 'canAddReferralCode', false);
  end if;
  return jsonb_build_object('ok', true, 'referralStatus', 'already_attributed',
    'hasInviter', true, 'canAddReferralCode', false);
end;
$$;

revoke all on function public.novara_bind_telegram_account(bigint,text) from public, anon, authenticated;
revoke all on function public.novara_apply_referral_code(bigint,text) from public, anon, authenticated;
grant execute on function public.novara_bind_telegram_account(bigint,text) to service_role;
grant execute on function public.novara_apply_referral_code(bigint,text) to service_role;

notify pgrst, 'reload schema';
commit;
