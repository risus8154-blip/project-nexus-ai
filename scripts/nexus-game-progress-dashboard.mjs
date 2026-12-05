/* Private, read-only Games Center progress and earnings dashboard. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const root = $("nxGameProgressDashboard");
  if (!root) return;
  const status = $("nxGameProgressStatus");
  const tasksRoot = $("nxGameProgressTasks");
  const levelsRoot = $("nxGameProgressLevels");
  const rewardsRoot = $("nxGameProgressRewards");
  const fmt = (value) => Number(value || 0).toLocaleString();
  const node = (tag, value, cls) => {
    const el = document.createElement(tag);
    if (value !== undefined && value !== null) el.textContent = String(value);
    if (cls) el.className = cls;
    return el;
  };
  async function rest(table, params) {
    const query = new URLSearchParams(params || {});
    const response = await window.NEXUS_AUTH.fetch(
      "/rest/v1/" + table + (query.size ? "?" + query.toString() : ""),
      { method: "GET", headers: { "Accept": "application/json" } },
      true
    );
    const raw = await response.text();
    let data;
    try { data = raw ? JSON.parse(raw) : []; }
    catch { throw new Error("Supabase returned unreadable game progress data."); }
    if (!response.ok) throw new Error("Game progress read failed (HTTP " + response.status + ").");
    return Array.isArray(data) ? data : [];
  }
  function resultOf(task) {
    const value = task.last_result;
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  }
  function render(tasks, rewards, registry) {
    const fights = tasks.filter((task) => task.action === "gameplay");
    const claims = tasks.filter((task) => task.action === "claim_rewards");
    const xpTotal = fights.reduce((sum, task) => {
      const fight = resultOf(task).fight || {};
      const xp = Number(fight.xp_gained);
      return sum + (Number.isFinite(xp) && xp >= 0 ? xp : 0);
    }, 0) + claims.reduce((sum, task) => {
      const claim = resultOf(task).claim || {};
      const xp = Number(claim.xp);
      return sum + (Number.isFinite(xp) && xp >= 0 ? xp : 0);
    }, 0);
    const levelEvents = [];
    const team = [];
    tasks.forEach((task) => {
      const result = resultOf(task);
      const fight = result.fight || {};
      const snapshot = result.snapshot || {};
      const claim = result.claim || {};
      [fight.level_events, snapshot.level_events, claim.level_events].forEach((events) => {
        if (Array.isArray(events)) events.forEach((event) => levelEvents.push(event));
      });
      [fight.team_progress, snapshot.team_progress].forEach((members) => {
        if (Array.isArray(members)) members.forEach((member) => {
          if (member && typeof member === "object") team.push(member);
        });
      });
    });
    const uniqueTeam = [...new Map(team.map((member) => [String(member.entity_id || member.id || ""), member]).filter(([id]) => id)).values()];
    const claimed = claims.reduce((sum, task) => sum + Number(resultOf(task).claimed_count || 0), 0);
    const locked = rewards.filter((event) => event.reward_status === "locked");
    const confirmed = rewards.filter((event) => ["confirmed", "credited", "locked"].includes(event.reward_status));
    const totalLocked = locked.reduce((sum, event) => sum + Number(event.amount || 0), 0);
    const totalConfirmed = confirmed.reduce((sum, event) => sum + Number(event.amount || 0), 0);
    const activeRegistry = registry.filter((item) => item.active === true);
    $("nxGameProgressXp").textContent = fmt(xpTotal);
    $("nxGameProgressFights").textContent = fmt(fights.reduce((n, task) => n + (resultOf(task).outcome === "free_fosse_fight_completed" ? 1 : 0), 0));
    $("nxGameProgressClaims").textContent = fmt(claimed);
    $("nxGameProgressCredit").textContent = fmt(totalConfirmed);
    $("nxGameProgressLocked").textContent = fmt(totalLocked);
    $("nxGameProgressAdapters").textContent = fmt(activeRegistry.length);
    levelsRoot.replaceChildren();
    if (!uniqueTeam.length && !levelEvents.length) {
      levelsRoot.append(node("div", "Publisher has not yet returned a verified team level snapshot or level-up event. No level-up is being claimed.", "game-empty"));
    } else {
      uniqueTeam.slice(0, 8).forEach((member) => {
        const xp = Number(member.xp), next = Number(member.xp_next);
        const line = node("div", undefined, "game-automation-row");
        const label = "Entity " + String(member.entity_id || "—").slice(0, 18) + " · Level " + fmt(member.level);
        line.append(node("span", label));
        line.append(node("b", Number.isFinite(xp) && Number.isFinite(next) ? fmt(xp) + " / " + fmt(next) + " XP" : "Level snapshot"));
        levelsRoot.append(line);
      });
      levelEvents.slice(0, 10).forEach((event) => {
        levelsRoot.append(node("div", "Verified level event · " + String(event.type || "level_up") + " · Level " + fmt(event.level), "game-status-line"));
      });
    }
    tasksRoot.replaceChildren();
    const recent = [...tasks].sort((a, b) => Date.parse(b.updated_at || 0) - Date.parse(a.updated_at || 0)).slice(0, 8);
    if (!recent.length) tasksRoot.append(node("div", "No game-agent tasks recorded yet.", "game-empty"));
    recent.forEach((task) => {
      const result = resultOf(task);
      const line = node("div", undefined, "game-automation-row");
      const detail = task.action === "gameplay" ? "Free gameplay" : task.action === "claim_rewards" ? "Reward claim" : "Status monitor";
      line.append(node("span", detail + " · " + String(task.game_slug || "unknown")));
      line.append(node("b", String(result.outcome || task.status || "unknown").replace(/_/g, " ")));
      tasksRoot.append(line);
    });
    rewardsRoot.replaceChildren();
    if (!rewards.length) rewardsRoot.append(node("div", "No publisher-confirmed reward credits recorded. XP is tracked separately from token/credit earnings.", "game-empty"));
    rewards.slice(0, 8).forEach((event) => {
      const line = node("div", undefined, "game-automation-row");
      line.append(node("span", String(event.game_slug) + " · " + String(event.asset_symbol) + " · " + String(event.reward_kind).replace(/_/g, " ")));
      line.append(node("b", fmt(event.amount) + " · " + String(event.reward_status)));
      rewardsRoot.append(line);
    });
    status.textContent = "Live private account data loaded · " + tasks.length + " task records · " + rewards.length + " reward ledger records · " + activeRegistry.length + " active registry adapters. Only publisher-confirmed values are counted.";
  }
  async function load() {
    const button = $("nxGameProgressRefresh");
    if (button) button.disabled = true;
    status.textContent = "Loading private game progress, task history and reward ledger…";
    try {
      await window.NEXUS_AUTH.getValidSession();
      const [tasks, rewards, registry] = await Promise.all([
        rest("nexus_game_agent_tasks", { select: "game_slug,action,status,enabled,user_approved,next_run_at,last_result,updated_at", order: "updated_at.desc", limit: "100" }),
        rest("nexus_game_reward_events", { select: "game_slug,asset_symbol,amount,reward_kind,reward_status,observed_at", order: "observed_at.desc", limit: "100" }),
        rest("nexus_game_agent_registry", { select: "game_slug,active,automation_status,adapter_version", order: "game_slug.asc" })
      ]);
      render(tasks, rewards, registry);
    } catch (error) {
      status.textContent = String(error && error.message || error).slice(0, 300);
    } finally { if (button) button.disabled = false; }
  }
  $("nxGameProgressRefresh")?.addEventListener("click", load);
  window.addEventListener("nexus-auth-change", (event) => { if (event.detail?.signedIn) void load(); });
  if (window.NEXUS_AUTH) void load();
})();