const REQUIRED_PERMISSIONS = ["read_assigned_task", "public_web_research", "write_task_result", "write_worker_logs"];
const $ = (id) => document.getElementById(id);
const state = { agents: [], departments: [], workers: [], mappings: [], permissions: [], tasks: [], logs: [], eligible: [] };

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined && text !== null) node.textContent = String(text);
  if (className) node.className = className;
  return node;
}
function dateLabel(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}
async function rest(table, params, options = {}) {
  const query = new URLSearchParams(params || {});
  const response = await window.NEXUS_AUTH.fetch("/rest/v1/" + table + (query.size ? "?" + query.toString() : ""), {
    method: options.method || "GET",
    headers: Object.assign({ "Content-Type": "application/json" }, options.headers || {}),
    body: options.body,
  }, true);
  const raw = await response.text();
  let data;
  try { data = raw ? JSON.parse(raw) : []; } catch { throw new Error("Supabase returned unreadable data for " + table + "."); }
  if (!response.ok) throw new Error("Supabase " + table + " HTTP " + response.status + ": " + String(data.message || data.details || data.hint || "Request failed").slice(0, 220));
  return data;
}
function renderRoster() {
  const root = $("nxAgentRoster"); root.replaceChildren();
  if (!state.agents.length) { root.append(element("div", "No agents are registered for this account yet.", "empty")); return; }
  state.agents.forEach((agent) => {
    const department = state.departments.find((item) => item.id === agent.department_id);
    const mapped = state.eligible.filter((item) => item.agent.id === agent.id);
    const row = element("article", undefined, "newsitem");
    const top = element("div", undefined, "newstop");
    top.append(element("strong", agent.name));
    top.append(element("span", agent.status || "unknown", "statepill " + (agent.status === "idle" ? "ok" : "")));
    row.append(top, element("p", (department?.name || "Unassigned department") + " · " + (agent.role || "general") + " · " + mapped.length + " eligible worker(s)"));
    if (agent.instructions) row.append(element("p", agent.instructions.slice(0, 240), "tiny"));
    root.append(row);
  });
}
function safeSourceHref(raw) {
  if (typeof raw !== "string") return null;
  try {
    const url = new URL(raw);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return null;
    return url.href;
  } catch { return null; }
}
function renderTaskDetails(task) {
  const details = element("details", undefined, "taskDetails");
  details.append(element("summary", task.status === "failed" ? "View failure details" : "View result details"));
  const panel = element("div", undefined, "taskDetailPanel");
  const result = task.result_data && typeof task.result_data === "object" && !Array.isArray(task.result_data) ? task.result_data : {};
  if (task.error_message) {
    panel.append(element("strong", "Execution error"));
    panel.append(element("p", String(task.error_message).slice(0, 1800), "tiny down"));
  }
  if (result.answer) {
    panel.append(element("strong", "Research result"));
    panel.append(element("p", String(result.answer).slice(0, 12000), "taskResultText"));
  }
  const meta = [result.provider, result.model, result.worker_name ? "Worker: " + result.worker_name : ""].filter(Boolean);
  if (meta.length) panel.append(element("p", meta.join(" · "), "tiny"));
  if (Array.isArray(result.sources) && result.sources.length) {
    panel.append(element("strong", "Sources"));
    const list = element("ul", undefined, "taskSourceList");
    result.sources.slice(0, 12).forEach((source) => {
      const href = safeSourceHref(source?.url);
      if (!href) return;
      const item = element("li");
      const link = element("a", String(source.title || new URL(href).hostname).slice(0, 220));
      link.href = href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      item.append(link);
      if (source.snippet) item.append(element("p", String(source.snippet).slice(0, 500), "tiny"));
      list.append(item);
    });
    if (list.childNodes.length) panel.append(list);
  }
  if (Array.isArray(result.search_warnings) && result.search_warnings.length) {
    panel.append(element("strong", "Research warnings"));
    result.search_warnings.slice(0, 8).forEach((warning) => panel.append(element("p", String(warning).slice(0, 400), "tiny down")));
  }
  if (!panel.childNodes.length) panel.append(element("p", "No additional result or diagnostic details were saved.", "tiny"));
  details.append(panel);
  return details;
}
function renderTasks() {
  const root = $("nxAgentTaskList"); root.replaceChildren();
  const filter = $("nxAgentTaskFilter")?.value || "all";
  const search = ($("nxAgentTaskSearch")?.value || "").trim().toLowerCase();
  const visible = state.tasks.filter((task) => {
    const worker = state.workers.find((item) => item.id === task.worker_id);
    const matchesStatus = filter === "all" || task.status === filter;
    const matchesSearch = !search || [task.task_title, worker?.worker_name, task.task_type].some((value) => String(value || "").toLowerCase().includes(search));
    return matchesStatus && matchesSearch;
  });
  const summary = $("nxAgentTaskSummary");
  if (summary) summary.textContent = visible.length + " shown · " + state.tasks.length + " loaded";
  if (!visible.length) {
    root.append(element("div", state.tasks.length ? "No tasks match these filters." : "No tasks yet. Create a safe research task above.", "empty"));
    return;
  }
  const table = element("table", undefined, "table");
  const head = element("thead"), header = element("tr");
  ["Task", "Worker", "Status", "Attempts", "Created", "Finished"].forEach((label) => header.append(element("th", label)));
  head.append(header); table.append(head);
  const body = element("tbody");
  visible.forEach((task) => {
    const row = element("tr"), titleCell = element("td");
    titleCell.append(element("strong", task.task_title || "Untitled task"));
    if (task.error_message) titleCell.append(element("div", task.error_message.slice(0, 180), "tiny down"));
    else if (task.result_data?.answer) titleCell.append(element("div", String(task.result_data.answer).slice(0, 180), "tiny"));
    const worker = state.workers.find((item) => item.id === task.worker_id);
    row.append(titleCell, element("td", worker?.worker_name || "Worker unavailable"), element("td", task.status || "unknown", "statepill " + (task.status === "completed" ? "ok" : task.status === "failed" ? "warn" : "")), element("td", (task.attempt_count ?? 0) + "/" + (task.max_attempts ?? 3)), element("td", dateLabel(task.created_at)), element("td", dateLabel(task.completed_at)));
    body.append(row);
    const detailRow = element("tr", undefined, "taskDetailRow");
    const detailCell = element("td");
    detailCell.colSpan = 6;
    detailCell.append(renderTaskDetails(task));
    detailRow.append(detailCell);
    body.append(detailRow);
  });
  table.append(body);
  const wrap = element("div", undefined, "scrollTable"); wrap.append(table); root.append(wrap);
}
function renderActivity() {
  const root = $("nxAgentActivity"); root.replaceChildren();
  if (!state.logs.length) { root.append(element("div", "No worker activity recorded yet.", "empty")); return; }
  state.logs.forEach((log) => {
    const row = element("div", undefined, "newsitem"), top = element("div", undefined, "newstop");
    top.append(element("strong", log.message || log.log_level || "Worker event"), element("small", dateLabel(log.created_at)));
    row.append(top, element("p", (log.log_level || "info").toUpperCase() + (log.task_id ? " · Task " + log.task_id.slice(0, 8) : "")));
    root.append(row);
  });
}
function populateWorkers() {
  const select = $("nxAgentWorker"); select.replaceChildren();
  if (!state.eligible.length) {
    select.append(new Option("No approved research worker available", ""));
    $("nxAgentSubmit").disabled = true;
    $("nxAgentFormStatus").textContent = "No worker currently meets the active mapping and permission checks. No task can be queued safely.";
    return;
  }
  state.eligible.forEach((entry) => select.append(new Option(entry.worker.worker_name + " · " + entry.agent.name, entry.worker.id + "|" + entry.agent.id)));
  $("nxAgentSubmit").disabled = false;
  $("nxAgentFormStatus").textContent = "Tasks are private to your account and picked up by the existing scheduled worker runner.";
}
async function load() {
  const refresh = $("nxAgentRefresh"); if (refresh) refresh.disabled = true;
  $("nxAgentFormStatus").textContent = "Loading private agent data…";
  try {
    await window.NEXUS_AUTH.getValidSession();
    const [agents, departments, mappings, workers, permissions, tasks, logs] = await Promise.all([
      rest("nexus_agents", { select: "id,name,role,status,department_id,instructions", order: "created_at.asc" }),
      rest("nexus_departments", { select: "id,name,status", order: "name.asc" }),
      rest("nexus_agent_worker_map", { select: "agent_id,worker_id,department_id" }),
      rest("nexus_ai_workers", { select: "id,worker_name,department,description,status", order: "worker_name.asc" }),
      rest("nexus_worker_permissions", { select: "worker_id,permission,requires_approval" }),
      rest("nexus_ai_tasks", { select: "id,worker_id,task_type,task_title,priority,status,attempt_count,max_attempts,created_at,started_at,completed_at,error_message,result_data", order: "created_at.desc", limit: "30" }),
      rest("nexus_ai_worker_logs", { select: "id,worker_id,task_id,log_level,message,created_at", order: "created_at.desc", limit: "20" }),
    ]);
    state.agents = Array.isArray(agents) ? agents : [];
    state.departments = Array.isArray(departments) ? departments : [];
    state.mappings = Array.isArray(mappings) ? mappings : [];
    state.workers = Array.isArray(workers) ? workers : [];
    state.permissions = Array.isArray(permissions) ? permissions : [];
    state.tasks = Array.isArray(tasks) ? tasks : [];
    state.logs = Array.isArray(logs) ? logs : [];
    state.eligible = state.mappings.flatMap((mapping) => {
      const agent = state.agents.find((item) => item.id === mapping.agent_id && item.department_id === mapping.department_id && !["paused", "error"].includes(item.status));
      const department = state.departments.find((item) => item.id === mapping.department_id && item.status === "active");
      const worker = state.workers.find((item) => item.id === mapping.worker_id && item.status === "active");
      const granted = new Set(state.permissions.filter((item) => item.worker_id === mapping.worker_id && item.requires_approval === false).map((item) => item.permission));
      if (!agent || !department || !worker || !REQUIRED_PERMISSIONS.every((permission) => granted.has(permission))) return [];
      return [{ agent, department, worker }];
    });
    $("nxAgentCount").textContent = String(state.agents.length);
    $("nxAgentWorkerCount").textContent = String(state.eligible.length);
    $("nxAgentOpenCount").textContent = String(state.tasks.filter((task) => ["pending", "in_progress"].includes(task.status)).length);
    $("nxAgentDoneCount").textContent = String(state.tasks.filter((task) => task.status === "completed").length);
    renderRoster(); renderTasks(); renderActivity(); populateWorkers();
  } catch (error) {
    $("nxAgentFormStatus").textContent = String(error.message || error).slice(0, 320);
    $("nxAgentRoster").replaceChildren(element("div", "Agent data could not be loaded. Check sign-in and account permissions.", "empty"));
  } finally { if (refresh) refresh.disabled = false; }
}
async function queueTask(event) {
  event.preventDefault();
  const button = $("nxAgentSubmit"); if (button.disabled) return;
  const title = $("nxAgentTaskTitle").value.trim(), description = $("nxAgentTaskDescription").value.trim(), searchQuery = $("nxAgentSearchQuery").value.trim();
  const [workerId, agentId] = $("nxAgentWorker").value.split("|");
  const approved = state.eligible.find((entry) => entry.worker.id === workerId && entry.agent.id === agentId);
  if (!approved || !title || !description) { $("nxAgentFormStatus").textContent = "Select an eligible worker and enter both title and instructions."; return; }
  button.disabled = true; $("nxAgentFormStatus").textContent = "Creating your private research task…";
  try {
    const session = await window.NEXUS_AUTH.getValidSession();
    const queries = searchQuery ? [searchQuery] : [title + " official documentation announcement", title + " risks requirements verified sources"];
    const created = await rest("nexus_ai_tasks", {}, { method: "POST", headers: { "Prefer": "return=representation" }, body: JSON.stringify({
      worker_id: workerId, task_type: "public_research", task_title: title, task_description: description,
      priority: 5, status: "pending", input_data: { goal: description, search_queries: queries, created_from: "nexus-agent-control-center", execution_scope: "public_web_research_only" },
      user_id: session.user.id, assigned_by_agent_id: agentId, max_attempts: 2,
    }) });
    if (!Array.isArray(created) || !created[0]?.id) throw new Error("Task was not confirmed by Supabase; no success was reported.");
    $("nxAgentTaskTitle").value = ""; $("nxAgentTaskDescription").value = ""; $("nxAgentSearchQuery").value = "";
    $("nxAgentFormStatus").textContent = "Task queued successfully (" + created[0].id.slice(0, 8) + "). The scheduled runner checks the queue every five minutes.";
    await load();
  } catch (error) { $("nxAgentFormStatus").textContent = String(error.message || error).slice(0, 320); }
  finally { button.disabled = state.eligible.length === 0; }
}
async function loadPaperclip() {
  const status = $("nxPaperclipStatus"), agentsRoot = $("nxPaperclipAgents"), issuesRoot = $("nxPaperclipIssues");
  if (!status || !agentsRoot || !issuesRoot) return;
  status.textContent = "Checking the secure Paperclip bridge…";
  try {
    const response = await window.NEXUS_AUTH.fetch("/functions/v1/nexus-paperclip-bridge", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "status" }),
    }, true);
    const raw = await response.text();
    let data = {};
    try { data = raw ? JSON.parse(raw) : {}; } catch { throw new Error("Paperclip bridge response was not valid JSON."); }
    if (!response.ok) throw new Error(data.error || "Paperclip bridge is not available (HTTP " + response.status + ").");
    if (data.connection === "connected") {
      status.textContent = "Connected · " + (data.company?.name || "Paperclip company") + " · Read-only view · " + (data.agents?.length || 0) + " agents · " + (data.issues?.length || 0) + " tasks";
      agentsRoot.replaceChildren();
      (data.agents || []).forEach(agent => {
        const row = element("div", undefined, "newsitem");
        row.append(element("strong", agent.name || "Unnamed agent"), element("p", [agent.role, agent.status, agent.adapterType].filter(Boolean).join(" · ") || "Paperclip agent"));
        agentsRoot.append(row);
      });
      if (!data.agents?.length) agentsRoot.append(element("div", "No active Paperclip agents.", "empty"));
      issuesRoot.replaceChildren();
      (data.issues || []).forEach(issue => {
        const row = element("div", undefined, "newsitem");
        row.append(element("strong", (issue.identifier ? issue.identifier + " · " : "") + (issue.title || "Untitled task")), element("p", [issue.status, issue.priority !== null ? "Priority " + issue.priority : ""].filter(Boolean).join(" · ")));
        issuesRoot.append(row);
      });
      if (!data.issues?.length) issuesRoot.append(element("div", "No Paperclip tasks.", "empty"));
    } else {
      status.textContent = data.message || (data.connection === "disconnected" ? "Paperclip is not connected to this account. No agent runtime is active." : "Paperclip bridge status: " + String(data.connection || "unavailable"));
      agentsRoot.replaceChildren(element("div", "No Paperclip connection.", "empty"));
      issuesRoot.replaceChildren(element("div", "No Paperclip connection.", "empty"));
    }
  } catch (error) {
    status.textContent = String(error.message || error).slice(0, 240) + " The NEXUS-native research workers remain separate from Paperclip.";
    agentsRoot.replaceChildren(element("div", "Paperclip data unavailable.", "empty"));
    issuesRoot.replaceChildren(element("div", "Paperclip data unavailable.", "empty"));
  }
}

