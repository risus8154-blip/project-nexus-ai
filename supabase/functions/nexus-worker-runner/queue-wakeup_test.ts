import { assertEquals } from "jsr:@std/assert@1";
import { isNexusWorkerWakeup } from "./queue-wakeup.ts";

Deno.test("accepts only bounded worker wake-up references", () => {
  assertEquals(isNexusWorkerWakeup({
    type: "worker_wakeup",
    task_id: "b3b3e2b4-6b6d-4c87-8d22-1c6f6c2e1a20",
    user_id: "a2a2e2b4-6b6d-4c87-8d22-1c6f6c2e1a20",
  }), true);
});

Deno.test("rejects unknown job types and malformed identifiers", () => {
  assertEquals(isNexusWorkerWakeup({ type: "run_code", code: "..." }), false);
  assertEquals(isNexusWorkerWakeup({ type: "worker_wakeup", task_id: "../../etc/passwd", user_id: "user" }), false);
  assertEquals(isNexusWorkerWakeup(null), false);
  assertEquals(isNexusWorkerWakeup(["worker_wakeup"]), false);
});
