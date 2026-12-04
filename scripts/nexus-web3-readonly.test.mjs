import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../supabase/functions/nexus-web3-readonly/index.ts", import.meta.url), "utf8");
const deno = JSON.parse(await readFile(new URL("../supabase/functions/nexus-web3-readonly/deno.json", import.meta.url), "utf8"));

test("pins viem and ethers versions for reproducible edge runtime imports", () => {
  assert.equal(deno.imports.viem, "npm:viem@2.58.8");
  assert.equal(deno.imports.ethers, "npm:ethers@6.17.0");
});

test("connects only to fixed public Ethereum and Polygon RPC endpoints", () => {
  assert.match(source, /https:\/\/ethereum-rpc\.publicnode\.com/);
  assert.match(source, /https:\/\/polygon-bor-rpc\.publicnode\.com/);
  assert.doesNotMatch(source, /body\.rpc|body\.endpoint|new URL\(.*body/i);
});

test("exposes an authenticated read-balance path and public health only", () => {
  assert.match(source, /withSupabase\(\s*\{ auth: \["user"\] \}/);
  assert.match(source, /ctx\.supabase\.auth\.getUser\(\)/);
  assert.match(source, /body\.action !== "read_balance"/);
  assert.match(source, /req\.method === "GET" && url\.pathname\.endsWith\("\/health"\)/);
});

test("contains no signing, secret or transaction-submission capability", () => {
  assert.match(source, /Read-only public chain data only/);
  assert.doesNotMatch(source, /privateKey|Wallet\.createRandom|sendTransaction|eth_sendRawTransaction|personal_sign|eth_sign/);
});
