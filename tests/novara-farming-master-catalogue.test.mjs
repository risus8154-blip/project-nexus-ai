import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const catalogue = readFileSync(new URL("../apps/farming/CROP_MASTER_CATALOGUE.md", import.meta.url), "utf8");
const client = readFileSync(new URL("../apps/farming/src/game/crops.ts", import.meta.url), "utf8");

test("master catalogue covers all 23 field crops and six fruits", () => {
  const fieldIds = ["sunflower","potato","rhubarb","pumpkin","zucchini","carrot","yam","cabbage","broccoli","soybean","beetroot","pepper","cauliflower","parsnip","eggplant","corn","onion","radish","wheat","turnip","kale","artichoke","barley"];
  const fruitIds = ["tomato","lemon","blueberry","orange","apple","banana"];
  assert.equal((catalogue.match(/^\| (?!Crop|Fruit|---).+\|$/gm) ?? []).length, 29);
  for (const id of [...fieldIds,...fruitIds]) assert.match(client, new RegExp('id:"'+id+'"'));
  for (const name of ["Sunflower","Potato","Rhubarb","Pumpkin","Zucchini","Carrot","Yam","Cabbage","Broccoli","Soybean","Beetroot","Pepper","Cauliflower","Parsnip","Eggplant","Corn","Onion","Radish","Wheat","Turnip","Kale","Artichoke","Barley","Tomato","Lemon","Blueberry","Orange","Apple","Banana"]) assert.ok(catalogue.includes(name), name+" missing from master catalogue");
});

test("catalogue documents fixed-price unlock rule and fruit inactive activation boundary", () => {
  assert.match(catalogue,/XP level controls whether a crop\/fruit is unlocked; it does \*\*not\*\* change its seed price/);
  assert.match(catalogue,/all six fruit rows are inactive/i);
  assert.match(catalogue,/no 45-day land-upgrade prices are certified or activated/i);
});
