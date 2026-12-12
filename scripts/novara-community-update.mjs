#!/usr/bin/env node
const DEFAULT_STATS_URL = "https://novara-telegram-mini-game.risus8154.workers.dev/api/public-stats";
const token = String(process.env.NOVARA_ANNOUNCEMENT_BOT_TOKEN || "").trim();
const chatId = String(process.env.NOVARA_COMMUNITY_CHAT_ID || "").trim();
const statsUrl = String(process.env.NOVARA_PUBLIC_STATS_URL || DEFAULT_STATS_URL).trim();
const reportType = String(process.env.UPDATE_KIND || "daily").toLowerCase();
const roadmapPath = new URL("../config/novara-public-roadmap.json", import.meta.url);

if (!token || !chatId) {
  console.warn("Community update skipped safely: configure NOVARA_PRODUCTION_TELEGRAM_BOT_TOKEN and NOVARA_COMMUNITY_CHAT_ID as Actions secrets.");
  process.exit(0);
}
if (!/^https:\/\/[a-z0-9.-]+\/api\/public-stats$/i.test(statsUrl)) {
  throw new Error("NOVARA_PUBLIC_STATS_URL must be a trusted HTTPS /api/public-stats endpoint.");
}
if (!["daily", "weekly", "monthly", "roadmap"].includes(reportType)) {
  throw new Error("UPDATE_KIND must be daily, weekly, monthly or roadmap.");
}

const number = (value, label) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) throw new Error("Public statistics returned an invalid " + label + ".");
  return parsed;
};
const format = (value, digits = 0) => number(value, "numeric field").toLocaleString("en-IN", {
  maximumFractionDigits: digits,
  minimumFractionDigits: 0
});
const date = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  year: "numeric"
}).format(new Date());

let roadmap;
try {
  roadmap = JSON.parse(await (await import("node:fs/promises")).readFile(roadmapPath, "utf8"));
} catch {
  throw new Error("Approved NOVARA public roadmap file is missing or invalid; no Telegram post was sent.");
}
const allowedStatuses = new Set(["LIVE", "IN_DEVELOPMENT", "PROPOSED", "NOT_DECIDED"]);
const roadmapItems = [
  ["Current game", roadmap.currentGame],
  ["Hourly mining", roadmap.hourlyMining],
  ["Seven-level referrals", roadmap.sevenLevelReferrals],
  ["Game supply", roadmap.gameSupply],
  ["Blockchain token", roadmap.blockchainToken]
];
for (const [label, item] of roadmapItems) {
  if (!item || !allowedStatuses.has(item.status) || typeof item.details !== "string" || !item.details.trim()) {
    throw new Error("Approved NOVARA roadmap has invalid status data for " + label + "; no Telegram post was sent.");
  }
}
if (!Array.isArray(roadmap.nextMilestones) || roadmap.nextMilestones.length > 8 ||
    roadmap.nextMilestones.some(item => typeof item !== "string" || !item.trim())) {
  throw new Error("Approved NOVARA next-milestone data is invalid; no Telegram post was sent.");
}

const allocation = roadmap.tokenAllocation;
if (!allocation || allocation.total !== 10000000000 || allocation.status !== "PROPOSED" ||
    allocation.onlyGameAllocationMineable !== true || allocation.otherAllocationsNotMineable !== true ||
    !Array.isArray(allocation.allocations) || allocation.allocations.length !== 7) {
  throw new Error("Approved NOVARA token allocation plan is missing or invalid; no Telegram post was sent.");
}
const allocationTotal = allocation.allocations.reduce((sum, item) => {
  if (!item || typeof item.name !== "string" || !Number.isSafeInteger(item.amount) ||
      item.amount < 0 || !Number.isFinite(item.percent) || item.status !== "PROPOSED" ||
      typeof item.details !== "string" || !item.details.trim()) {
    throw new Error("Approved NOVARA token allocation contains an invalid category.");
  }
  return sum + item.amount;
}, 0);
const allocationPercent = allocation.allocations.reduce((sum, item) => sum + item.percent, 0);
const gameAllocation = allocation.allocations.find(item => item.name === "Game mining and game rewards");
if (allocationTotal !== allocation.total || allocationPercent !== 100 ||
    !gameAllocation || gameAllocation.amount !== 3000000000 || gameAllocation.percent !== 30) {
  throw new Error("NOVARA 10B allocation arithmetic does not reconcile; no Telegram post was sent.");
}

