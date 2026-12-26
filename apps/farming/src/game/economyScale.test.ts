import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const migration = readFileSync(
  resolve(process.cwd(), "../../supabase/changes/20261226_novara_world_effort_scale.sql"),
  "utf8",
);
const workshopUi = readFileSync(resolve(process.cwd(), "src/GatheringWorkshop.tsx"), "utf8");

describe("NOVARA ten-action world effort scale", () => {
  it("requires ten successful gathering actions for one former resource bundle", () => {
    expect(migration).toContain("progress_count between 0 and 9");
    expect(migration).toContain("if v_durability>=9 then");
    expect(migration).toContain("v_yield:=0;");
    expect(migration).toContain("gather_count between 0 and 50");
    expect(migration).toContain("v_count>=50");
  });

  it("shows the ten-action progress and updated daily limit in the workshop", () => {
    expect(workshopUi).toContain("progress[tool.resource]}/10");
    expect(workshopUi).toContain("per 10 actions");
    expect(workshopUi).toContain("limit:50");
  });

  it("preserves proportional tool durability and repair cadence", () => {
    expect(migration).toContain("durability*10");
    expect(migration).toContain("values(p_telegram_user_id,p_item_id,200)");
    expect(migration).toContain("least(200,durability+50)");
    expect(migration).toContain("'maxDurability',200");
  });

  it("scales daily deliveries and repeatable chores without multiplying XP", () => {
    expect(migration).toContain("quantity=quantity*10");
    expect(migration).toContain("10 * (1 + mod(n+v_level,2))");
    expect(migration).toContain("'target',10");
    expect(migration).toContain("if v_count<10 then");
    expect(migration).toContain("XP rewards remain unchanged");
  });

  it("does not reset player balances, inventory, or completed delivery records", () => {
    expect(migration).not.toMatch(/delete\s+from\s+public\.novara_farm_inventory/i);
    expect(migration).not.toMatch(/truncate\s+table/i);
    expect(migration).toContain("and completed_at is null");
  });
});
