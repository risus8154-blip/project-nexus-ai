const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isNexusWorkerWakeup(message: unknown): boolean {
  if (!message || typeof message !== "object" || Array.isArray(message)) return false;
  const value = message as Record<string, unknown>;
  return value.type === "worker_wakeup" &&
    typeof value.task_id === "string" && UUID.test(value.task_id) &&
    typeof value.user_id === "string" && UUID.test(value.user_id);
}
