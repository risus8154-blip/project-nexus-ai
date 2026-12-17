import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const catalogue = readFileSync(
  new URL("../../../supabase/changes/20261213_novara_farming_complete_field_catalogue.sql", import.meta.url),
  "utf8"
);

describe("NOVARA seed prices and level unlocks", () => {
  it("keeps fixed per-crop seed prices separate from the XP level gate", () => {
    const priceMap = catalogue.match(/v_new:=\$q\$v_cost:=case p_crop_id([\s\S]*?)end;\$q\$;/i)?.[1] ?? "";
    const unlockMap = catalogue.match(/v_new:=\$q\$v_required_level:=case p_crop_id([\s\S]*?)end;\$q\$;/i)?.[1] ?? "";

    expect(priceMap).not.toBe("");
    expect(unlockMap).not.toBe("");
    expect(priceMap).toContain("'sunflower' then 0.01");
    expect(priceMap).toContain("'barley' then 10.00");
    expect(priceMap).not.toMatch(/level|xp|v_total_xp/i);

    expect(unlockMap).toContain("'sunflower' then 1");
    expect(unlockMap).toContain("'barley' then 14");
    expect(unlockMap).not.toMatch(/v_cost|price/i);
  });
});