let stats = null;
if (reportType !== "roadmap") {
  const response = await fetch(statsUrl, {
    method: "GET",
    headers: { accept: "application/json", "cache-control": "no-store" },
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) {
    throw new Error("NOVARA public statistics endpoint returned HTTP " + response.status + "; no Telegram post was sent.");
  }
  stats = await response.json();
  if (stats?.ok !== true) throw new Error("NOVARA public statistics did not return a verified OK response.");

  const totalSupply = number(stats.totalSupply, "total supply");
  const gamePool = number(stats.gamePool, "game pool");
  const poolUsed = number(stats.poolUsed, "pool used");
  const remainingPool = number(stats.remainingPool, "remaining pool");
  const minedTotal = number(stats.minedTotal, "mined total");
  const referralDistributed = number(stats.referralDistributed, "referral distributed");
  const totalPlayers = number(stats.totalPlayers, "registered players");
  const activePlayers = number(stats.activePlayers24h, "active players");
  const activeMiners = number(stats.activeMiners24h, "active miners");
  if (gamePool > totalSupply || poolUsed > gamePool || remainingPool > gamePool) {
    throw new Error("NOVARA public supply values failed consistency checks; no Telegram post was sent.");
  }
  if (Math.abs((poolUsed + remainingPool) - gamePool) > 0.0000001) {
    throw new Error("NOVARA game-pool accounting does not reconcile; no Telegram post was sent.");
  }
}

const title = reportType === "weekly"
  ? "NOVARA — Weekly Transparency Update"
  : reportType === "monthly"
    ? "NOVARA — Monthly Supply & Activity Report"
    : reportType === "roadmap"
      ? "NOVARA — Roadmap & Token Plan Update"
      : "NOVARA — Daily Mining Update";

const roadmapPhases = Array.isArray(roadmap.phases) ? roadmap.phases : [];
for (const phase of roadmapPhases) {
  if (!phase || !allowedStatuses.has(phase.status) || typeof phase.name !== "string" || typeof phase.details !== "string") {
    throw new Error("Approved NOVARA roadmap contains an invalid phase; no Telegram post was sent.");
  }
}
const roadmapLines = [
  "",
  "Roadmap and token plan",
  ...roadmapItems.map(([label, item]) => label + " — " + (label === "Blockchain token" ? "UPCOMING" : item.status.replaceAll("_", " ")) + ": " + item.details),
  "",
  "Planned 10B token allocation roadmap",
  ...allocation.allocations.map(item => item.name + ": " + format(item.amount) + " (" + item.percent + "%)"),
  "Only the 3B game allocation is intended for player mining/game distribution; the other 7B is not mineable by players.",
  ...(roadmapPhases.length ? ["", "Project phases", ...roadmapPhases.map(phase => phase.name + " — " + (phase.name.toLowerCase().includes("upcoming") ? "UPCOMING" : phase.status.replaceAll("_", " ")) + ": " + phase.details)] : []),
  "",
  "Next milestones",
  ...roadmap.nextMilestones.map((item, index) => String(index + 1) + ". " + item)
];
const lines = [
  title,
  "Report date: " + date + " (IST)",
  ...(stats ? [
    "",
    "Community overview",
    "Registered players: " + format(stats.totalPlayers),
    "Active players (24h): " + format(stats.activePlayers24h),
    "Active miners (24h): " + format(stats.activeMiners24h),
    "",
    "In-game supply snapshot",
    "Proposed total supply: " + format(stats.totalSupply),
    "Proposed game allocation: " + format(stats.gamePool),
    "Total mining issued: " + format(stats.minedTotal, 8),
    "Referral rewards distributed: " + format(stats.referralDistributed, 8),
    "Referral payouts enabled: " + (stats.referralPayoutsEnabled === true ? "YES" : "NO — pending legal review"),
    "Game pool issued: " + format(stats.poolUsed, 8),
    "Remaining game pool: " + format(stats.remainingPool, 8),
    "",
    "These are server-reported off-chain game units. Blockchain-token preparation and exchange-readiness are upcoming NOVARA roadmap milestones; updates will be shared as each formal milestone is completed and verified."
  ] : []),
  ...roadmapLines,
  "",
  "Official game: https://t.me/NovaraTapGameBot"
];
const message = lines.join("\n");
if (message.length > 4000) throw new Error("Community report exceeded Telegram's safe message-size limit.");

const telegramResponse = await fetch("https://api.telegram.org/bot" + token + "/sendMessage", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    chat_id: chatId,
    text: message,
    disable_web_page_preview: true
  }),
  signal: AbortSignal.timeout(12000)
});
const telegramResult = await telegramResponse.json().catch(() => null);
if (!telegramResponse.ok || telegramResult?.ok !== true) {
  const description = typeof telegramResult?.description === "string"
    ? telegramResult.description.slice(0, 200)
    : "Telegram did not confirm the message.";
  throw new Error("NOVARA community post failed: " + description);
}
console.log("NOVARA " + reportType + " transparency update posted successfully.");
