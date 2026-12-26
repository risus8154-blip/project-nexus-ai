-- NOVARA account-bound cosmetic avatar persistence.
-- Stores only allow-listed appearance parameters; no photos, frames, landmarks or biometrics.
begin;

create table if not exists public.novara_player_avatars (
  telegram_user_id bigint primary key
    references public.novara_players(telegram_user_id) on delete restrict,
  appearance jsonb not null,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint novara_player_avatars_object_check check (jsonb_typeof(appearance) = 'object')
);

alter table public.novara_player_avatars enable row level security;
revoke all on public.novara_player_avatars from public, anon, authenticated, service_role;

create or replace function public.novara_player_avatar_get(p_telegram_user_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $avatar_get$
declare
  v_appearance jsonb;
  v_version integer;
  v_default jsonb := jsonb_build_object(
    'schemaVersion', 2,
    'faceWidth', 50, 'jaw', 48, 'eyeScale', 50, 'eyeSpacing', 50, 'eyeShape', 50, 'browShape', 50,
    'nose', 50, 'noseWidth', 50, 'mouthWidth', 50, 'lipFullness', 50, 'earSize', 50,
    'bodyHeight', 50, 'bodyBuild', 50, 'shoulderWidth', 50, 'torsoLength', 50, 'legLength', 50,
    'skin', '#b97855', 'hair', '#493027', 'hairStyle', 'short',
    'browStyle', 'soft', 'facialHair', 'none', 'outfitStyle', 'traveler',
    'outfitColor', '#355c78', 'accessory', 'none'
  );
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

  select a.appearance, a.version
    into v_appearance, v_version
  from public.novara_player_avatars a
  where a.telegram_user_id = p_telegram_user_id;

  return jsonb_build_object(
    'ok', true,
    'appearance', coalesce(v_appearance, v_default),
    'version', coalesce(v_version, 0)
  );
end;
$avatar_get$;

create or replace function public.novara_player_avatar_save(
  p_telegram_user_id bigint,
  p_appearance jsonb,
  p_expected_version integer
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $avatar_save$
declare
  v_current_version integer := 0;
  v_current_appearance jsonb;
  v_default jsonb := jsonb_build_object(
    'schemaVersion', 2,
    'faceWidth', 50, 'jaw', 48, 'eyeScale', 50, 'eyeSpacing', 50, 'eyeShape', 50, 'browShape', 50,
    'nose', 50, 'noseWidth', 50, 'mouthWidth', 50, 'lipFullness', 50, 'earSize', 50,
    'bodyHeight', 50, 'bodyBuild', 50, 'shoulderWidth', 50, 'torsoLength', 50, 'legLength', 50,
    'skin', '#b97855', 'hair', '#493027', 'hairStyle', 'short',
    'browStyle', 'soft', 'facialHair', 'none', 'outfitStyle', 'traveler',
    'outfitColor', '#355c78', 'accessory', 'none'
  );
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0
    or p_expected_version is null or p_expected_version < 0
    or p_appearance is null
    or jsonb_typeof(p_appearance) is distinct from 'object'
    or not (p_appearance ?& array[
      'schemaVersion','faceWidth','jaw','eyeScale','eyeSpacing','eyeShape','browShape','nose','noseWidth','mouthWidth','lipFullness','earSize','bodyHeight','bodyBuild','shoulderWidth','torsoLength','legLength','skin','hair','hairStyle','browStyle','facialHair','outfitStyle','outfitColor','accessory'
    ])
    or (p_appearance - array[
      'schemaVersion','faceWidth','jaw','eyeScale','eyeSpacing','eyeShape','browShape','nose','noseWidth','mouthWidth','lipFullness','earSize','bodyHeight','bodyBuild','shoulderWidth','torsoLength','legLength','skin','hair','hairStyle','browStyle','facialHair','outfitStyle','outfitColor','accessory'
    ]::text[]) <> '{}'::jsonb
    or jsonb_typeof(p_appearance->'schemaVersion') is distinct from 'number'
    or p_appearance->>'schemaVersion' is distinct from '2'
    or not (case when jsonb_typeof(p_appearance->'faceWidth') = 'number' then (p_appearance->>'faceWidth')::numeric between 0 and 100 and trunc((p_appearance->>'faceWidth')::numeric) = (p_appearance->>'faceWidth')::numeric else false end)
    or not (case when jsonb_typeof(p_appearance->'jaw') = 'number' then (p_appearance->>'jaw')::numeric between 0 and 100 and trunc((p_appearance->>'jaw')::numeric) = (p_appearance->>'jaw')::numeric else false end)
    or not (case when jsonb_typeof(p_appearance->'eyeScale') = 'number' then (p_appearance->>'eyeScale')::numeric between 0 and 100 and trunc((p_appearance->>'eyeScale')::numeric) = (p_appearance->>'eyeScale')::numeric else false end)
    or not (case when jsonb_typeof(p_appearance->'eyeSpacing') = 'number' then (p_appearance->>'eyeSpacing')::numeric between 0 and 100 and trunc((p_appearance->>'eyeSpacing')::numeric) = (p_appearance->>'eyeSpacing')::numeric else false end)
    or not (case when jsonb_typeof(p_appearance->'eyeShape') = 'number' then (p_appearance->>'eyeShape')::numeric between 0 and 100 and trunc((p_appearance->>'eyeShape')::numeric) = (p_appearance->>'eyeShape')::numeric else false end)
    or not (case when jsonb_typeof(p_appearance->'browShape') = 'number' then (p_appearance->>'browShape')::numeric between 0 and 100 and trunc((p_appearance->>'browShape')::numeric) = (p_appearance->>'browShape')::numeric else false end)
    or not (case when jsonb_typeof(p_appearance->'nose') = 'number' then (p_appearance->>'nose')::numeric between 0 and 100 and trunc((p_appearance->>'nose')::numeric) = (p_appearance->>'nose')::numeric else false end)
    or not (case when jsonb_typeof(p_appearance->'noseWidth') = 'number' then (p_appearance->>'noseWidth')::numeric between 0 and 100 and trunc((p_appearance->>'noseWidth')::numeric) = (p_appearance->>'noseWidth')::numeric else false end)
    or not (case when jsonb_typeof(p_appearance->'mouthWidth') = 'number' then (p_appearance->>'mouthWidth')::numeric between 0 and 100 and trunc((p_appearance->>'mouthWidth')::numeric) = (p_appearance->>'mouthWidth')::numeric else false end)
    or not (case when jsonb_typeof(p_appearance->'lipFullness') = 'number' then (p_appearance->>'lipFullness')::numeric between 0 and 100 and trunc((p_appearance->>'lipFullness')::numeric) = (p_appearance->>'lipFullness')::numeric else false end)
    or not (case when jsonb_typeof(p_appearance->'earSize') = 'number' then (p_appearance->>'earSize')::numeric between 0 and 100 and trunc((p_appearance->>'earSize')::numeric) = (p_appearance->>'earSize')::numeric else false end)
    or not (case when jsonb_typeof(p_appearance->'bodyHeight') = 'number' then (p_appearance->>'bodyHeight')::numeric between 0 and 100 and trunc((p_appearance->>'bodyHeight')::numeric) = (p_appearance->>'bodyHeight')::numeric else false end)
    or not (case when jsonb_typeof(p_appearance->'bodyBuild') = 'number' then (p_appearance->>'bodyBuild')::numeric between 0 and 100 and trunc((p_appearance->>'bodyBuild')::numeric) = (p_appearance->>'bodyBuild')::numeric else false end)
    or not (case when jsonb_typeof(p_appearance->'shoulderWidth') = 'number' then (p_appearance->>'shoulderWidth')::numeric between 0 and 100 and trunc((p_appearance->>'shoulderWidth')::numeric) = (p_appearance->>'shoulderWidth')::numeric else false end)
    or not (case when jsonb_typeof(p_appearance->'torsoLength') = 'number' then (p_appearance->>'torsoLength')::numeric between 0 and 100 and trunc((p_appearance->>'torsoLength')::numeric) = (p_appearance->>'torsoLength')::numeric else false end)
    or not (case when jsonb_typeof(p_appearance->'legLength') = 'number' then (p_appearance->>'legLength')::numeric between 0 and 100 and trunc((p_appearance->>'legLength')::numeric) = (p_appearance->>'legLength')::numeric else false end)
    or jsonb_typeof(p_appearance->'skin') is distinct from 'string'
    or p_appearance->>'skin' not in ('#f0c7a4','#dba47d','#b97855','#87543f','#633d32')
    or jsonb_typeof(p_appearance->'hair') is distinct from 'string'
    or p_appearance->>'hair' not in ('#211b19','#493027','#795039','#b28a54','#d5c5a1')
    or jsonb_typeof(p_appearance->'hairStyle') is distinct from 'string'
    or p_appearance->>'hairStyle' not in ('short','long','curly','braided','bun')
    or jsonb_typeof(p_appearance->'browStyle') is distinct from 'string'
    or p_appearance->>'browStyle' not in ('soft','straight','arched','thick')
    or jsonb_typeof(p_appearance->'facialHair') is distinct from 'string'
    or p_appearance->>'facialHair' not in ('none','stubble','beard')
    or jsonb_typeof(p_appearance->'outfitStyle') is distinct from 'string'
    or p_appearance->>'outfitStyle' not in ('traveler','guard','royal')
    or jsonb_typeof(p_appearance->'outfitColor') is distinct from 'string'
    or p_appearance->>'outfitColor' not in ('#355c78','#3f6b4f','#8b4b36','#6d4c8d','#b08a45','#343b48')
    or jsonb_typeof(p_appearance->'accessory') is distinct from 'string'
    or p_appearance->>'accessory' not in ('none','scarf','cape','shoulder-guard')
    then
    return jsonb_build_object('ok', false, 'code', 'invalid_avatar_appearance');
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

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  select a.version, a.appearance
    into v_current_version, v_current_appearance
  from public.novara_player_avatars a
  where a.telegram_user_id = p_telegram_user_id
  for update;
  if not found then
    v_current_version := 0;
    v_current_appearance := v_default;
  end if;

  if p_expected_version <> v_current_version then
    return jsonb_build_object(
      'ok', false, 'code', 'avatar_version_conflict',
      'version', v_current_version, 'appearance', v_current_appearance
    );
  end if;

  insert into public.novara_player_avatars
    (telegram_user_id, appearance, version, created_at, updated_at)
  values
    (p_telegram_user_id, p_appearance, v_current_version + 1, clock_timestamp(), clock_timestamp())
  on conflict (telegram_user_id) do update
    set appearance = excluded.appearance,
        version = excluded.version,
        updated_at = excluded.updated_at;

  return jsonb_build_object('ok', true, 'appearance', p_appearance, 'version', v_current_version + 1);
end;
$avatar_save$;

create or replace function public.novara_player_avatar_reset(
  p_telegram_user_id bigint,
  p_expected_version integer
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $avatar_reset$
declare
  v_current_version integer := 0;
  v_current_appearance jsonb;
  v_default jsonb := jsonb_build_object(
    'schemaVersion', 2,
    'faceWidth', 50, 'jaw', 48, 'eyeScale', 50, 'eyeSpacing', 50, 'eyeShape', 50, 'browShape', 50,
    'nose', 50, 'noseWidth', 50, 'mouthWidth', 50, 'lipFullness', 50, 'earSize', 50,
    'bodyHeight', 50, 'bodyBuild', 50, 'shoulderWidth', 50, 'torsoLength', 50, 'legLength', 50,
    'skin', '#b97855', 'hair', '#493027', 'hairStyle', 'short',
    'browStyle', 'soft', 'facialHair', 'none', 'outfitStyle', 'traveler',
    'outfitColor', '#355c78', 'accessory', 'none'
  );
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0
    or p_expected_version is null or p_expected_version < 0 then
    return jsonb_build_object('ok', false, 'code', 'invalid_avatar_reset');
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

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  select a.version, a.appearance
    into v_current_version, v_current_appearance
  from public.novara_player_avatars a
  where a.telegram_user_id = p_telegram_user_id
  for update;
  if not found then
    v_current_version := 0;
    v_current_appearance := v_default;
  end if;
  if p_expected_version <> v_current_version then
    return jsonb_build_object(
      'ok', false, 'code', 'avatar_version_conflict',
      'version', v_current_version, 'appearance', v_current_appearance
    );
  end if;

  insert into public.novara_player_avatars
    (telegram_user_id, appearance, version, created_at, updated_at)
  values
    (p_telegram_user_id, v_default, v_current_version + 1, clock_timestamp(), clock_timestamp())
  on conflict (telegram_user_id) do update
    set appearance = excluded.appearance,
        version = excluded.version,
        updated_at = excluded.updated_at;

  return jsonb_build_object('ok', true, 'appearance', v_default, 'version', v_current_version + 1);
end;
$avatar_reset$;

revoke all on function public.novara_player_avatar_get(bigint) from public, anon, authenticated;
revoke all on function public.novara_player_avatar_save(bigint, jsonb, integer) from public, anon, authenticated;
revoke all on function public.novara_player_avatar_reset(bigint, integer) from public, anon, authenticated;
grant execute on function public.novara_player_avatar_get(bigint) to service_role;
grant execute on function public.novara_player_avatar_save(bigint, jsonb, integer) to service_role;
grant execute on function public.novara_player_avatar_reset(bigint, integer) to service_role;

commit;
