do $$
declare
  fractal_row record;
  cpu_row record;
  lucille_row record;
begin
  select evidence into fractal_row from public.nexus_game_agent_registry where game_slug='fractal-arena-agent';
  if not found or fractal_row.evidence->>'official_agent_skill_url' <> 'https://raw.githubusercontent.com/Arthefacte/fractal-arena-skill/main/fractal-arena/SKILL.md' then
    raise exception 'Fractal Arena publisher Agent Skill raw Markdown URL missing';
  end if;
  if not (fractal_row.evidence->'official_source_paths' ? 'raw.githubusercontent.com/Arthefacte/fractal-arena-skill') then
    raise exception 'Fractal Arena raw GitHub source path is not allowlisted';
  end if;

  select evidence into cpu_row from public.nexus_game_agent_registry where game_slug='project-cpu';
  if not found or cpu_row.evidence->>'official_agent_docs_url' <> 'https://projectcpu.cc/'
     or cpu_row.evidence->>'official_agent_repo_url' <> 'https://raw.githubusercontent.com/projectcpu/project-cpu-mcp/main/README.md' then
    raise exception 'Project CPU raw publisher README URL missing';
  end if;
  if not (cpu_row.evidence->'official_source_paths' ? 'raw.githubusercontent.com/projectcpu/project-cpu-mcp') then
    raise exception 'Project CPU raw GitHub source path is not allowlisted';
  end if;

  select evidence into lucille_row from public.nexus_game_agent_registry where game_slug='lucille-protocol';
  if not found or lucille_row.evidence->>'official_agent_repo_url' <> 'https://raw.githubusercontent.com/lucille-protocol/lucille-mcp-server/main/README.md' then
    raise exception 'Lucille raw publisher README URL missing';
  end if;
  if not (lucille_row.evidence->'official_source_paths' ? 'raw.githubusercontent.com/lucille-protocol/lucille-mcp-server') then
    raise exception 'Lucille raw GitHub source path is not allowlisted';
  end if;
end $$;
