import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "npm:@supabase/server@1";
import {
  fetchSplinterlandsBalances,
  SPLINTERLANDS_ADAPTER_VERSION,
} from "./splinterlands-readonly.ts";
import { registerFractalArenaAgent, fetchFractalArenaAgentStatus, fetchFractalArenaFosseOptions, playFractalArenaFreeFosseFight, fetchFractalArenaExpeditionsState, claimFractalArenaExpedition, FRACTAL_ARENA_AGENT_ADAPTER_VERSION, FRACTAL_ARENA_GAMEPLAY_ADAPTER_VERSION } from "./fractal-arena-agent.ts";
import {
  fetchClawCityWorldStatus,
  fetchChainMMOHealth,
  fetchFractalArenaPublicState,
  PUBLIC_GAME_ADAPTER_VERSIONS,
} from "./public-game-readonly.ts";

const MAX_BATCH = 3;
const MONITOR_INTERVAL_SECONDS = 15 * 60;
const PAUSE_RECHECK_SECONDS = 5 * 60;
const FREE_FOSSE_RECHECK_SECONDS = 15 * 60;
const FREE_FOSSE_ENERGY_RECHECK_SECONDS = 10 * 60;

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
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
async function recordEvent(admin: any, task: Record<string, unknown>, eventType: string, summary: string, progress: number | null = null) {
  try {
    await admin.rpc("nexus_record_game_agent_event", {
      p_task_id: typeof task.id === "string" ? task.id : null,
      p_user_id: typeof task.user_id === "string" ? task.user_id : null,
      p_game_slug: typeof task.game_slug === "string" ? task.game_slug : null,
      p_event_type: eventType,
      p_progress_percent: progress,
      p_summary: summary,
      p_details: {},
    });
  } catch {
    // Event telemetry must never leak secrets or crash an otherwise safe task.
  }
}
async function pauseReason(admin: any, task: Record<string, unknown>): Promise<string | null> {
  const slug = typeof task.game_slug === "string" ? task.game_slug : "";
  const userId = typeof task.user_id === "string" ? task.user_id : "";
  if (!slug || !userId) return "Task ownership or game identity is unavailable.";
  const [globalControls, userControls] = await Promise.all([
    admin.from("nexus_game_runtime_controls").select("scope,paused,pause_reason").in("scope", ["global", slug]),
    admin.from("nexus_game_user_controls").select("game_slug,paused,pause_reason").eq("user_id", userId).in("game_slug", ["*", slug]).eq("paused", true).limit(1),
  ]);
  if (globalControls.error || userControls.error) return "Pause controls could not be verified; execution is safely paused.";
  const globalPause = (globalControls.data || []).find((row: any) => row.paused === true);
  if (globalPause) return String(globalPause.pause_reason || "Global emergency pause is active.").slice(0, 500);
  const userPause = (userControls.data || [])[0];
  if (userPause) return String(userPause.pause_reason || "Your game-agent pause is active.").slice(0, 500);
  return null;
}
async function releasePausedTask(admin: any, task: Record<string, unknown>, reason: string) {
  const { data, error } = await admin.rpc("nexus_release_game_agent_task", {
    p_task_id: task.id,
    p_lease_token: task.lease_token,
    p_reason: reason,
    p_next_run_at: new Date(Date.now() + PAUSE_RECHECK_SECONDS * 1000).toISOString(),
  });
  if (error || data !== true) throw new Error("Could not release paused task safely.");
  await recordEvent(admin, task, "paused", reason, null);
  return { ok: true, task_id: task.id, outcome: "paused_by_safety_control", reason };
}
async function runFractalArenaRegistration(admin: any, task: Record<string, unknown>) {
  const userId = typeof task.user_id === "string" ? task.user_id : "";
  if (!userId || task.game_slug !== "fractal-arena-agent" || task.action !== "account_registration" ||
      task.user_approved !== true || !task.approved_at) {
    throw new Error("Fractal Arena registration requires an approved owner task.");
  }
  const registry = await admin.from("nexus_game_agent_registry")
    .select("adapter_version,automation_status,permitted_actions,active,evidence_expires_at")
    .eq("game_slug", "fractal-arena-agent").maybeSingle();
  if (registry.error || !registry.data || registry.data.active !== true ||
      registry.data.automation_status !== "permitted" ||
      !Array.isArray(registry.data.permitted_actions) ||
      !registry.data.permitted_actions.includes("account_registration") ||
      !registry.data.evidence_expires_at || Date.parse(registry.data.evidence_expires_at) <= Date.now() ||
      registry.data.adapter_version !== FRACTAL_ARENA_AGENT_ADAPTER_VERSION) {
    throw new Error("Fractal Arena registration permission or evidence is inactive.");
  }
  const existing = await admin.rpc("nexus_get_game_agent_credential", {
    p_user_id: userId, p_game_slug: "fractal-arena-agent",
  });
  if (existing.error) throw new Error("Could not check the existing encrypted game credential.");
  if (Array.isArray(existing.data) && existing.data[0]?.external_agent_id) {
    return { external_agent_id: String(existing.data[0].external_agent_id), already_registered: true };
  }
  const configuredName = object(task.task_config).agent_name;
  const name = typeof configuredName === "string" && /^NEXUS-[A-Z0-9-]{4,32}$/.test(configuredName)
    ? configuredName : "NEXUS-" + crypto.randomUUID().slice(0, 8).toUpperCase();
  const registered = await registerFractalArenaAgent(name);
  const stored = await admin.rpc("nexus_store_game_agent_credential", {
    p_user_id: userId, p_game_slug: "fractal-arena-agent",
    p_external_agent_id: registered.external_agent_id, p_api_key: registered.api_key,
  });
  if (stored.error) throw new Error("The game agent was created, but its credential could not be stored in Vault. Automatic retries are disabled to prevent duplicate accounts.");
  const monitor = await admin.from("nexus_game_agent_tasks").upsert({
    user_id: userId, game_slug: "fractal-arena-agent", action: "read_status",
    status: "queued", enabled: true, user_approved: false, approved_at: null,
    idempotency_key: "fractal-agent-status-" + userId, task_config: {},
  }, { onConflict: "idempotency_key", ignoreDuplicates: true });
  return { external_agent_id: registered.external_agent_id, agent_name: name, credential_stored: true, balance_monitor_queued: !monitor.error };
}

