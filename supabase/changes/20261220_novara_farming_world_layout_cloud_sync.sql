begin;

-- Store only cosmetic Infinity World prop positions for the authenticated Telegram player.
-- No wallet, mining, crop, inventory, or reward state is touched.
create table if not exists public.novara_farm_world_layouts (
  telegram_user_id bigint primary key references public.novara_farms(telegram_user_id) on delete restrict,
  layout jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default clock_timestamp(),
  constraint novara_farm_world_layouts_object_check check (jsonb_typeof(layout) = 'object')
);

alter table public.novara_farm_world_layouts enable row level security;
revoke all on public.novara_farm_world_layouts from public, anon, authenticated;
revoke all on public.novara_farm_world_layouts from service_role;
grant select, insert, update, delete on public.novara_farm_world_layouts to service_role;

create or replace function public.novara_farm_world_layout_get(p_telegram_user_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $layout_get$
declare
  v_layout jsonb;
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0 or not exists (
    select 1
    from public.novara_players p
    join public.novara_telegram_account_bindings b using (telegram_user_id)
    where p.telegram_user_id = p_telegram_user_id
      and p.status = 'active'
      and p.declared_age_years between 18 and 120
      and p.age_attested_at is not null
      and b.revoked_at is null
  ) then
    return jsonb_build_object('ok', false, 'code', 'player_not_eligible');
  end if;

  select l.layout into v_layout
  from public.novara_farm_world_layouts l
  where l.telegram_user_id = p_telegram_user_id;

  return jsonb_build_object('ok', true, 'layout', coalesce(v_layout, '{}'::jsonb));
end;
$layout_get$;

create or replace function public.novara_farm_world_layout_save(
  p_telegram_user_id bigint,
  p_layout jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $layout_save$
declare
  v_item record;
  v_allowed boolean;
  v_count integer;
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0 or jsonb_typeof(p_layout) <> 'object' then
    return jsonb_build_object('ok', false, 'code', 'invalid_world_layout');
  end if;

  if not exists (
    select 1
    from public.novara_players p
    join public.novara_telegram_account_bindings b using (telegram_user_id)
    where p.telegram_user_id = p_telegram_user_id
      and p.status = 'active'
      and p.declared_age_years between 18 and 120
      and p.age_attested_at is not null
      and b.revoked_at is null
  ) then
    return jsonb_build_object('ok', false, 'code', 'player_not_eligible');
  end if;

  select count(*) into v_count from jsonb_each(p_layout);
  if v_count > 64 then
    return jsonb_build_object('ok', false, 'code', 'world_layout_too_large');
  end if;

  for v_item in select key, value from jsonb_each(p_layout)
  loop
    v_allowed :=
      v_item.key = 'Farmhouse'
      or v_item.key = 'Crop bed'
      or v_item.key ~ '^(Tree|Bush|Rock|Flower|Feed station) [1-9][0-9]?$';
    if not v_allowed
      or jsonb_typeof(v_item.value) <> 'object'
      or jsonb_object_length(v_item.value) <> 3
      or not (v_item.value ?& array['x','z','rotationY'])
      or jsonb_typeof(v_item.value->'x') <> 'number'
      or jsonb_typeof(v_item.value->'z') <> 'number'
      or jsonb_typeof(v_item.value->'rotationY') <> 'number'
      or (v_item.value->>'x')::numeric < -8.2
      or (v_item.value->>'x')::numeric > 8.2
      or (v_item.value->>'z')::numeric < -6.2
      or (v_item.value->>'z')::numeric > 6.2
      or abs((v_item.value->>'rotationY')::numeric) > 100000 then
      return jsonb_build_object('ok', false, 'code', 'invalid_world_layout_item');
    end if;
  end loop;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  insert into public.novara_farm_world_layouts (telegram_user_id, layout, updated_at)
  values (p_telegram_user_id, p_layout, clock_timestamp())
  on conflict (telegram_user_id) do update
    set layout = excluded.layout,
        updated_at = excluded.updated_at;

  return jsonb_build_object('ok', true, 'layout', p_layout);
end;
$layout_save$;

revoke all on function public.novara_farm_world_layout_get(bigint) from public, anon, authenticated;
revoke all on function public.novara_farm_world_layout_save(bigint, jsonb) from public, anon, authenticated;
grant execute on function public.novara_farm_world_layout_get(bigint) to service_role;
grant execute on function public.novara_farm_world_layout_save(bigint, jsonb) to service_role;

commit;
