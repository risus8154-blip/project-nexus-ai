import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "npm:@supabase/server@1";
import {
  fetchSplinterlandsBalances,
  SPLINTERLANDS_ADAPTER_VERSION,
} from "./splinterlands-readonly.ts";

const MAX_BATCH = 3;
const MONITOR_INTERVAL_SECONDS = 15 * 60;

function json(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function safeMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : "Game monitor failed.";
  return message.replace(/[\r\n\t]+/g, " ").slice(0, 700);
}

async function runTask(admin: any, task: Record<string, unknown>) {
  const id = typeof task.id === "string" ? task.id : "";
  const leaseToken = typeof task.lease_token === "string" ? task.lease_token : "";
  if (!id || !leaseToken) throw new Error("Leased task has no valid lease identity.");

  let success = false;
  let result: Record<string, unknown> = {};
  let errorMessage = "";
  let nextRunAt: string | null = null;

  try {
    if (task.action !== "read_status") {
      throw new Error("This runner executes read_status tasks only.");
    }
    if (task.game_slug !== "splinterlands-readonly") {
      throw new Error("No approved read-only adapter is installed for this game.");
    }
    const config = object(task.task_config);
    const registry = await admin
      .from("nexus_game_agent_registry")
      .select("adapter_version,automation_status,permitted_actions,active,evidence_expires_at")
      .eq("game_slug", "splinterlands-readonly")
      .maybeSingle();
    if (registry.error || !registry.data) {
      throw new Error("The read-only game registry entry is unavailable.");
    }
    if (
      registry.data.active !== true ||
      registry.data.automation_status !== "read_only" ||
      !Array.isArray(registry.data.permitted_actions) ||
      !registry.data.permitted_actions.includes("read_status") ||
      !registry.data.evidence_expires_at ||
      Date.parse(registry.data.evidence_expires_at) <= Date.now() ||
      registry.data.adapter_version !== SPLINTERLANDS_ADAPTER_VERSION
    ) {
      throw new Error("Publisher evidence or adapter permission is inactive or expired.");
    }
    const snapshot = await fetchSplinterlandsBalances(config.username);
    result = {
      game_slug: "splinterlands-readonly",
      adapter_version: SPLINTERLANDS_ADAPTER_VERSION,
      snapshot,
    };
    success = true;
    nextRunAt = new Date(Date.now() + MONITOR_INTERVAL_SECONDS * 1000).toISOString();
  } catch (error) {
    errorMessage = safeMessage(error);
  }

  const { data: finished, error: finishError } = await admin
    .schema("nexus_private")
    .rpc("nexus_finish_game_agent_task", {
      p_task_id: id,
      p_lease_token: leaseToken,
      p_success: success,
      p_result: result,
      p_error: errorMessage,
      p_next_run_at: nextRunAt,
      p_retry_delay_seconds: 300,
    });

  if (finishError) throw new Error("Could not safely finish task: " + finishError.message.slice(0, 250));
  if (finished !== true) throw new Error("Task lease expired or was replaced before completion.");

  return { ok: success, task_id: id, outcome: success ? "monitor_snapshot_saved" : "retry_scheduled", error: errorMessage || undefined };
}

const handler = withSupabase(
  { auth: ["secret"] },
  async (req, ctx) => {
    if (req.method !== "POST") return json({ ok: false, error: "POST required." }, 405);
    if (ctx.authMode !== "secret") return json({ ok: false, error: "Server scheduler authentication required." }, 401);
    const admin = ctx.supabaseAdmin;
    if (!admin) return json({ ok: false, error: "Server database context unavailable." }, 503);

    let body: Record<string, unknown> = {};
    try {
      const parsed = await req.json();
      body = object(parsed);
    } catch {
      return json({ ok: false, error: "A JSON request body is required." }, 400);
    }
    if (body.action !== "run") return json({ ok: false, error: "Only action=run is supported." }, 400);

    const { data: tasks, error } = await admin
      .schema("nexus_private")
      .rpc("nexus_claim_due_game_agent_tasks", { p_limit: MAX_BATCH });
    if (error) return json({ ok: false, error: "Could not claim monitor tasks: " + error.message.slice(0, 250) }, 503);

    const outcomes: Array<Record<string, unknown>> = [];
    for (const task of Array.isArray(tasks) ? tasks : []) {
      try {
        outcomes.push(await runTask(admin, task as Record<string, unknown>));
      } catch (error) {
        outcomes.push({
          ok: false,
          task_id: typeof task?.id === "string" ? task.id : undefined,
          error: safeMessage(error),
        });
      }
    }

    return json({
      ok: outcomes.every(item => item.ok === true),
      service: "NEXUS Game Agent Runner",
      execution_mode: "scheduled_read_only_monitoring",
      claimed: outcomes.length,
      outcomes,
      notice: "This runner reads public account balance data only. It does not register accounts, play battles, claim rewards, submit transactions or bypass game restrictions.",
      observed_at: new Date().toISOString(),
    });
  },
);

export default { fetch: handler };