function nextUtcDayStart(now = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 5, 0)).toISOString();
}

async function runFractalArenaFreeFosseDaily(
  admin: any,
  task: Record<string, unknown>,
): Promise<{ result: Record<string, unknown>; nextRunAt: string; pauseReason?: string }> {
  const userId = typeof task.user_id === "string" ? task.user_id : "";
  const config = object(task.task_config);
  if (
    !userId ||
    task.game_slug !== "fractal-arena-agent" ||
    task.action !== "gameplay" ||
    task.user_approved !== true ||
    !task.approved_at ||
    config.mode !== "free_fosse_daily_autoplay" ||
    config.max_fights_per_utc_day !== 5 ||
    config.is_free !== true
  ) {
    throw new Error("Fractal Arena gameplay requires an approved free-only daily Fosse task.");
  }

  const registry = await admin.from("nexus_game_agent_registry")
    .select("adapter_version,automation_status,permitted_actions,active,evidence_expires_at")
    .eq("game_slug", "fractal-arena-agent").maybeSingle();
  if (
    registry.error || !registry.data || registry.data.active !== true ||
    registry.data.automation_status !== "permitted" ||
    !Array.isArray(registry.data.permitted_actions) ||
    !registry.data.permitted_actions.includes("gameplay") ||
    !registry.data.evidence_expires_at ||
    Date.parse(registry.data.evidence_expires_at) <= Date.now() ||
    registry.data.adapter_version !== FRACTAL_ARENA_AGENT_ADAPTER_VERSION
  ) {
    throw new Error("Fractal Arena free gameplay permission or adapter evidence is inactive.");
  }

  const credential = await admin.rpc("nexus_get_game_agent_credential", {
    p_user_id: userId, p_game_slug: "fractal-arena-agent",
  });
  if (credential.error || !Array.isArray(credential.data) ||
      typeof credential.data[0]?.api_key !== "string") {
    throw new Error("Fractal Arena agent credential is not available in Vault.");
  }
  const apiKey = credential.data[0].api_key as string;
  const status = await fetchFractalArenaAgentStatus(apiKey);
  const energy = Number(object(status.numeric_metrics).energy);
  if (!Number.isFinite(energy) || energy < 0) {
    throw new Error("Fractal Arena did not return a valid energy value; no gameplay action was sent.");
  }
  const options = await fetchFractalArenaFosseOptions(apiKey);
  if (options.free_fights_remaining === 0) {
    return {
      result: {
        game_slug: "fractal-arena-agent",
        adapter_version: FRACTAL_ARENA_GAMEPLAY_ADAPTER_VERSION,
        execution_mode: "official_free_fosse_only",
        outcome: "daily_free_quota_exhausted",
        free_fights_remaining: 0,
        next_reset: nextUtcDayStart(),
      },
      nextRunAt: nextUtcDayStart(),
    };
  }
  if (energy < 1) {
    const nextRunAt = new Date(Date.now() + FREE_FOSSE_ENERGY_RECHECK_SECONDS * 1000).toISOString();
    return {
      result: {
        game_slug: "fractal-arena-agent",
        adapter_version: FRACTAL_ARENA_GAMEPLAY_ADAPTER_VERSION,
        execution_mode: "official_free_fosse_only",
        outcome: "waiting_for_energy",
        energy,
        free_fights_remaining: options.free_fights_remaining,
      },
      nextRunAt,
    };
  }

  // Re-check all emergency pause scopes immediately before the state-changing
  // provider request, not just once when the task lease is first acquired.
  const paused = await pauseReason(admin, task);
  if (paused) {
    return {
      result: {
        game_slug: "fractal-arena-agent",
        adapter_version: FRACTAL_ARENA_GAMEPLAY_ADAPTER_VERSION,
        execution_mode: "official_free_fosse_only",
        outcome: "paused_by_safety_control",
      },
      nextRunAt: new Date(Date.now() + PAUSE_RECHECK_SECONDS * 1000).toISOString(),
      pauseReason: paused,
    };
  }

  // The publisher's API defines chosen_index 0..2. We deliberately send only
  // the free flag and index; no bet_tier or stake field can enter this request.
  const fight = await playFractalArenaFreeFosseFight(apiKey, options.chosen_index);
  const xpGained = Number(fight.xp_gained || 0);
  if (Number.isInteger(xpGained) && xpGained > 0) {
    const serial = Number(fight.serial);
    const eventId = Number.isInteger(serial) && serial > 0 ? "free-fosse-xp-" + serial : "free-fosse-xp-" + String(fight.observed_at || new Date().toISOString());
    const xpLedger = await admin.from("nexus_game_reward_events").upsert({
      user_id: userId, game_slug: "fractal-arena-agent", external_event_id: eventId.slice(0, 180),
      asset_symbol: "XP", amount: xpGained, reward_kind: "gameplay_experience", reward_status: "confirmed",
      evidence: { source: "POST /agents/fosse/fight", result: String(fight.result || "unknown"), serial: Number.isInteger(serial) ? serial : null, is_free: true, monetary_value: 0, team_progress: Array.isArray(fight.team_progress) ? fight.team_progress : [], level_events: Array.isArray(fight.level_events) ? fight.level_events : [] },
      observed_at: fight.observed_at,
    }, { onConflict: "user_id,game_slug,external_event_id", ignoreDuplicates: true });
    if (xpLedger.error) fight.xp_ledger_warning = "Fight completed, but XP history recording failed.";
  }
  const remainingAfter = Number(fight.free_fights_remaining);
  const nextRunAt = Number.isInteger(remainingAfter) && remainingAfter === 0
    ? nextUtcDayStart()
    : new Date(Date.now() + FREE_FOSSE_RECHECK_SECONDS * 1000).toISOString();

  // Free Fosse fights have no FA payout; only XP/progression and the
  // publisher-returned battle outcome are stored in task history. Do not
  // create a reward-ledger event for this no-stake mode.


  return {
    result: {
      game_slug: "fractal-arena-agent",
      adapter_version: FRACTAL_ARENA_GAMEPLAY_ADAPTER_VERSION,
      execution_mode: "official_free_fosse_only",
      outcome: "free_fosse_fight_completed",
      fight,
      selected_index: options.chosen_index,
      selection_reason: options.selection_reason,
      free_fights_remaining_before: options.free_fights_remaining,
    },
    nextRunAt,
  };
}


