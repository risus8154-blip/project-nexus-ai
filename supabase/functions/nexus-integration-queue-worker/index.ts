import { withSupabase } from "npm:@supabase/server@1";

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export default {
  fetch: withSupabase({ auth: "secret" }, async (req, ctx) => {
    if (req.method !== "POST") return json({ success: false, error: "POST required." }, 405);
    const admin = ctx.supabaseAdmin;
    if (!admin) return json({ success: false, error: "Admin client unavailable." }, 500);

    let body: Record<string, unknown> = {};
    try { body = asObject(await req.json()); }
    catch { return json({ success: false, error: "Invalid JSON body." }, 400); }
    if (body.action && body.action !== "run") return json({ success: false, error: "Only action=run is supported." }, 400);

    const batchSize = Math.min(Math.max(Number(body.batch_size) || 1, 1), 3);
    const { data, error: claimError } = await admin.rpc("nexus_claim_integration_jobs", { p_batch_size: batchSize });
    if (claimError) {
      console.error("NEXUS integration queue claim failed:", claimError.message);
      return json({ success: false, error: "Queue claim failed." }, 500);
    }
    const claimed = Array.isArray(data) ? data : [];
    if (!claimed.length) return json({ success: true, claimed_count: 0, processed_count: 0 });

    const valid = claimed.filter((item: any) =>
      item?.message?.type === "worker_wakeup" &&
      typeof item.message.task_id === "string" &&
      typeof item.message.user_id === "string"
    );

    let runnerResult: unknown = null;
    if (valid.length) {
      const { data: result, error } = await admin.functions.invoke("nexus-worker-runner", {
        body: { action: "run", batch_size: 3 },
      });
      if (error) {
        console.error("NEXUS worker invocation failed:", error.message);
        return json({ success: false, claimed_count: claimed.length, processed_count: 0,
          retry: "message left unacknowledged for visibility-timeout retry" }, 502);
      }
      runnerResult = result;
    }

    let archived = 0;
    for (const item of claimed) {
      const { error } = await admin.rpc("nexus_archive_integration_job", { p_message_id: item.msg_id });
      if (error) {
        console.error("NEXUS queue acknowledgement failed:", error.message);
        return json({ success: false, claimed_count: claimed.length, archived_count: archived,
          retry: "unacknowledged messages will become visible after the PGMQ visibility timeout" }, 500);
      }
      archived++;
    }
    return json({ success: true, claimed_count: claimed.length, processed_count: valid.length,
      rejected_count: claimed.length - valid.length, archived_count: archived, runner: runnerResult });
  }),
};
