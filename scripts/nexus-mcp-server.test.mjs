import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../supabase/functions/nexus-mcp-server/index.ts", import.meta.url), "utf8");
const deno = JSON.parse(await readFile(new URL("../supabase/functions/nexus-mcp-server/deno.json", import.meta.url), "utf8"));

test("pins MCP and Zod versions", () => {
  assert.equal(deno.imports["mcp-lite"], "npm:mcp-lite@0.8.2");
  assert.equal(deno.imports.zod, "npm:zod@4.1.12");
});

test("exposes only three public read-only catalogue tools", () => {
  assert.match(source, /mcp\.tool\("list_nexus_integrations"/);
  assert.match(source, /mcp\.tool\("get_nexus_integration_skill"/);
  assert.match(source, /mcp\.tool\("get_nexus_integration_policy"/);
  assert.doesNotMatch(source, /\.from\(["'](?:profiles|ai_research|user_wallets|nexus_ai_tasks)["']\)/);
  assert.doesNotMatch(source, /service_role|privateKey|sendTransaction|eth_sendRawTransaction/i);
});

test("reports skill counts from the registry and exposes a health route", () => {
  assert.match(source, /NEXUS_INTEGRATION_SKILLS\.length/);
  assert.match(source, /url\.pathname\.endsWith\("\/health"\)/);
  assert.match(source, /StreamableHttpTransport/);
});

test("does not accept caller-provided URLs or execute repository code", () => {
  assert.doesNotMatch(source, /fetch\(args\.|npm install|Deno\.run|new URL\(args\./i);
});