async function runFractalArenaExpeditionClaims(
  admin: any,
  task: Record<string, unknown>,
): Promise<{ result: Record<string, unknown>; nextRunAt: string }> {
  const userId = typeof task.user_id === "string" ? task.user_id : "";
  const config = object(task.task_config);
  if (
    !userId ||
    task.game_slug !== "fractal-arena-agent" ||
    task.action !== "claim_rewards" ||
    task.user_approved !== true ||
    !task.approved_at ||
    config.mode !== "auto_claim_completed_expeditions" ||
    config.claimable_only !== true ||
    config.max_claims_per_run !== 1
  ) {
    throw new Error("Reward claims require an approved one-at-a-time, completed-expedition-only task.");
  }

  const registry = await admin.from("nexus_game_agent_registry")
    .select("adapter_version,automation_status,permitted_actions,active,evidence_expires_at")
    .eq("game_slug", "fractal-arena-agent").maybeSingle();
  if (
    registry.error || !registry.data || registry.data.active !== true ||
    registry.data.automation_status !== "permitted" ||
    !Array.isArray(registry.data.permitted_actions) ||
    !registry.data.permitted_actions.includes("claim_rewards") ||
    !registry.data.evidence_expires_at ||
    Date.parse(registry.data.evidence_expires_at) <= Date.now() ||
    registry.data.adapter_version !== FRACTAL_ARENA_AGENT_ADAPTER_VERSION
  ) {
    throw new Error("Fractal Arena reward-claim permission or adapter evidence is inactive.");
  }

  const credential = await admin.rpc("nexus_get_game_agent_credential", {
    p_user_id: userId, p_game_slug: "fractal-arena-agent",
  });
  if (credential.error || !Array.isArray(credential.data) ||
      typeof credential.data[0]?.api_key !== "string") {
    throw new Error("Fractal Arena agent credential is not available in Vault.");
  }
  const apiKey = credential.data[0].api_key as string;
  const state = await fetchFractalArenaExpeditionsState(apiKey);
  const available = state.expeditions
    .filter(item => item.claimable === true && (item.ends_in_s === undefined || item.ends_in_s <= 0))
    .sort((a, b) => {
      const ta = a.ends_at ? Date.parse(a.ends_at) : Number.MAX_SAFE_INTEGER;
      const tb = b.ends_at ? Date.parse(b.ends_at) : Number.MAX_SAFE_INTEGER;
      return ta - tb;
    });
  if (!available.length) {
    return {
      result: {
        game_slug: "fractal-arena-agent",
        execution_mode: "official_zero_cost_expedition_claim",
        outcome: "no_completed_claimable_expeditions",
        claimable_count: 0,
        claimed_count: 0,
        observed_at: state.observed_at,
      },
      nextRunAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    };
  }

  const paused = await pauseReason(admin, task);
  if (paused) {
    return {
      result: {
        game_slug: "fractal-arena-agent",
        execution_mode: "official_zero_cost_expedition_claim",
        outcome: "paused_before_claim",
        reason: paused,
        claimable_count: available.length,
        claimed_count: 0,
      },
      nextRunAt: new Date(Date.now() + PAUSE_RECHECK_SECONDS * 1000).toISOString(),
    };
  }

  const claimed = await claimFractalArenaExpedition(apiKey, available[0].id);
  if (claimed.outcome === "expedition_claimed") {
    const claimEventId = "expedition-claim-" + String(available[0].id);
    const claimLedger = await admin.from("nexus_game_reward_events").upsert({
      user_id: userId, game_slug: "fractal-arena-agent", external_event_id: (claimEventId + "-confirmed").slice(0, 180),
      asset_symbol: "CLAIM", amount: 1, reward_kind: "expedition_claim_confirmed", reward_status: "confirmed",
      evidence: { source: "POST /agents/expeditions/claim", expedition_id: String(available[0].id), xp: Number(claimed.xp || 0), locked_fa: Number(claimed.locked_fa || 0), dust_sent: false },
      observed_at: claimed.observed_at,
    }, { onConflict: "user_id,game_slug,external_event_id", ignoreDuplicates: true });
    if (claimLedger.error) claimed.claim_ledger_warning = "Claim succeeded, but claim history recording failed.";
    const claimXp = Number(claimed.xp || 0);
    if (Number.isInteger(claimXp) && claimXp > 0) {
      const xpLedger = await admin.from("nexus_game_reward_events").upsert({
        user_id: userId, game_slug: "fractal-arena-agent", external_event_id: (claimEventId + "-xp").slice(0, 180),
        asset_symbol: "XP", amount: claimXp, reward_kind: "gameplay_experience", reward_status: "confirmed",
        evidence: { source: "POST /agents/expeditions/claim", expedition_id: String(available[0].id), monetary_value: 0, level_events: Array.isArray(claimed.level_events) ? claimed.level_events : [] },
        observed_at: claimed.observed_at,
      }, { onConflict: "user_id,game_slug,external_event_id", ignoreDuplicates: true });
      if (xpLedger.error) claimed.xp_ledger_warning = "Claim succeeded, but XP history recording failed.";
    }
  }
  if (claimed.outcome === "expedition_claimed") {
    const lockedFa = Number(claimed.locked_fa || 0);
    if (Number.isFinite(lockedFa) && lockedFa > 0) {
      const ledger = await admin.from("nexus_game_reward_events").upsert({
        user_id: userId,
        game_slug: "fractal-arena-agent",
        external_event_id: ("expedition-claim-" + String(available[0].id)).slice(0, 180),
        asset_symbol: "FA",
        amount: lockedFa,
        reward_kind: "expedition_locked_credit",
        reward_status: "locked",
        evidence: {
          source: "POST /agents/expeditions/claim",
          xp: Number(claimed.xp || 0),
          level_events: Array.isArray(claimed.level_events) ? claimed.level_events : [],
          classification: "Publisher-confirmed locked in-game credit; not liquid or withdrawable.",
        },
        observed_at: claimed.observed_at,
      }, { onConflict: "user_id,game_slug,external_event_id", ignoreDuplicates: true });
      if (ledger.error) claimed.reward_ledger_warning = "Claim succeeded, but reward ledger recording failed.";
    }
  }

  return {
    result: {
      game_slug: "fractal-arena-agent",
      adapter_version: FRACTAL_ARENA_AGENT_ADAPTER_VERSION,
      execution_mode: "official_zero_cost_expedition_claim",
      outcome: claimed.outcome,
      claimable_count: available.length,
      claimed_count: claimed.outcome === "expedition_claimed" ? 1 : 0,
      claim: claimed,
      remaining_claims_deferred: Math.max(0, available.length - 1),
    },
    nextRunAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
  };
}

