import test from "node:test";
import assert from "node:assert/strict";
import { OpenRouterRateLimitError, getWorkerRetryPlan } from "../supabase/functions/nexus-worker-runner/worker-runner-safety.ts";

test("daily free-model quota pauses for at least 24 hours and resets exhausted attempts", () => {
  const error = new OpenRouterRateLimitError("OpenRouter HTTP 429: free-models-per-day quota exceeded", 900);
  assert.deepEqual(getWorkerRetryPlan(error, 3, 3), {
    retry: true, delaySeconds: 86400, resetAttempts: true, dailyFreeQuota: true,
  });
});

test("daily quota still respects a longer provider retry-after", () => {
  const error = new OpenRouterRateLimitError("free-models-per-day quota exceeded", 172800);
  assert.equal(getWorkerRetryPlan(error, 3, 3).delaySeconds, 172800);
});

test("ordinary rate limits respect provider retry-after without resetting attempts", () => {
  const error = new OpenRouterRateLimitError("temporary request rate limit", 120);
  assert.deepEqual(getWorkerRetryPlan(error, 2, 3), {
    retry: true, delaySeconds: 120, resetAttempts: false, dailyFreeQuota: false,
  });
});

test("non-quota failures still exhaust at max attempts", () => {
  assert.equal(getWorkerRetryPlan(new Error("network timeout"), 3, 3).retry, false);
});

test("permanent errors never retry, including daily quota-like diagnostics", () => {
  const error = new OpenRouterRateLimitError("free-models-per-day quota exceeded", 900);
  assert.equal(getWorkerRetryPlan(error, 3, 3, true).retry, false);
});
