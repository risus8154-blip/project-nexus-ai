import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import vm from "node:vm";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const start = html.indexOf("/* NEXUS Supabase Auth");
const end = html.indexOf("/* Authenticated Supabase data helpers", start);
assert.ok(start >= 0 && end > start, "NEXUS auth module markers must exist");
const authSource = html.slice(start, end);

function loadAuth() {
  const calls = [];
  const storage = new Map();
  const window = {
    URL,
    dispatchEvent() {},
  };
  const context = {
    window,
    URL,
    localStorage: {
      getItem(key) { return storage.get(key) ?? null; },
      setItem(key, value) { storage.set(key, String(value)); },
      removeItem(key) { storage.delete(key); },
    },
    CustomEvent: class CustomEvent {
      constructor(type, init = {}) { this.type = type; this.detail = init.detail; }
    },
    fetch: async (url, options) => {
      calls.push({ url: String(url), options });
      return { ok: true, status: 200, text: async () => "{}" };
    },
  };
  vm.runInNewContext(authSource, context, { filename: "nexus-auth-module.js" });
  return { auth: window.NEXUS_AUTH, calls };
}

test("authenticated fetch blocks external HTTPS origins before network access", async () => {
  const { auth, calls } = loadAuth();
  await assert.rejects(
    auth.fetch("https://example.com/collect", {}, false),
    /restricted to the NEXUS Supabase origin/
  );
  assert.equal(calls.length, 0, "no request must be sent to an external origin");
});

test("authenticated fetch blocks non-HTTPS URLs before network access", async () => {
  const { auth, calls } = loadAuth();
  await assert.rejects(
    auth.fetch("http://wqhtyceefghgubfagcym.supabase.co/rest/v1/profiles", {}, false),
    /restricted to the NEXUS Supabase origin/
  );
  assert.equal(calls.length, 0, "no plaintext HTTP request must be sent");
});

test("same-origin relative Supabase requests remain supported", async () => {
  const { auth, calls } = loadAuth();
  const response = await auth.fetch("/rest/v1/profiles", {}, false);
  assert.equal(response.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://wqhtyceefghgubfagcym.supabase.co/rest/v1/profiles");
  assert.equal(calls[0].options.headers.apikey, "sb_publishable_16SQyM-UdyLLzDM5_WIIHQ_PihSaeiT");
});
