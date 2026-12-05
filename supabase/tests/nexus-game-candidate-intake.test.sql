-- Candidate intake must remain a private queue, never a gameplay permission grant.
do $BODY$
declare rls_enabled boolean;
begin
  select c.relrowsecurity into rls_enabled
  from pg_class c where c.oid='public.nexus_game_candidate_intake'::regclass;
  if rls_enabled is distinct from true then
    raise exception 'candidate intake table must have RLS enabled';
  end if;
  if has_table_privilege('anon','public.nexus_game_candidate_intake','select')
     or has_table_privilege('anon','public.nexus_game_candidate_intake','insert')
     or has_table_privilege('authenticated','public.nexus_game_candidate_intake','select')
     or has_table_privilege('authenticated','public.nexus_game_candidate_intake','insert') then
    raise exception 'browser roles must not access the candidate intake queue';
  end if;
  if not has_table_privilege('service_role','public.nexus_game_candidate_intake','select')
     or not has_table_privilege('service_role','public.nexus_game_candidate_intake','insert')
     or not has_table_privilege('service_role','public.nexus_game_candidate_intake','update') then
    raise exception 'service_role must be able to operate the candidate intake queue';
  end if;
end
$BODY$;

set role service_role;
insert into public.nexus_game_discoveries (
  external_id, source_url, title, snippet, publisher, candidate_stage,
  evidence_terms, verification_status, source_name
) values (
  'candidate-intake-test-001',
  'https://news.google.com/rss/articles/candidate-intake-test-001',
  'Web3 browser game with official AI agent API',
  'The publisher says autonomous agent gameplay is supported.',
  'Test Publisher',
  'live_beta_candidate',
  array['agent API'],
  'unverified',
  'Test discovery feed'
)
returning id \\gset
insert into public.nexus_game_candidate_intake (
  discovery_id, lead_title, publisher, news_source_url, snippet, source_feed, candidate_stage, autoplay_signal
) values (
  :id, 'Web3 browser game with official AI agent API', 'Test Publisher',
  'https://news.google.com/rss/articles/candidate-intake-test-001',
  'The publisher says autonomous agent gameplay is supported.',
  'Test discovery feed', 'live_beta_candidate', 'MCP/agent gameplay interface signal'
);
update public.nexus_game_candidate_intake
set intake_state='research_in_progress', review_note='Test state must survive duplicate discovery ingestion.'
where discovery_id=:id;
insert into public.nexus_game_candidate_intake (
  discovery_id, lead_title, publisher, news_source_url, snippet, source_feed, candidate_stage, autoplay_signal
) values (
  :id, 'Duplicate input', 'Test Publisher',
  'https://news.google.com/rss/articles/candidate-intake-test-001',
  '', 'Test discovery feed', 'news', 'duplicate'
) on conflict (discovery_id) do nothing;
do $BODY$
begin
  if (select count(*) from public.nexus_game_candidate_intake
      where discovery_id=(select id from public.nexus_game_discoveries where external_id='candidate-intake-test-001')) <> 1 then
    raise exception 'candidate discovery must be unique in the intake queue';
  end if;
  if not exists (
    select 1 from public.nexus_game_candidate_intake q
    join public.nexus_game_discoveries d on d.id=q.discovery_id
    where d.external_id='candidate-intake-test-001'
      and q.intake_state='research_in_progress'
      and q.official_domain is null and q.official_terms_url is null
      and q.official_api_url is null
      and q.gameplay_permission_status='not_verified'
  ) then
    raise exception 'duplicate ingestion overwrote verification state or candidate was treated as verified';
  end if;
end
$BODY$;
delete from public.nexus_game_discoveries where external_id='candidate-intake-test-001';
reset role;
