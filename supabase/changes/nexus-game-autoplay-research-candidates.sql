-- Mark Fractal Arena as a scoped research candidate, not a currently approved
-- gameplay integration. Its API guide and reward guide are separate evidence
-- sources; neither is represented as a formal legal Terms page.
--
-- Important: this migration intentionally keeps the game read-only and pauses
-- any queued free-gameplay task until a separate formal Terms review is completed.

begin;

-- Some candidates have no separately published legal Terms page. The registry
-- must represent that truthfully instead of storing an unrelated placeholder URL.
alter table public.nexus_game_agent_registry
  alter column official_terms_url drop not null;

update public.nexus_game_agent_registry
   set official_terms_url = null,
       official_api_docs_url = 'https://fractal-arena-server-production.up.railway.app/agents/openapi.yaml',
       automation_status = 'read_only',
       permitted_actions = array['read_status']::text[],
       active = false,
       evidence = coalesce(evidence, '{}'::jsonb) || jsonb_build_object(
         'ai_autoplay_candidate', true,
         'candidate_scope', 'crypto_web3_browser_game_with_official_ai_agent_api',
         'official_agent_docs_url', 'https://fractalarena.com/ai-agents/',
         'official_agent_skill_url', 'https://fractal-arena-server-production.up.railway.app/agents/skill',
         'official_reward_docs_url', 'https://fractalarena.com/earn/',
         'official_source_domains', jsonb_build_array(
           'fractalarena.com',
           'fractal-arena-server-production.up.railway.app'
         ),
         'official_terms_verified', false,
         'formal_terms_review_status', 'not_located_formal_legal_terms_page',
         'formal_terms_review_checked_at', now(),
         'registration_adapter_status', 'game_specific_agent_registration_adapter_implemented_and_tested',
         'oauth_client_status', 'no_oauth_oidc_signal_found_in_current_agent_docs',
         'reward_verification_status', 'official_sources_conflict_free_fosse_payout_unverified',
         'reward_verification_note', 'Publisher earn guide says a free Fosse win pays 17 FA, while the publisher Agent Skill says free Fosse has no payout and grants XP only on wins. Current NEXUS adapter enforces payout=0. Do not credit an FA reward until the live API receipt and balance delta confirm the exact free-fight contract.',
         'gameplay_permission_note', 'Research candidate only. Do not enable gameplay until a separate formal Terms page and exact API permissions are verified.'
       ),
       evidence_checked_at = now(),
       evidence_expires_at = now() + interval '14 days',
       updated_at = now()
 where game_slug = 'fractal-arena-agent';

 
-- Project CPU: publisher-owned MCP server is a direct AI-game interface. Its
-- Paybox login and all on-chain actions remain user-controlled; Terms and an
-- NEXUS-specific no-spend gameplay permission have not been verified.
insert into public.nexus_game_agent_registry (
  game_slug, game_name, official_domain, official_terms_url, official_api_docs_url,
  automation_status, permitted_actions, evidence, evidence_checked_at,
  evidence_expires_at, adapter_version, active
) values (
  'project-cpu', 'Project CPU (official publisher MCP game adapter)',
  'projectcpu.cc', null, null,
  'unverified', array[]::text[],
  jsonb_build_object(
    'ai_autoplay_candidate', true,
    'candidate_scope', 'crypto_web3_browser_game_with_publisher_owned_mcp',
    'official_terms_verified', false,
    'formal_terms_review_status', 'not_located',
    'official_agent_repo_url', 'https://github.com/projectcpu/project-cpu-mcp',
    'official_source_paths', jsonb_build_array('github.com/projectcpu/project-cpu-mcp'),
    'official_source_domains', jsonb_build_array('projectcpu.cc','api.projectcpu.cc'),
    'registration_adapter_status', 'paybox_browser_authorization_requires_user_action_no_nexus_adapter',
    'oauth_client_status', 'paybox_device_authorization_not_a_configured_oauth_provider',
    'reward_verification_status', 'not_verified',
    'gameplay_permission_note', 'Publisher-owned MCP exposes state-changing game tools. Formal legal Terms and exact permitted automated-play scope are not yet verified. Do not connect a wallet, sign, reveal land, build, mine, claim, trade, swap, mint or withdraw.'
  ),
  now(), now() + interval '14 days', null, false
)
on conflict (game_slug) do update set
  game_name = excluded.game_name,
  official_domain = excluded.official_domain,
  official_terms_url = excluded.official_terms_url,
  official_api_docs_url = excluded.official_api_docs_url,
  automation_status = excluded.automation_status,
  permitted_actions = excluded.permitted_actions,
  evidence = coalesce(public.nexus_game_agent_registry.evidence, '{}'::jsonb) || excluded.evidence,
  evidence_checked_at = excluded.evidence_checked_at,
  evidence_expires_at = excluded.evidence_expires_at,
  adapter_version = excluded.adapter_version,
  active = excluded.active,
  updated_at = now();

