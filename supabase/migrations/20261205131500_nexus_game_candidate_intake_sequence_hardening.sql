revoke all on sequence public.nexus_game_candidate_intake_id_seq
  from public, anon, authenticated;
grant usage, select on sequence public.nexus_game_candidate_intake_id_seq
  to service_role;
