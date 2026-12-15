-- Fixtures for two-session advisory-lock race tests. Disposable database only.
INSERT INTO public.novara_players
  (telegram_user_id,status,display_name,declared_age_years,age_attested_at)
VALUES
  (990011,'active','Race Test One',25,clock_timestamp()),
  (990012,'active','Race Test Two',26,clock_timestamp());

INSERT INTO public.novara_telegram_account_bindings
  (telegram_user_id,created_at,last_verified_at,revoked_at)
VALUES (990011,now(),now(),NULL),(990012,now(),now(),NULL);

INSERT INTO public.novara_farms(telegram_user_id,xp,land_level)
VALUES (990011,1000000000,1),(990012,1000000000,1);

INSERT INTO public.novara_farm_inventory(telegram_user_id,item_id,quantity)
VALUES
  (990011,'potato',6),(990011,'carrot',4),(990011,'tomato',4),
  (990012,'potato',6),(990012,'carrot',4),(990012,'tomato',4),
  (990011,'fishing_bait',2),(990012,'fishing_bait',2);

INSERT INTO public.novara_farm_fishing_gear(telegram_user_id,rod_durability)
VALUES (990011,30),(990012,30);
