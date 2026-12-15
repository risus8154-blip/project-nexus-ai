-- Enforce a single global action UUID namespace across Farming mutation tables.
-- This is a final database guard: any conflicting insert aborts the whole RPC transaction,
-- including preceding inventory/wallet writes, rather than allowing a partial mutation.
BEGIN;

CREATE OR REPLACE FUNCTION public.novara_farm_guard_action_uuid()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $$
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(NEW.action_id::text, 0)
  );

  IF EXISTS (
    SELECT 1 FROM public.novara_farm_actions
    WHERE action_id = NEW.action_id
  ) OR EXISTS (
    SELECT 1 FROM public.novara_farm_fishing_actions
    WHERE action_id = NEW.action_id
  ) OR EXISTS (
    SELECT 1 FROM public.novara_farm_cook_actions
    WHERE action_id = NEW.action_id
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'action_id_conflict';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS novara_farm_actions_uuid_guard ON public.novara_farm_actions;
CREATE TRIGGER novara_farm_actions_uuid_guard
BEFORE INSERT ON public.novara_farm_actions
FOR EACH ROW EXECUTE FUNCTION public.novara_farm_guard_action_uuid();

DROP TRIGGER IF EXISTS novara_farm_fishing_actions_uuid_guard ON public.novara_farm_fishing_actions;
CREATE TRIGGER novara_farm_fishing_actions_uuid_guard
BEFORE INSERT ON public.novara_farm_fishing_actions
FOR EACH ROW EXECUTE FUNCTION public.novara_farm_guard_action_uuid();

REVOKE ALL ON FUNCTION public.novara_farm_guard_action_uuid() FROM PUBLIC, anon, authenticated;

COMMIT;

DROP TRIGGER IF EXISTS novara_farm_cook_actions_uuid_guard ON public.novara_farm_cook_actions;
CREATE TRIGGER novara_farm_cook_actions_uuid_guard
BEFORE INSERT ON public.novara_farm_cook_actions
FOR EACH ROW EXECUTE FUNCTION public.novara_farm_guard_action_uuid();
