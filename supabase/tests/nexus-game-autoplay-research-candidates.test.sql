-- Runs after nexus-game-autoplay-research-candidates.sql in the disposable test database.
do $$
declare
  game_row record;
begin
  select game_slug, active, automation_status, permitted_actions,
         official_terms_url, official_api_docs_url, evidence
    into game_row
    from public.nexus_game_agent_registry
   where game_slug = 'fractal-arena-agent';

  if not found then raise exception 'Fractal Arena research candidate was not found'; end if;
  if game_row.active is distinct from false
     or game_row.automation_status <> 'read_only'
     or game_row.permitted_actions <> array['read_status']::text[] then
    raise exception 'Research candidate migration must keep gameplay disabled and read_status-only';
  end if;
  if game_row.official_terms_url is null then
    raise exception 'Required registry Terms URL column unexpectedly became null';
  end if;
  if game_row.official_api_docs_url <> 'https://fractal-arena-server-production.up.railway.app/agents/openapi.yaml' then
    raise exception 'Publisher OpenAPI URL is not configured as a separate research source';
  end if;
  if coalesce((game_row.evidence->>'ai_autoplay_candidate')::boolean, false) is not true then
    raise exception 'Fractal Arena is not marked as an AI-autoplay research candidate';
  end if;
  if coalesce((game_row.evidence->>'official_terms_verified')::boolean, true) is not false then
    raise exception 'AI-agent documentation must not be represented as verified formal Terms';
  end if;
  if game_row.evidence->>'official_agent_docs_url' <> 'https://fractalarena.com/ai-agents/'
     or game_row.evidence->>'official_agent_skill_url' <> 'https://fractal-arena-server-production.up.railway.app/agents/skill'
     or game_row.evidence->>'official_reward_docs_url' <> 'https://fractalarena.com/earn/' then
    raise exception 'Publisher agent guide, Agent Skill, and reward guide must remain distinct';
  end if;
  if game_row.evidence->>'reward_verification_status' <> 'official_sources_conflict_free_fosse_payout_unverified' then
    raise exception 'Conflicting Fosse reward documentation must remain unverified';
  end if;
  if not (game_row.evidence->'official_source_domains' ? 'fractal-arena-server-production.up.railway.app') then
    raise exception 'Publisher-owned API host is missing from explicit source allowlist';
  end if;
  if exists (
    select 1 from public.nexus_game_agent_tasks
     where game_slug='fractal-arena-agent'
       and action='gameplay'
       and status='queued'
       and enabled=true
  ) then
    raise exception 'Queued autoplay task was not paused while formal Terms remain unverified';
  end if;

do $
declare
  cpu_row record;
  lucille_row record;
begin
  select game_slug, active, automation_status, permitted_actions, official_terms_url, evidence
    into cpu_row
    from public.nexus_game_agent_registry
   where game_slug='project-cpu';
  if not found then raise exception 'Project CPU AI-autoplay candidate missing'; end if;
  if cpu_row.active is distinct from false
     or cpu_row.automation_status <> 'unverified'
     or cardinality(cpu_row.permitted_actions) <> 0
     or cpu_row.official_terms_url is not null then
    raise exception 'Project CPU must remain research-only until formal Terms and adapter policy are verified';
  end if;
  if coalesce((cpu_row.evidence->>'ai_autoplay_candidate')::boolean,false) is not true
     or not (cpu_row.evidence->'official_source_paths' ? 'github.com/projectcpu/project-cpu-mcp') then
    raise exception 'Project CPU official agent repo/path evidence is incomplete';
  end if;

  select game_slug, active, automation_status, permitted_actions, official_terms_url, evidence
    into lucille_row
    from public.nexus_game_agent_registry
   where game_slug='lucille-protocol';
  if not found then raise exception 'Lucille Protocol AI-autoplay candidate missing'; end if;
  if lucille_row.active is distinct from false
     or lucille_row.automation_status <> 'unverified'
     or cardinality(lucille_row.permitted_actions) <> 0
     or lucille_row.official_terms_url is not null then
    raise exception 'Lucille Protocol must remain research-only with paid x402 actions disabled';
  end if;
  if coalesce((lucille_row.evidence->>'ai_autoplay_candidate')::boolean,false) is not true
     or lucille_row.evidence->>'registration_adapter_status' <> 'manual_link_code_from_app_or_farcaster_required_no_auto_signup'
     or not (lucille_row.evidence->'official_source_paths' ? 'github.com/lucille-protocol/lucille-mcp-server') then
    raise exception 'Lucille publisher API, link-code or repository evidence is incomplete';
  end if;
end $;
end $;
