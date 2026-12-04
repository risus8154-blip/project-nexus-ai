import test from "node:test";
import assert from "node:assert/strict";
import { extractPaperclipList, normalizePaperclipBaseUrl, sanitizePaperclipAgent, sanitizePaperclipIssue } from "../supabase/functions/nexus-paperclip-bridge/paperclip-bridge-policy.mjs";

test("accepts HTTPS Paperclip origin and strips trailing slash", () => {
  assert.equal(normalizePaperclipBaseUrl("https://paperclip.example.com/"), "https://paperclip.example.com");
});
test("rejects unsafe Paperclip origins", () => {
  for (const value of ["http://paperclip.example.com", "https://user:pass@paperclip.example.com", "https://localhost:3100", "https://192.168.1.2", "https://paperclip.example.com/path", "not-a-url"]) {
    assert.equal(normalizePaperclipBaseUrl(value), null, value);
  }
});
test("sanitizes agent objects and does not forward private adapter config", () => {
  const result = sanitizePaperclipAgent({ id: "a1", name: "Research", role: "worker", status: "active", adapterType: "claude", adapterConfig: { env: { SECRET: "never" } } });
  assert.deepEqual(result, { id: "a1", name: "Research", role: "worker", status: "active", adapterType: "claude" });
  assert.equal(JSON.stringify(result).includes("never"), false);
});
test("sanitizes issue objects to a narrow allowlist", () => {
  const result = sanitizePaperclipIssue({ id: "i1", identifier: "NEX-1", title: "Research", status: "todo", priority: 2, assigneeAgentId: "a1", description: "private" });
  assert.deepEqual(result, { id: "i1", identifier: "NEX-1", title: "Research", status: "todo", priority: 2, assigneeAgentId: "a1" });
});
test("extracts only known list envelopes", () => {
  assert.deepEqual(extractPaperclipList({ agents: [{ id: 1 }] }, "agents"), [{ id: 1 }]);
  assert.deepEqual(extractPaperclipList({ unexpected: [{ id: 1 }] }, "agents"), []);
});
