-- Enable authenticated read-only balance/energy snapshots for the user's own
-- Fractal Arena agent after registration. No gameplay actions are enabled.
update public.nexus_game_agent_registry
set permitted_actions = array['account_registration','read_status']::text[],
    evidence = jsonb_set(
      evidence,
      '{account_status_scope}',
      to_jsonb($scope$GET /agents/me using the user's Vault-stored agent API key; retain only allowlisted numeric balance, energy and progression metrics. No wallet/profile identifiers or API key are persisted.$scope$::text),
      true
    ),
    updated_at = now()
where game_slug = 'fractal-arena-agent'
  and active = true
  and automation_status = 'permitted'
  and adapter_version = 'fractal-arena-agent-registration-v1';
