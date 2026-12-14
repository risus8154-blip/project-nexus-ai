import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  new URL("../supabase/changes/20261214_novara_farming_fruit_timing_guard_order.sql", import.meta.url),
  "utf8",
);

test("fruit planting validates an active timing config before consuming a seed", () => {
  const replacement = migration.split("v_new_plant text :=")[1]?.split("$new$;")[0] ?? "";
  assert.ok(replacement.length > 0, "new fruit planting block exists");
  assert.ok(replacement.indexOf("fruit_timing_not_configured") < replacement.indexOf("update public.novara_farm_seeds"));
  assert.ok(replacement.indexOf("update public.novara_farm_seeds") < replacement.indexOf("fruit_seed_unavailable"));
});

test("repeat fruit harvest validates regrowth config before crediting inventory", () => {
  const replacement = migration.split("v_new_harvest text :=")[1]?.split("$new$;")[0] ?? "";
  assert.ok(replacement.length > 0, "new fruit harvest block exists");
  assert.ok(replacement.indexOf("fruit_timing_not_configured") < replacement.indexOf("insert into public.novara_farm_inventory"));
  assert.ok(replacement.indexOf("insert into public.novara_farm_inventory") < replacement.indexOf("harvests_remaining=harvests_remaining-1"));
});
