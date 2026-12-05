-- Fractal Arena publishes an explicit AI-agent REST/MCP interface and no-wallet agent registration.
-- Enable only the documented registration action. Gameplay, wallet linking, deposits,
-- staking, paid services, reward claims and withdrawals remain disabled.
insert into public.nexus_game_agent_registry (
  game_slug, game_name, official_domain, official_terms_url, official_api_docs_url,
  automation_status, permitted_actions, evidence, evidence_checked_at,
  evidence_expires_at, adapter_version, active, updated_at
) values (
  'fractal-arena-agent',
  'Fractal Arena (official AI agent registration)',
  'fractalarena.com',
  'https://fractalarena.com/ai-agents/',
  'https://fractalarena.com/ai-agents/',
  'permitted',
  array['account_registration']::text[],
  jsonb_build_object(
    'source', 'official_developer_docs',
    'permission_reference', 'https://fractalarena.com/ai-agents/',
    'registration_endpoint', 'POST /agents/register',
    'registration_scope', 'No-wallet agent registration only; no wallet address, signature, private key, deposit or payment is sent.',
    'legal_terms_review', 'No separate game Terms URL was identified in the official agent guide. This row is limited to the publisher-documented agent registration API; gameplay and financial actions remain disabled.',
    'excluded_actions', jsonb_build_array('gameplay','claim_rewards','wallet_link','deposit','staking','paid_entry','market_order','withdrawal'),
    'reward_claims_verified', false,
    'last_reviewed_at', now()
  ),
  now(),
  now() + interval '30 days',
  'fractal-arena-agent-registration-v1',
  true,
  now()
)
on conflict (game_slug) do update set
  game_name = excluded.game_name,
  official_domain = excluded.official_domain,
  official_terms_url = excluded.official_terms_url,
  official_api_docs_url = excluded.official_api_docs_url,
  automation_status = excluded.automation_status,
  permitted_actions = excluded.permitted_actions,
  evidence = excluded.evidence,
  evidence_checked_at = excluded.evidence_checked_at,
  evidence_expires_at = excluded.evidence_expires_at,
  adapter_version = excluded.adapter_version,
  active = excluded.active,
  updated_at = now();
