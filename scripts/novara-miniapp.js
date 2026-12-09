const tg = window.Telegram?.WebApp;
const byId = (id) => document.getElementById(id);
const gate = byId("gate");
const game = byId("game");
const humanCheck = byId("humanCheck");
const startButton = byId("startButton");
const tapButton = byId("tapButton");
const gateNotice = byId("gateNotice");
const gameNotice = byId("gameNotice");
const challengePrompt = byId("challengePrompt");
const challengeChoices = byId("challengeChoices");
const challengeNotice = byId("challengeNotice");
const retryChallengeButton = byId("retryChallengeButton");
const balanceNode = byId("balance");
const todayNode = byId("todayPoints");
const statusNode = byId("statusText");

let sessionToken = "";
let busy = false;
let currentChallenge = null;
let turnstileWidgetId = null;
let turnstileScriptPromise = null;

function notice(node, message, type = "") {
  node.textContent = message;
  node.className = "notice" + (type ? " " + type : "");
}
function showGate(message, type = "") {
  gate.hidden = false;
  game.hidden = true;
  humanCheck.hidden = true;
  notice(gateNotice, message, type);
}
function showGame() {
  gate.hidden = true;
  game.hidden = false;
  humanCheck.hidden = true;
  tapButton.disabled = false;
  tapButton.textContent = "TAP";
  statusNode.textContent = "Secure";
}
async function api(path, body, token = "") {
  const response = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) },
    body: JSON.stringify(body)
  });
  let data;
  try { data = await response.json(); }
  catch { throw new Error("Server returned an invalid response."); }
  if (!response.ok) {
    const error = new Error(typeof data?.error === "string" ? data.error : "Request could not be completed.");
    error.status = response.status;
    error.code = data?.code;
    throw error;
  }
  return data;
}
async function startSession() {
  if (busy) return;
  busy = true;
  startButton.disabled = true;
  startButton.textContent = "Connecting…";
  try {
    if (!tg || typeof tg.initData !== "string" || !tg.initData) {
      throw new Error("Telegram session data is missing. Open NOVARA from its bot menu.");
    }
    tg.ready();
    tg.expand();
    const result = await api("/api/session", { initData: tg.initData });
    if (!result?.ok || typeof result.sessionToken !== "string") throw new Error("NOVARA could not establish a secure Telegram session.");
    sessionToken = result.sessionToken;
    await refreshStats();
    showGame();
    notice(gameNotice, "Telegram account connected. Points are controlled by the server.", "ok");
  } catch (error) {
    sessionToken = "";
    showGate(error.message || "Telegram sign-in failed.", "error");
  } finally {
    busy = false;
    startButton.disabled = false;
    startButton.textContent = "Continue with Telegram";
  }
}
async function refreshStats() {
  const result = await api("/api/me", {}, sessionToken);
  balanceNode.textContent = Number(result.points || 0).toLocaleString();
  todayNode.textContent = Number(result.todayPoints || 0).toLocaleString();
}
async function loadTurnstile() {
  if (window.turnstile) return window.turnstile;
  if (!turnstileScriptPromise) {
    turnstileScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.onload = () => window.turnstile ? resolve(window.turnstile) : reject(new Error("Cloudflare security check did not initialize."));
      script.onerror = () => reject(new Error("Cloudflare security check could not load."));
      document.head.append(script);
    });
  }
  return turnstileScriptPromise;
}
function clearTurnstileWidget() {
  if (turnstileWidgetId !== null && window.turnstile) {
    try { window.turnstile.remove(turnstileWidgetId); } catch {}
  }
  turnstileWidgetId = null;
}
async function showChallenge(challenge) {
  if (!challenge || typeof challenge.id !== "string") {
    notice(gameNotice, "A security check could not be loaded. Please retry.", "error");
    tapButton.disabled = false;
    return;
  }
  currentChallenge = challenge;
  tapButton.disabled = true;
  retryChallengeButton.hidden = true;
  clearTurnstileWidget();
  humanCheck.hidden = false;
  challengePrompt.textContent = "Complete Cloudflare's security check to continue.";
  challengeChoices.replaceChildren();
  notice(challengeNotice, "Loading secure human verification…");
  try {
    const configResponse = await fetch("/api/config", { method: "GET", credentials: "same-origin", cache: "no-store" });
    const config = await configResponse.json();
    if (!configResponse.ok || typeof config.turnstileSiteKey !== "string" || !config.turnstileSiteKey) {
      throw new Error("Cloudflare security verification is not configured.");
    }
    const turnstile = await loadTurnstile();
    turnstileWidgetId = turnstile.render(challengeChoices, {
      sitekey: config.turnstileSiteKey,
      action: "novara_game",
      callback: (token) => solveChallenge(token),
      "expired-callback": () => {
        notice(challengeNotice, "Verification expired. Retry the security check.", "error");
        retryChallengeButton.hidden = false;
      },
      "error-callback": () => {
        notice(challengeNotice, "Verification could not load. Retry the security check.", "error");
        retryChallengeButton.hidden = false;
      }
    });
    notice(challengeNotice, "Complete the check to continue earning points.");
  } catch (error) {
    notice(challengeNotice, error.message || "Security check could not be loaded.", "error");
    retryChallengeButton.hidden = false;
  }
}
async function solveChallenge(token) {
  if (!currentChallenge || busy || typeof token !== "string" || !token) return;
  busy = true;
  try {
    const result = await api("/api/challenge/solve", {
      challengeId: currentChallenge.id,
      token
    }, sessionToken);
    if (result.ok && result.solved) {
      currentChallenge = null;
      clearTurnstileWidget();
      retryChallengeButton.hidden = true;
      challengeChoices.replaceChildren();
      humanCheck.hidden = true;
      tapButton.disabled = false;
      notice(gameNotice, "Security check passed. Continue playing.", "ok");
    } else if (result.code === "challenge_expired") {
      currentChallenge = null;
      clearTurnstileWidget();
      retryChallengeButton.hidden = true;
      challengeChoices.replaceChildren();
      humanCheck.hidden = true;
      tapButton.disabled = false;
      notice(gameNotice, "Challenge expired. Tap once to continue.", "error");
    } else {
      notice(challengeNotice, "Security check was not accepted. Complete a fresh check.", "error");
      if (turnstileWidgetId !== null && window.turnstile) window.turnstile.reset(turnstileWidgetId);
      retryChallengeButton.hidden = false;
    }
  } catch (error) {
    notice(challengeNotice, error.message || "Security check could not be verified.", "error");
    if (turnstileWidgetId !== null && window.turnstile) window.turnstile.reset(turnstileWidgetId);
    retryChallengeButton.hidden = false;
  } finally {
    busy = false;
  }
}
async function tapOnce() {
  if (!sessionToken || busy || currentChallenge) return;
  busy = true;
  tapButton.disabled = true;
  try {
    const result = await api("/api/tap", { tapId: crypto.randomUUID() }, sessionToken);
    if (result.code === "challenge_required") {
      await showChallenge(result.challenge);
    } else if (result.ok) {
      balanceNode.textContent = Number(result.points || 0).toLocaleString();
      todayNode.textContent = Number(result.todayPoints || 0).toLocaleString();
      notice(gameNotice, "+1 point verified by server.", "ok");
      tg?.HapticFeedback?.impactOccurred?.("light");
      if (result.challenge) await showChallenge(result.challenge);
    } else if (result.code === "cooldown") {
      notice(gameNotice, "Please tap naturally. Try again in a moment.");
    } else if (result.code === "daily_limit") {
      notice(gameNotice, "Today's point limit has been reached.");
    } else {
      notice(gameNotice, "Tap was not accepted. Verify your session again.", "error");
    }
  } catch (error) {
    notice(gameNotice, error.message || "Tap could not be verified.", "error");
    if (error.status === 401) {
      sessionToken = "";
      showGate("Your secure session expired. Reopen NOVARA from Telegram.");
    }
  } finally {
    busy = false;
    if (!game.hidden && !currentChallenge && sessionToken) tapButton.disabled = false;
  }
}
startButton.addEventListener("click", startSession);
tapButton.addEventListener("click", tapOnce);
retryChallengeButton.addEventListener("click", () => {
  if (currentChallenge && !busy) void showChallenge(currentChallenge);
});
if (tg) {
  tg.ready();
  tg.expand();
  showGate("Connect your verified Telegram account to start playing.");
} else {
  showGate("This game runs only as a Telegram Mini App. Open it from your NOVARA bot.");
}
