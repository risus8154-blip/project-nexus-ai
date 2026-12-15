
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "jsr:@supabase/server@^1";
import { createClient } from "npm:@supabase/supabase-js@2";

console.info("NEXUS Model Discovery started");

export default {
  fetch: withSupabase(
    { auth: ["user", "secret"] },
    async (req, ctx) => {
      if (req.method !== "POST") {
        return Response.json(
          { error: "POST method required" },
          { status: 405 }
        );
      }

      try {
        const supabaseUrl = Deno.env.get("SUPABASE_URL");
        const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

        if (!supabaseUrl || !serviceKey) {
          return Response.json({
            error: "Supabase server configuration missing"
          }, { status: 500 });
        }

        const db = createClient(supabaseUrl, serviceKey, {
          auth: {
            persistSession: false,
            autoRefreshToken: false
          }
        });

        const discovered = [];

        // Hugging Face discovery
        const hfResponse = await fetch(
          "https://huggingface.co/api/models?sort=lastModified&direction=-1&limit=25"
        );

        if (hfResponse.ok) {
          const models = await hfResponse.json();

          for (const model of models) {
            const tags = model.tags || [];
            const licenseTag = tags.find(
              (tag: string) => tag.startsWith("license:")
            );

            discovered.push({
              model_name: model.id,
              provider: "Hugging Face",
              source_url: `https://huggingface.co/${model.id}`,
              model_type: model.pipeline_tag || "AI model",
              license: licenseTag
                ? licenseTag.replace("license:", "")
                : "unknown",
              free_api_available: false,
              security_status: "pending",
              discovery_status: "discovered",
              last_checked_at: new Date().toISOString()
            });
          }
        }

        // GitHub discovery
        const ghResponse = await fetch(
          "https://api.github.com/search/repositories?q=topic%3Allm&sort=updated&order=desc&per_page=25",
          {
            headers: {
              "Accept": "application/vnd.github+json",
              "User-Agent": "NEXUS-AI-Discovery"
            }
          }
        );

        if (ghResponse.ok) {
          const result = await ghResponse.json();

          for (const repo of result.items || []) {
            discovered.push({
              model_name: repo.full_name,
              provider: "GitHub",
              source_url: repo.html_url,
              model_type: "AI repository",
              license: repo.license?.spdx_id || "unknown",
              free_api_available: false,
              security_status: "pending",
              discovery_status: "discovered",
              last_checked_at: new Date().toISOString()
            });
          }
        }

        if (discovered.length === 0) {
          return Response.json({
            success: false,
            message: "No models discovered. Check source availability."
          }, { status: 503 });
        }

        const { error } = await db
          .from("nexus_ai_models")
          .upsert(discovered, {
            onConflict: "model_name,provider"
          });

        if (error) {
          console.error("Database error:", error.message);
          return Response.json({
            error: "Could not save discovered models"
          }, { status: 500 });
        }

        return Response.json({
          success: true,
          discovered: discovered.length,
          sources: ["Hugging Face", "GitHub"],
          message: "NEXUS model discovery completed"
        });

      } catch (error) {
        console.error("Discovery error:", error);
        return Response.json({
          error: "Model discovery failed"
        }, { status: 500 });
      }
    }
  )
};
