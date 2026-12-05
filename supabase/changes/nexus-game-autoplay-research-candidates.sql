-- Mark Fractal Arena as a scoped research candidate, not a currently approved
-- gameplay integration. Its API guide and reward guide are separate evidence
-- sources; neither is represented as a formal legal Terms page.
--
-- Important: this migration intentionally keeps the game read-only and pauses
-- any queued free-gameplay task until a separate formal Terms review is completed.

begin;

update public.nexus_game_agent_registry
   set official_api_docs_url = 'https://fractal-arena-server-production.up.railway.app/agents/openapi.yaml',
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
