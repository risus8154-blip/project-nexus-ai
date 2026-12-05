-- Prefer small, publisher-owned raw Markdown sources for agent repositories and
-- skills. This keeps research bounded, avoids GitHub HTML pages, and scopes the
-- raw GitHub host to three exact owner/repository paths.

begin;

update public.nexus_game_agent_registry
   set evidence = coalesce(evidence, '{}'::jsonb) || jsonb_build_object(
     'official_agent_skill_url', 'https://raw.githubusercontent.com/Arthefacte/fractal-arena-skill/main/fractal-arena/SKILL.md',
     'official_source_paths', jsonb_build_array(
       'raw.githubusercontent.com/Arthefacte/fractal-arena-skill'
     )
   ),
   evidence_checked_at = now(),
   updated_at = now()
 where game_slug = 'fractal-arena-agent';

update public.nexus_game_agent_registry
   set evidence = coalesce(evidence, '{}'::jsonb) || jsonb_build_object(
     'official_agent_docs_url', 'https://projectcpu.cc/',
     'official_agent_repo_url', 'https://raw.githubusercontent.com/projectcpu/project-cpu-mcp/main/README.md',
     'official_source_paths', jsonb_build_array(
       'github.com/projectcpu/project-cpu-mcp',
       'raw.githubusercontent.com/projectcpu/project-cpu-mcp'
     )
   ),
   evidence_checked_at = now(),
   updated_at = now()
 where game_slug = 'project-cpu';

update public.nexus_game_agent_registry
   set evidence = coalesce(evidence, '{}'::jsonb) || jsonb_build_object(
     'official_agent_repo_url', 'https://raw.githubusercontent.com/lucille-protocol/lucille-mcp-server/main/README.md',
     'official_source_paths', jsonb_build_array(
       'github.com/lucille-protocol/lucille-mcp-server',
       'raw.githubusercontent.com/lucille-protocol/lucille-mcp-server'
     )
   ),
   evidence_checked_at = now(),
   updated_at = now()
 where game_slug = 'lucille-protocol';

commit;
