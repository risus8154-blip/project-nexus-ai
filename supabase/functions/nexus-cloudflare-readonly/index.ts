
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
      },
    });

  if (req.method !== "POST") {
    return json({ ok: false, error: "POST method required" }, 405);
  }

  try {
    const authHeader = req.headers.get("Authorization");

    if (!authHeader?.startsWith("Bearer ")) {
      return json({ ok: false, error: "Authentication required" }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const cloudflareToken = Deno.env.get("CLOUDFLARE_API_TOKEN");
    const cloudflareAccountId = Deno.env.get("CLOUDFLARE_ACCOUNT_ID");

    if (
      !supabaseUrl ||
      !supabaseAnonKey ||
      !cloudflareToken ||
      !cloudflareAccountId
    ) {
      return json({
        ok: false,
        error: "Required environment secrets are missing",
      }, 500);
    }

    // Verify the logged-in Supabase user.
    const userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: "GET",
      headers: {
        "Authorization": authHeader,
        "apikey": supabaseAnonKey,
      },
    });

    if (!userResponse.ok) {
      return json({ ok: false, error: "Invalid user session" }, 401);
    }

    const user = await userResponse.json();

    // Read-only Cloudflare Workers Scripts API.
    const cloudflareResponse = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${cloudflareAccountId}/workers/scripts`,
      {
        method: "GET",
        headers: {
          "Authorization": `Bearer ${cloudflareToken}`,
          "Content-Type": "application/json",
        },
      },
    );

    const cloudflareData = await cloudflareResponse.json();

    if (!cloudflareResponse.ok || cloudflareData.success !== true) {
      return json({
        ok: false,
        error: "Cloudflare API request failed",
        details: cloudflareData.errors ?? [],
      }, cloudflareResponse.status || 502);
    }

    const workers = (cloudflareData.result ?? []).map((worker: any) => ({
      name: worker.id ?? worker.name ?? null,
      created_on: worker.created_on ?? null,
      modified_on: worker.modified_on ?? null,
      compatibility_date: worker.compatibility_date ?? null,
    }));

    return json({
      ok: true,
      service: "NEXUS Cloudflare Read-Only Connector",
      user_id: user.id,
      workers_count: workers.length,
      workers,
      checked_at: new Date().toISOString(),
      permissions: "READ ONLY",
    });
  } catch (error) {
    return json({
      ok: false,
      error: "Internal server error",
      details: error instanceof Error ? error.message : "Unknown error",
    }, 500);
  }
});
