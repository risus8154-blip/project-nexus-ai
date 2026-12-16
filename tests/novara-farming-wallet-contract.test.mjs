import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { webcrypto } from "node:crypto";
import worker from "../worker/index.js";

globalThis.crypto ??= webcrypto;
const encoder = new TextEncoder();
const BOT_TOKEN = "123456:novara-wallet-contract-test-token";
const SESSION_SECRET = "novara-wallet-contract-session-secret-at-least-32-chars";

async function hmac(keyBytes, message) {
  const key = await crypto.subtle.importKey(
    "raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(message)));
}

function toHex(bytes) {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function signedInitData(userId = 123456789) {
  const fields = [
    ["auth_date", String(Math.floor(Date.now() / 1000))],
    ["query_id", "AA_NOVARA_WALLET_CONTRACT"],
    ["user", JSON.stringify({ id: userId, first_name: "Wallet" })]
  ];
  const checkString = fields.slice()
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
    .map(([key, value]) => key + "=" + value)
    .join("\n");
  const secret = await hmac(encoder.encode("WebAppData"), BOT_TOKEN);
  const hash = toHex(await hmac(secret, checkString));
  return new URLSearchParams([...fields, ["hash", hash]]).toString();
}

function makeEnv(fetchImpl) {
  return {
    SUPABASE_URL: "https://primary.supabase.co",
    SUPABASE_AUDIT_URL: "https://audit.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "primary-test-service-key",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY: "audit-test-service-key",
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    NOVARA_SESSION_SECRET: SESSION_SECRET,
    NOVARA_TURNSTILE_SITE_KEY: "test-site-key",
    NOVARA_TURNSTILE_SECRET_KEY: "T".repeat(40),
    FETCH: fetchImpl
  };
}

test("player and mining balances include the combined Farming wallet adjustment exactly once", async () => {
  const rpcCalls = [];
  const env = makeEnv(async (url, options = {}) => {
    const pathname = new URL(String(url)).pathname;
    if (pathname === "/rest/v1/rpc/novara_bind_telegram_account") {
      return Response.json({ ok: true, existing: false, referralStatus: "none" });
    }
    if (pathname === "/rest/v1/novara_security_events") {
      return new Response(null, { status: 201 });
    }
    if (pathname.startsWith("/rest/v1/rpc/")) {
      const functionName = pathname.split("/").at(-1);
      rpcCalls.push(functionName);
      if (functionName === "novara_get_player_stats") {
        return Response.json({ ok: true, tokenBalance: 100, points: 100 });
      }
      if (functionName === "novara_claim_mining") {
        return Response.json({ ok: true, tokenBalance: 101, points: 101, awarded: 1 });
      }
      if (functionName === "novara_farm_wallet_adjustment") return Response.json(12);
      throw new Error("Unexpected RPC: " + functionName);
    }
    throw new Error("Unexpected backend request: " + pathname);
  });

  const sessionResponse = await worker.fetch(new Request("https://novara.example/api/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ initData: await signedInitData() })
  }), env);
  assert.equal(sessionResponse.status, 200);
  const { sessionToken } = await sessionResponse.json();
  assert.equal(typeof sessionToken, "string");

  const meResponse = await worker.fetch(new Request("https://novara.example/api/me", {
    method: "POST",
    headers: { authorization: "Bearer " + sessionToken }
  }), env);
  assert.equal(meResponse.status, 200);
  const me = await meResponse.json();
  assert.equal(me.tokenBalance, 112);
  assert.equal(me.points, 112);

  const miningResponse = await worker.fetch(new Request("https://novara.example/api/mine", {
    method: "POST",
    headers: {
      authorization: "Bearer " + sessionToken,
      "content-type": "application/json"
    },
    body: JSON.stringify({ claimId: "00000000-0000-4000-8000-000000000001" })
  }), env);
  assert.equal(miningResponse.status, 200);
  const mining = await miningResponse.json();
  assert.equal(mining.tokenBalance, 113);
  assert.equal(mining.points, 113);

  assert.equal(rpcCalls.filter(name => name === "novara_farm_wallet_adjustment").length, 2);
  assert.equal(rpcCalls.includes("novara_wallet_balance_adjustment"), false);
});

test("Farming state does not add the SQL-computed combined wallet adjustment a second time", () => {
  const routes = fs.readFileSync("worker/farming-routes.js", "utf8");
  assert.match(routes, /novara_farm_get_state/);
  assert.doesNotMatch(routes, /novara_farm_wallet_adjustment/);
});

test("Farming base migration creates and secures the shared wallet adjustment contract", () => {
  const sql = fs.readFileSync(
    "supabase/changes/20261213_novara_farming_token_economy.sql",
    "utf8"
  ).toLowerCase();

  assert.match(sql, /create table if not exists public\.novara_wallet_balance_adjustments/);
  assert.match(sql, /alter table public\.novara_wallet_balance_adjustments enable row level security/);
  assert.match(sql, /create or replace function public\.novara_wallet_balance_adjustment\(p_telegram_user_id bigint\)/);
  assert.match(sql, /create or replace function public\.novara_farm_wallet_adjustment\(p_telegram_user_id bigint\)/);
  assert.match(sql, /coalesce\(sum\(delta\),0\)::numeric\s*\+\s*public\.novara_wallet_balance_adjustment\(p_telegram_user_id\)/);
  assert.match(sql, /revoke all on function public\.novara_wallet_balance_adjustment\(bigint\) from public,anon,authenticated/);
  assert.match(sql, /grant execute on function public\.novara_wallet_balance_adjustment\(bigint\) to service_role/);
  assert.match(sql, /revoke all on function public\.novara_farm_wallet_adjustment\(bigint\) from public,anon,authenticated/);
  assert.match(sql, /grant execute on function public\.novara_farm_wallet_adjustment\(bigint\) to service_role/);
});