-- Lucille Protocol: publisher site and publisher-owned MCP repo explicitly say
-- that AI agents can play. Every attempt is paid in $LUCILLE via x402; no
-- payment, token approval or wallet-signature automation is enabled.
insert into public.nexus_game_agent_registry (
  game_slug, game_name, official_domain, official_terms_url, official_api_docs_url,
  automation_status, permitted_actions, evidence, evidence_checked_at,
  evidence_expires_at, adapter_version, active
) values (
  'lucille-protocol', 'Lucille Protocol (official AI-agent MCP game)',
  'lucilleprotocol.com', null, null,
  'unverified', array[]::text[],
  jsonb_build_object(
    'ai_autoplay_candidate', true,
    'candidate_scope', 'crypto_web3_browser_game_with_publisher_mcp',
    'official_terms_verified', false,
    'formal_terms_review_status', 'not_located',
    'official_agent_docs_url', 'https://lucilleprotocol.com/',
    'official_agent_repo_url', 'https://github.com/lucille-protocol/lucille-mcp-server',
    'official_source_paths', jsonb_build_array('github.com/lucille-protocol/lucille-mcp-server'),
    'official_source_domains', jsonb_build_array('app.lucilleprotocol.com'),
    'registration_adapter_status', 'manual_link_code_from_app_or_farcaster_required_no_auto_signup',
    'oauth_client_status', 'no_publisher_oauth_client_verified_wallet_based_miniapp',
    'reward_verification_status', 'paid_x402_attempts_and_jackpot_nft_claimability_unverified',
    'gameplay_permission_note', 'Publisher site and MCP repository advertise AI-agent gameplay. Every play attempt costs LUCILLE through x402 and requires wallet/Permit2 authorization. No free autoplay or payment automation is permitted by this NEXUS integration.'
  ),
  now(), now() + interval '14 days', null, false
)
on conflict (game_slug) do update set
  game_name = excluded.game_name,
  official_domain = excluded.official_domain,
  official_terms_url = excluded.official_terms_url,
  official_api_docs_url = excluded.official_api_docs_url,
  automation_status = excluded.automation_status,
  permitted_actions = excluded.permitted_actions,
  evidence = coalesce(public.nexus_game_agent_registry.evidence, '{}'::jsonb) || excluded.evidence,
  evidence_checked_at = excluded.evidence_checked_at,
  evidence_expires_at = excluded.evidence_expires_at,
  adapter_version = excluded.adapter_version,
  active = excluded.active,
  updated_at = now();

-- Preserve account-registration history and Vault credentials, but stop any
-- queued gameplay cycle because the formal Terms evidence has not been verified.
update public.nexus_game_agent_tasks
   set status = 'paused',
       enabled = false,
       lease_token = null,
       lease_expires_at = null,
       next_run_at = now(),
       last_error = 'Gameplay paused pending a separate formal Terms and API-scope review.',
       updated_at = now()
 where game_slug = 'fractal-arena-agent'
   and action = 'gameplay'
   and status = 'queued'
   and enabled = true;

commit;
