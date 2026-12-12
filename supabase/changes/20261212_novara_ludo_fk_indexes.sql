-- Index Ludo match foreign keys used by player lookups and referential checks.
create index if not exists novara_ludo_player_two_idx
  on public.novara_ludo_matches (player_two_id);
create index if not exists novara_ludo_current_turn_idx
  on public.novara_ludo_matches (current_turn_user_id);
create index if not exists novara_ludo_winner_idx
  on public.novara_ludo_matches (winner_user_id);
