const target = process.env.NEXUS_LIVE_URL || "https://project-nexus-ai.risus8154.workers.dev/";
const expectedBrand = process.env.NEXUS_EXPECTED_BRAND || "NEXUS AI";

if (!target.startsWith("https://")) {
  throw new Error("NEXUS_LIVE_URL must use HTTPS.");
}

const response = await fetch(target, {
  method: "GET",
  redirect: "follow",
  signal: AbortSignal.timeout(25_000),
  headers: { "user-agent": "NEXUS-production-healthcheck/1.0" },
});

const html = await response.text();
const contentType = response.headers.get("content-type") || "";

if (!response.ok) {
  throw new Error(`Production returned HTTP ${response.status}.`);
}
if (!contentType.toLowerCase().includes("text/html")) {
  throw new Error(`Expected HTML but received content-type: ${contentType || "(missing)"}.`);
}
if (!/<html\b/i.test(html) || !html.toLowerCase().includes(expectedBrand.toLowerCase())) {
  throw new Error("The response is not the expected NEXUS HTML application.");
}

console.log("NEXUS production health check passed.");
console.log(`HTTP status: ${response.status}`);
console.log(`Final URL: ${response.url}`);
console.log(`Content-Type: ${contentType}`);
console.log(`HTML bytes: ${Buffer.byteLength(html, "utf8")}`);