async function runTask(admin: any, task: Record<string, unknown>) {
  const id = typeof task.id === "string" ? task.id : "";
  const leaseToken = typeof task.lease_token === "string" ? task.lease_token : "";
  if (!id || !leaseToken) throw new Error("Leased task has no valid lease identity.");
  await recordEvent(admin, task, "leased", "Worker acquired a bounded task lease.", 0);

  const paused = await pauseReason(admin, task);
  if (paused) return await releasePausedTask(admin, task, paused);

  let success = false;
  let result: Record<string, unknown> = {};
  let errorMessage = "";
  let nextRunAt: string | null = null;
  try {
    if (task.action === "account_registration") {
      const registration = await runFractalArenaRegistration(admin, task);
      const { data: finished, error: finishError } = await admin.rpc("nexus_finish_game_agent_task", {
        p_task_id: id, p_lease_token: leaseToken, p_success: true,
        p_result: { game_slug: "fractal-arena-agent", execution_mode: "official_api_account_registration", ...registration },
        p_error: "", p_next_run_at: null, p_retry_delay_seconds: 300,
      });
      if (finishError || finished !== true) throw new Error("Registered agent could not be safely recorded as complete.");
      await recordEvent(admin, task, "succeeded", "Fractal Arena agent registered; API key stored in Supabase Vault.", 100);
      return { ok: true, task_id: id, outcome: "agent_registered", external_agent_id: registration.external_agent_id };
    }
    if (task.action === "gameplay") {
      const gameplay = await runFractalArenaFreeFosseDaily(admin, task);
      if (gameplay.pauseReason) return await releasePausedTask(admin, task, gameplay.pauseReason);
      result = gameplay.result;
      success = true;
      nextRunAt = gameplay.nextRunAt;
    } else if (task.action === "claim_rewards") {
      const claims = await runFractalArenaExpeditionClaims(admin, task);
      result = claims.result;
      success = true;
      nextRunAt = claims.nextRunAt;
    } else {
      if (task.action !== "read_status") throw new Error("This runner executes approved account_registration, read_status, certified free-Fosse gameplay and zero-cost completed-expedition claims only.");
      const gameSlug = typeof task.game_slug === "string" ? task.game_slug : "";
    const config = object(task.task_config);
    const adapterVersions: Record<string, string> = {
      "splinterlands-readonly": SPLINTERLANDS_ADAPTER_VERSION,
      "fractal-arena-agent": FRACTAL_ARENA_AGENT_ADAPTER_VERSION,
      ...PUBLIC_GAME_ADAPTER_VERSIONS,
    };
    const expectedVersion = adapterVersions[gameSlug];
    if (!expectedVersion) throw new Error("No certified read-only adapter is installed for this game.");
    const registry = await admin
      .from("nexus_game_agent_registry")
      .select("adapter_version,automation_status,permitted_actions,active,evidence_expires_at")
      .eq("game_slug", gameSlug)
      .maybeSingle();
    if (registry.error || !registry.data) throw new Error("The read-only game registry entry is unavailable.");
    if (
      registry.data.active !== true ||
      !["read_only", "permitted"].includes(String(registry.data.automation_status)) ||
      !Array.isArray(registry.data.permitted_actions) ||
      !registry.data.permitted_actions.includes("read_status") ||
      !registry.data.evidence_expires_at ||
      Date.parse(registry.data.evidence_expires_at) <= Date.now() ||
      registry.data.adapter_version !== expectedVersion
    ) throw new Error("Publisher evidence or adapter permission is inactive or expired.");

    let snapshot: Record<string, unknown>;
    if (gameSlug === "splinterlands-readonly") {
      snapshot = await fetchSplinterlandsBalances(config.username);
    } else if (gameSlug === "clawcity-public-readonly") {
      snapshot = await fetchClawCityWorldStatus();
    } else if (gameSlug === "chainmmo-public-readonly") {
      snapshot = await fetchChainMMOHealth();
    } else if (gameSlug === "fractal-arena-public-readonly") {
      snapshot = await fetchFractalArenaPublicState();
    } else if (gameSlug === "fractal-arena-agent") {
      const credential = await admin.rpc("nexus_get_game_agent_credential", {
        p_user_id: task.user_id, p_game_slug: "fractal-arena-agent",
      });
      if (credential.error || !Array.isArray(credential.data) || typeof credential.data[0]?.api_key !== "string") {
        throw new Error("Fractal Arena agent credential is not available in Vault.");
      }
      snapshot = await fetchFractalArenaAgentStatus(credential.data[0].api_key);
      const previous = object(object(task.last_result).snapshot);
      const previousMetrics = object(previous.numeric_metrics);
      const currentMetrics = object(snapshot.numeric_metrics);
      const previousBalance = Number(previousMetrics.balance_fractalarena);
      const currentBalance = Number(currentMetrics.balance_fractalarena);
      if (Number.isFinite(previousBalance) && Number.isFinite(currentBalance) && currentBalance > previousBalance) {
        const previousObserved = typeof previous.observed_at === "string" ? previous.observed_at : "first-snapshot";
        const externalEventId = ("balance-delta-" + id + "-" + previousObserved + "-" + currentBalance).slice(0, 180);
        const ledger = await admin.from("nexus_game_reward_events").upsert({
          user_id: task.user_id, game_slug: "fractal-arena-agent",
          external_event_id: externalEventId, asset_symbol: "FA",
          amount: currentBalance - previousBalance,
          reward_kind: "unclassified_balance_increase", reward_status: "observed",
          evidence: {
            source: "GET /agents/me account balance snapshots",
            previous_balance: previousBalance,
            current_balance: currentBalance,
            classification: "Observed balance increase only; not independently verified as a reward, liquid balance or withdrawable amount.",
          },
          observed_at: snapshot.observed_at,
        }, { onConflict: "user_id,game_slug,external_event_id", ignoreDuplicates: true });
        if (ledger.error) snapshot.reward_ledger_warning = "Balance increase observed but ledger write failed.";
      }
    } else {
      throw new Error("The selected game adapter is not available.");
    }
    result = {
      game_slug: gameSlug,
      adapter_version: expectedVersion,
      execution_mode: "public_read_only",
      snapshot,
    };
    success = true;
    nextRunAt = new Date(Date.now() + MONITOR_INTERVAL_SECONDS * 1000).toISOString();
    }
  } catch (error) {
    errorMessage = safeMessage(error);
  }

  const { data: finished, error: finishError } = await admin.rpc("nexus_finish_game_agent_task", {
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

  if (success) {
    const isGameplay = task.action === "gameplay";
    const outcome = typeof result.outcome === "string" ? result.outcome : "monitor_snapshot_saved";
    await recordEvent(admin, task, "succeeded",
      isGameplay ? "Fractal Arena free Fosse task completed or safely rescheduled; no stake fields are enabled." : task.action === "claim_rewards" ? "Fractal Arena zero-cost completed-expedition claim checked or processed; no wallet payment or on-chain dust." : "Public account status snapshot saved.",
      100);
    return { ok: true, task_id: id, outcome, next_run_at: nextRunAt };
  }
  const retrying = Number(task.attempts || 0) < Number(task.max_attempts || 4);
  await recordEvent(admin, task, retrying ? "retry_scheduled" : "failed", errorMessage, null);
  return { ok: false, task_id: id, outcome: retrying ? "retry_scheduled" : "failed", error: errorMessage };
}
const handler = withSupabase(
  { auth: ["secret"] },
  async (req, ctx) => {
    if (req.method !== "POST") return json({ ok: false, error: "POST required." }, 405);
    if (ctx.authMode !== "secret") return json({ ok: false, error: "Server scheduler authentication required." }, 401);
    const admin = ctx.supabaseAdmin;
    if (!admin) return json({ ok: false, error: "Server database context unavailable." }, 503);
    let body: Record<string, unknown> = {};
    try { body = object(await req.json()); } catch { return json({ ok: false, error: "A JSON request body is required." }, 400); }
    if (body.action !== "run") return json({ ok: false, error: "Only action=run is supported." }, 400);

    const { data: tasks, error } = await admin.rpc("nexus_claim_due_game_agent_tasks", { p_limit: MAX_BATCH });
    if (error) return json({ ok: false, error: "Could not claim game-agent tasks: " + error.message.slice(0, 250) }, 503);
    const outcomes: Array<Record<string, unknown>> = [];
    for (const task of Array.isArray(tasks) ? tasks : []) {
      try {
        outcomes.push(await runTask(admin, task as Record<string, unknown>));
      } catch (error) {
        outcomes.push({ ok: false, task_id: typeof task?.id === "string" ? task.id : undefined, error: safeMessage(error) });
      }
    }
    return json({
      ok: outcomes.every(item => item.ok === true),
      service: "NEXUS Game Agent Runner",
      execution_mode: "read_only_approved_free_fosse_and_zero_cost_expedition_claims",
      claimed: outcomes.length,
      outcomes,
      safety_controls: "Global, game-level and user-level pause controls are checked before each adapter request; paused leases are released without consuming a retry.",
      notice: "This runner performs read-only monitoring, explicitly approved Fractal Arena free-Fosse progression, and one-at-a-time claims of publisher-confirmed completed expeditions. Claims cost 0 FA and send no on-chain dust. No paid fights, wallet signing, deposits, purchases, forge, market actions or withdrawals are enabled.",
      observed_at: new Date().toISOString(),
    });
  },
);
export default { fetch: handler };