function initialize() {
  if (!window.NEXUS_AUTH || !$("page-agents")) return;
  $("nxAgentRefresh")?.addEventListener("click", load);
  $("nxAgentTaskFilter")?.addEventListener("change", renderTasks);
  $("nxAgentTaskSearch")?.addEventListener("input", renderTasks);
  $("nxPaperclipRefresh")?.addEventListener("click", loadPaperclip);
  $("nxAgentTaskForm")?.addEventListener("submit", queueTask);
  window.addEventListener("nexus-auth-change", (event) => {
    if (event.detail?.signedIn) { void load(); void loadPaperclip(); }
    else {
      $("nxPaperclipStatus").textContent = "Sign in to check the Paperclip bridge.";
      $("nxPaperclipAgents")?.replaceChildren(element("div", "Sign in to view Paperclip agents.", "empty"));
      $("nxPaperclipIssues")?.replaceChildren(element("div", "Sign in to view Paperclip tasks.", "empty"));
      ["nxAgentCount", "nxAgentWorkerCount", "nxAgentOpenCount", "nxAgentDoneCount"].forEach((id) => { if ($(id)) $(id).textContent = "—"; });
      $("nxAgentRoster")?.replaceChildren(element("div", "Sign in to load your agent team.", "empty"));
      $("nxAgentTaskList")?.replaceChildren(element("div", "Sign in to load your tasks.", "empty"));
      $("nxAgentActivity")?.replaceChildren(element("div", "Sign in to load activity.", "empty"));
    }
  });
  if (window.NEXUS_AUTH.getSession()?.refresh_token) { void load(); void loadPaperclip(); }
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initialize, { once: true });
else initialize();
