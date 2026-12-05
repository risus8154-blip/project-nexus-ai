export function getWorkerRetryPlan(error, attemptCount, maxAttempts, permanent = false) {
  const rateLimited = error?.name === "OpenRouterRateLimitError";
  const message = error instanceof Error ? error.message : String(error ?? "");
  const dailyFreeQuota = rateLimited &&
    /free-models-per-day|free model(?:s)?[^.]{0,80}per day|daily[^.]{0,80}free[- ]model quota/i.test(message);
  const providerDelay = rateLimited && Number.isFinite(error.retryAfterSeconds)
    ? Math.max(0, error.retryAfterSeconds)
    : 0;
  const delaySeconds = dailyFreeQuota
    ? Math.max(86_400, providerDelay)
    : providerDelay || Math.min(900, 15 * (2 ** Math.min(Math.max(attemptCount - 1, 0), 6)));
  return {
    retry: !permanent && (attemptCount < maxAttempts || dailyFreeQuota),
    delaySeconds,
    resetAttempts: dailyFreeQuota,
    dailyFreeQuota,
  };
}
