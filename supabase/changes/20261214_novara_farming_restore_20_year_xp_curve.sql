-- Restore the approved 20-year XP progression curve on Staging and future environments.
-- Total XP to reach level 100: 182,457; at the 25 XP/day cap: 7,299 days (~19.98 years).
begin;

create or replace function public.novara_farm_xp_required(p_current_level integer)
returns bigint
language sql immutable strict
set search_path=''
as $$
  select case
    when p_current_level between 1 and 99
      then ceil(1192.5 + 13 * p_current_level)::bigint
    else null
  end;
$$;

-- Keep level calculation centralized on the canonical requirement function.
create or replace function public.novara_farm_level_from_xp(p_total_xp bigint)
returns integer
language plpgsql immutable strict
set search_path=''
as $$
declare
  v_level integer := 1;
  v_remaining bigint := greatest(0, p_total_xp);
  v_need bigint;
begin
  while v_level < 100 loop
    v_need := public.novara_farm_xp_required(v_level);
    exit when v_remaining < v_need;
    v_remaining := v_remaining - v_need;
    v_level := v_level + 1;
  end loop;
  return v_level;
end;
$$;

revoke all on function public.novara_farm_xp_required(integer) from public, anon, authenticated;
revoke all on function public.novara_farm_level_from_xp(bigint) from public, anon, authenticated;
grant execute on function public.novara_farm_xp_required(integer) to service_role;
grant execute on function public.novara_farm_level_from_xp(bigint) to service_role;

commit;
