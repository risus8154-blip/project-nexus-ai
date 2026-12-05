-- Reward observations are private to the owning authenticated user and service-role workers.
revoke all on table public.nexus_game_reward_events from public, anon;
grant select on table public.nexus_game_reward_events to authenticated;
grant all on table public.nexus_game_reward_events to service_role;
