BEGIN;

-- Disposable synthetic players only. Everything in this file is rolled back.
INSERT INTO public.novara_players
  (telegram_user_id,status,display_name,declared_age_years,age_attested_at)
VALUES
  (990001,'active','DB Smoke One',25,clock_timestamp()),
  (990002,'active','DB Smoke Two',26,clock_timestamp());

INSERT INTO public.novara_telegram_account_bindings
  (telegram_user_id,created_at,last_verified_at,revoked_at)
VALUES
  (990001,now(),now(),NULL),
  (990002,now(),now(),NULL);

INSERT INTO public.novara_farms(telegram_user_id,xp,land_level)
VALUES (990001,1000000000,1),(990002,1000000000,1);

INSERT INTO public.novara_farm_inventory(telegram_user_id,item_id,quantity)
VALUES
  (990001,'potato',6),(990001,'carrot',4),(990001,'tomato',4),
  (990002,'potato',6),(990002,'carrot',4),(990002,'tomato',4),
  (990001,'fishing_bait',2),(990002,'fishing_bait',2);

INSERT INTO public.novara_farm_fishing_gear(telegram_user_id,rod_durability)
VALUES (990001,30),(990002,30);

DO $smoke$
DECLARE
  v_result jsonb;
  v_duplicate jsonb;
  v_conflict jsonb;
  v_cast_id text;
  v_bait integer;
  v_potatoes integer;
  v_carrots integer;
  v_tomatoes integer;
  v_durability integer;
  v_dish integer;
BEGIN
  -- Cooking validates all ingredients before deducting any of them.
  DELETE FROM public.novara_farm_inventory
   WHERE telegram_user_id=990001 AND item_id='tomato';
  v_result:=public.novara_farm_cook(
    990001,'vegetable_stew',1,'99000000-0000-4000-8000-000000000001'::uuid
  );
  IF v_result->>'code' <> 'insufficient_ingredients' THEN
    RAISE EXCEPTION 'Expected insufficient ingredients, got %',v_result;
  END IF;
  SELECT quantity INTO v_potatoes FROM public.novara_farm_inventory
   WHERE telegram_user_id=990001 AND item_id='potato';
  SELECT quantity INTO v_carrots FROM public.novara_farm_inventory
   WHERE telegram_user_id=990001 AND item_id='carrot';
  IF v_potatoes<>6 OR v_carrots<>4 THEN
    RAISE EXCEPTION 'Cooking partially consumed ingredients on validation failure';
  END IF;

  INSERT INTO public.novara_farm_inventory(telegram_user_id,item_id,quantity)
  VALUES (990001,'tomato',4);

  -- Successful Cooking and same-player replay.
  v_result:=public.novara_farm_cook(
    990001,'vegetable_stew',2,'99000000-0000-4000-8000-000000000002'::uuid
  );
  IF COALESCE((v_result->>'ok')::boolean,false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Cooking failed: %',v_result;
  END IF;
  v_duplicate:=public.novara_farm_cook(
    990001,'vegetable_stew',2,'99000000-0000-4000-8000-000000000002'::uuid
  );
  IF COALESCE((v_duplicate->>'duplicate')::boolean,false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Cooking replay was not marked duplicate: %',v_duplicate;
  END IF;
  SELECT quantity INTO v_dish FROM public.novara_farm_inventory
   WHERE telegram_user_id=990001 AND item_id='vegetable_stew';
  IF v_dish<>2 THEN RAISE EXCEPTION 'Cooking replay duplicated output: %',v_dish; END IF;

  -- Reusing the same globally unique action ID for another player is rejected.
  v_conflict:=public.novara_farm_cook(
    990002,'vegetable_stew',1,'99000000-0000-4000-8000-000000000002'::uuid
  );
  IF v_conflict->>'code' <> 'action_id_conflict' THEN
    RAISE EXCEPTION 'Cross-player Cooking action reuse was not rejected: %',v_conflict;
  END IF;
  SELECT quantity INTO v_potatoes FROM public.novara_farm_inventory
   WHERE telegram_user_id=990002 AND item_id='potato';
  IF v_potatoes<>6 THEN RAISE EXCEPTION 'Cross-player Cooking conflict changed inventory'; END IF;

  -- Fishing cast consumes one bait and one durability exactly once.
  v_result:=public.novara_farm_fishing_action(
    990001,'cast','pond',NULL,NULL,
    '99000000-0000-4000-8000-000000000003'::uuid
  );
  IF COALESCE((v_result->>'ok')::boolean,false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Fishing cast failed: %',v_result;
  END IF;
  v_cast_id:=v_result->>'castId';
  v_duplicate:=public.novara_farm_fishing_action(
    990001,'cast','pond',NULL,NULL,
    '99000000-0000-4000-8000-000000000003'::uuid
  );
  IF COALESCE((v_duplicate->>'duplicate')::boolean,false) IS NOT TRUE
     OR v_duplicate->>'castId' IS DISTINCT FROM v_cast_id THEN
    RAISE EXCEPTION 'Fishing replay did not return the original cast: %',v_duplicate;
  END IF;
  SELECT quantity INTO v_bait FROM public.novara_farm_inventory
   WHERE telegram_user_id=990001 AND item_id='fishing_bait';
  SELECT rod_durability INTO v_durability FROM public.novara_farm_fishing_gear
   WHERE telegram_user_id=990001;
  IF v_bait<>1 OR v_durability<>29 THEN
    RAISE EXCEPTION 'Fishing replay duplicated bait or durability debit';
  END IF;

  v_conflict:=public.novara_farm_fishing_action(
    990002,'cast','pond',NULL,NULL,
    '99000000-0000-4000-8000-000000000003'::uuid
  );
  IF v_conflict->>'code' <> 'action_id_conflict' THEN
    RAISE EXCEPTION 'Cross-player Fishing action reuse was not rejected: %',v_conflict;
  END IF;
  SELECT quantity INTO v_bait FROM public.novara_farm_inventory
   WHERE telegram_user_id=990002 AND item_id='fishing_bait';
  SELECT rod_durability INTO v_durability FROM public.novara_farm_fishing_gear
   WHERE telegram_user_id=990002;
  IF v_bait<>2 OR v_durability<>30 THEN
    RAISE EXCEPTION 'Cross-player Fishing conflict changed inventory or gear';
  END IF;

  RAISE NOTICE 'PASS: Cooking ingredient validation/rollback safety, replay idempotency, cross-player action conflicts, Fishing bait/durability debit and replay all verified.';
END
$smoke$;

ROLLBACK;
