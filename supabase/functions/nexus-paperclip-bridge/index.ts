import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "jsr:@supabase/server@^1";
import {
  extractPaperclipList,
  normalizePaperclipBaseUrl,
  sanitizePaperclipAgent,
  sanitizePaperclipIssue,
} from "../_shared/paperclip-bridge-policy.mjs";

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function paperclipGet(baseUrl: string, path: string, token: string) {
  const response = await fetch(baseUrl + path, {
    method: "GET",
    headers: { Authorization: "Bearer " + token, Accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("PAPERCLIP_UPSTREAM_HTTP_" + response.status);
  const text = await response.text();
  if (text.length > 1_000_000) throw new Error("PAPERCLIP_UPSTREAM_RESPONSE_TOO_LARGE");
  try { return JSON.parse(text); } catch { throw new Error("PAPERCLIP_UPSTREAM_INVALID_JSON"); }
}

export default {
  fetch: withSupabase({ auth: ["user"] }, async (req, ctx) => {
    if (req.method !== "POST") return json({ ok: false, error: "POST required." }, 405);
    if (ctx.authMode !== "user") return json({ ok: false, error: "Sign-in required." }, 401);

    const { data: authData, error: authError } = await ctx.supabase.auth.getUser();
    const userId = authData?.user?.id;
    if (authError || !userId) return json({ ok: false, error: "User authentication failed." }, 401);

    let body: Record<string, unknown> = {};
    try {
      const parsed = await req.json();
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) body = parsed;
    } catch { return json({ ok: false, error: "JSON body required." }, 400); }
    if (body.action !== "status") return json({ ok: false, error: "Only read-only action=status is supported." }, 400);

    const { data: mapping, error: mappingError } = await ctx.supabase
      .from("nexus_paperclip_company_map")
      .select("paperclip_company_id,connection_enabled")
      .eq("user_id", userId)
      .maybeSingle();
    if (mappingError) return json({ ok: false, connection: "unavailable", error: "Connection mapping could not be verified." }, 503);
    if (!mapping?.connection_enabled || !mapping.paperclip_company_id) {
      return json({ ok: true, connection: "disconnected", readOnly: true, agents: [], issues: [], message: "Paperclip is not connected for this account." });
    }

    if (Deno.env.get("PAPERCLIP_ENABLED") !== "true") {
      return json({ ok: true, connection: "not_configured", readOnly: true, agents: [], issues: [], message: "Paperclip bridge is disabled by server configuration." });
    }
    const baseUrl = normalizePaperclipBaseUrl(Deno.env.get("PAPERCLIP_BASE_URL") || "");
    const token = Deno.env.get("PAPERCLIP_BOARD_API_KEY") || "";
    if (!baseUrl || !token.startsWith("pcp_board_")) {
      return json({ ok: false, connection: "configuration_error", error: "Paperclip server configuration is incomplete or invalid." }, 503);
    }

    try {
      const healthResponse = await fetch(baseUrl + "/api/health", {
        headers: { Accept: "application/json" }, redirect: "error", signal: AbortSignal.timeout(6000),
      });
      if (!healthResponse.ok) throw new Error("PAPERCLIP_HEALTH_HTTP_" + healthResponse.status);
      const companyId = encodeURIComponent(mapping.paperclip_company_id);
      const [company, agentPayload, issuePayload] = await Promise.all([
        paperclipGet(baseUrl, "/api/companies/" + companyId, token),
        paperclipGet(baseUrl, "/api/companies/" + companyId + "/agents", token),
        paperclipGet(baseUrl, "/api/companies/" + companyId + "/issues?limit=20", token),
      ]);
      if (!company || company.id !== mapping.paperclip_company_id) {
        return json({ ok: false, connection: "identity_mismatch", error: "Paperclip company identity did not match the provisioned account mapping." }, 403);
      }
      const agents = extractPaperclipList(agentPayload, "agents").map(sanitizePaperclipAgent).filter(Boolean).slice(0, 50);
      const issues = extractPaperclipList(issuePayload, "issues").map(sanitizePaperclipIssue).filter(Boolean).slice(0, 20);
      return json({
        ok: true,
        connection: "connected",
        readOnly: true,
        company: { id: company.id, name: typeof company.name === "string" ? company.name.slice(0, 120) : "Paperclip company", status: typeof company.status === "string" ? company.status : "unknown" },
        agents,
        issues,
        observedAt: new Date().toISOString(),
      });
    } catch (error) {
      const code = error instanceof Error ? error.message : "PAPERCLIP_UPSTREAM_ERROR";
      const timeout = code.includes("Timeout") || code.includes("timed out");
      return json({ ok: false, connection: "unavailable", error: timeout ? "Paperclip server timed out." : "Paperclip server could not be verified.", diagnostic: /^[A-Z0-9_]+$/.test(code) ? code : "PAPERCLIP_UPSTREAM_ERROR" }, 503);
    }
  }),
};
