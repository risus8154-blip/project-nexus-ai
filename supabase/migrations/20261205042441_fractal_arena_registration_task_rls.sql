-- Permit a signed-in user to enqueue one explicitly approved Fractal Arena
-- no-wallet registration task. Other action types remain denied by this policy.
drop policy if exists "Users can create own Fractal Arena registration tasks" on public.nexus_game_agent_tasks;
create policy "Users can create own Fractal Arena registration tasks"
  on public.nexus_game_agent_tasks
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and game_slug = 'fractal-arena-agent'
    and action = 'account_registration'
    and status = 'queued'
    and enabled = true
    and user_approved = true
    and approved_at is not null
    and attempts = 0
    and max_attempts = 1
    and lease_token is null
    and lease_expires_at is null
    and exists (
      select 1 from public.nexus_game_agent_registry r
      where r.game_slug = 'fractal-arena-agent'
        and r.active = true
        and r.automation_status = 'permitted'
        and 'account_registration' = any(r.permitted_actions)
        and r.adapter_version = 'fractal-arena-agent-registration-v1'
        and r.evidence_expires_at > now()
    )
  );
