import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  new URL("../../../supabase/changes/20261218_novara_farming_seasonal_seed_shop.sql", import.meta.url),
  "utf8"
);
const app = readFileSync(new URL("./App.tsx", import.meta.url), "utf8");
const auth = readFileSync(new URL("./game/auth.ts", import.meta.url), "utf8");

describe("NOVARA global seasonal seed shop", () => {
  it("caps shared crop stock and anchors daily restocking to UTC", () => {
    expect(migration).toContain("stock_remaining integer not null check (stock_remaining between 0 and 250)");
    expect(migration).toContain("max_stock integer not null default 250 check (max_stock = 250)");
    expect(migration).toContain("(clock_timestamp() at time zone 'UTC')::date");
    expect(migration).toContain("restock_day < v_today then 250");
    expect(migration).toContain("pg_catalog.pg_advisory_xact_lock(734921, 1)");
  });

  it("decrements stock atomically and rejects sold-out purchases before seed credit", () => {
    expect(migration).toContain("and stock_remaining>0");
    expect(migration).toContain("return found;");
    expect(migration).toContain("code'',''seed_sold_out");
    expect(migration.indexOf("seed_sold_out")).toBeLessThan(migration.indexOf("values(p_telegram_user_id,p_crop_id,1)"));
  });

  it("returns shared server stock in the farming state without exposing write access", () => {
    expect(migration).toContain("''seedShop'',public.novara_farm_seed_shop_state()");
    expect(migration).toContain("revoke all on public.novara_farm_seed_shop_stock from public, anon, authenticated");
    expect(migration).toContain("grant select, insert, update, delete on public.novara_farm_seed_shop_stock to service_role");
    expect(auth).toContain("seedShop?: Array<{ itemId:FieldCropId; season:SeasonName; stockRemaining:number; maxStock:number; restockAt:string }>");
    expect(app).toContain("seedShop:data.seedShop||[]");
  });

  it("shows remaining stock and disables purchases when the global stock is exhausted", () => {
    expect(app).toContain("Stock {snapshot.seedShop.find(stock=>stock.itemId===item.id)?.stockRemaining");
    expect(app).toContain('?"Sold out":');
    expect(app).toContain("Shared stock restocks daily at 00:00 UTC.");
  });
});
