import test from "node:test";
import assert from "node:assert/strict";
import { getWorkerRetryPlan } from "../supabase/functions/nexus-worker-runner/retry-policy.mjs";

function rateLimit(message, retryAfterSeconds) {
  return Object.assign(new Error(message), { name: "OpenRouterRateLimitError", retryAfterSeconds });
}

test("daily free-model quota pauses for at least 24 hours and resets exhausted attempts", () => {
  assert.deepEqual(getWorkerRetryPlan(rateLimit("OpenRouter HTTP 429: free-models-per-day quota exceeded", 900), 3, 3), {
    retry: true, delaySeconds: 86400, resetAttempts: true, dailyFreeQuota: true,
  });
});

test("daily quota still respects a longer provider retry-after", () => {
  assert.equal(getWorkerRetryPlan(rateLimit("free-models-per-day quota exceeded", 172800), 3, 3).delaySeconds, 172800);
});

test("ordinary rate limits respect provider retry-after without resetting attempts", () => {
  assert.deepEqual(getWorkerRetryPlan(rateLimit("temporary request rate limit", 120), 2, 3), {
    retry: true, delaySeconds: 120, resetAttempts: false, dailyFreeQuota: false,
  });
});

test("non-quota failures still exhaust at max attempts", () => {
  assert.equal(getWorkerRetryPlan(new Error("network timeout"), 3, 3).retry, false);
});

test("permanent errors never retry, including daily quota-like diagnostics", () => {
  assert.equal(getWorkerRetryPlan(rateLimit("free-models-per-day quota exceeded", 900), 3, 3, true).retry, false);
});
