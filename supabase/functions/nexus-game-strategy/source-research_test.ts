import { assertEquals } from "jsr:@std/assert@1";
import { extractOfficialSourceText, isApprovedOfficialSourceUrl, isSupportedOfficialSourceContentType, isLikelyTextDocument } from "./source-research.ts";

Deno.test("official source URL allowlist accepts exact domain and its subdomains only", () => {
  assertEquals(isApprovedOfficialSourceUrl("https://splinterlands.com/rules", "splinterlands.com"), true);
  assertEquals(isApprovedOfficialSourceUrl("https://support.splinterlands.com/rules", "splinterlands.com"), true);
  assertEquals(isApprovedOfficialSourceUrl("https://api.splinterlands.com/doc/", "splinterlands.com"), true);
  assertEquals(isApprovedOfficialSourceUrl("https://splinterlands.com.attacker.example/", "splinterlands.com"), false);
  assertEquals(isApprovedOfficialSourceUrl("http://splinterlands.com/", "splinterlands.com"), false);
  assertEquals(isApprovedOfficialSourceUrl("https://user:pass@splinterlands.com/", "splinterlands.com"), false);
  assertEquals(isApprovedOfficialSourceUrl("https://example.com/", "splinterlands.com"), false);
});

Deno.test("publisher-owned alternate API host requires an explicit domain allowlist entry", () => {
  assertEquals(isApprovedOfficialSourceUrl(
    "https://fractal-arena-server-production.up.railway.app/agents/openapi.yaml",
    "fractalarena.com",
  ), false);
  assertEquals(isApprovedOfficialSourceUrl(
    "https://fractal-arena-server-production.up.railway.app/agents/openapi.yaml",
    "fractalarena.com",
    ["fractal-arena-server-production.up.railway.app"],
  ), true);
  assertEquals(isApprovedOfficialSourceUrl(
    "https://evil-fractal-arena-server-production.up.railway.app/openapi.yaml",
    "fractalarena.com",
    ["fractal-arena-server-production.up.railway.app"],
  ), false);
});

Deno.test("HTML extraction removes scripts and tags and caps excerpts", () => {
  const output = extractOfficialSourceText(
    "<html><script>secret()</script><article><h1>Game rules</h1><p>Earn XP &amp; rewards</p></article></html>",
    "text/html; charset=utf-8",
  );
  assertEquals(output.includes("secret"), false);
  assertEquals(output.includes("Game rules"), true);
  assertEquals(output.includes("Earn XP & rewards"), true);
  assertEquals(extractOfficialSourceText("x".repeat(20_000), "text/plain").length, 12_000);
});

Deno.test("JSON and OpenAPI YAML remain readable as bounded text", () => {
  const json = extractOfficialSourceText('{"xp":100,"reward":"daily"}', "application/json");
  assertEquals(json.includes('"xp": 100'), true);
  assertEquals(json.includes('"reward": "daily"'), true);
  const yaml = extractOfficialSourceText("openapi: 3.1.0\npaths:\n  /agents/fosse/fight:", "application/yaml");
  assertEquals(yaml.includes("openapi:"), true);
  assertEquals(yaml.includes("/agents/fosse/fight"), true);
});

Deno.test("official GitHub repository source requires an exact owner/repo path allowlist", () => {
  const rules = ["github.com/projectcpu/project-cpu-mcp", "github.com/lucille-protocol/lucille-mcp-server"];
  assertEquals(isApprovedOfficialSourceUrl(
    "https://github.com/projectcpu/project-cpu-mcp",
    "projectcpu.cc",
    [],
    rules,
  ), true);
  assertEquals(isApprovedOfficialSourceUrl(
    "https://github.com/projectcpu/another-project",
    "projectcpu.cc",
    [],
    rules,
  ), false);
  assertEquals(isApprovedOfficialSourceUrl(
    "https://github.com/attacker/project-cpu-mcp",
    "projectcpu.cc",
    [],
    rules,
  ), false);
});


Deno.test("publisher Markdown Agent Skills and exact OpenAPI octet-stream documents are accepted", () => {
  assertEquals(isSupportedOfficialSourceContentType(
    "text/markdown; charset=utf-8", "official_agent_skill", "/fractal-arena/SKILL.md"
  ), true);
  assertEquals(isSupportedOfficialSourceContentType(
    "application/octet-stream", "official_api", "/agents/openapi.yaml"
  ), true);
  assertEquals(isSupportedOfficialSourceContentType(
    "application/octet-stream", "official_docs", "/agents/skill"
  ), false);
  assertEquals(isSupportedOfficialSourceContentType(
    "application/pdf", "official_api", "/agents/openapi.yaml"
  ), false);
});

Deno.test("ordinary publisher HTML and YAML remain supported as bounded text", () => {
  assertEquals(isSupportedOfficialSourceContentType("text/html", "official_terms", "/terms"), true);
  assertEquals(isSupportedOfficialSourceContentType("application/yaml", "official_api", "/openapi.yaml"), true);
});

Deno.test("OpenAPI octet-stream bodies must decode as readable text", () => {
  assertEquals(isLikelyTextDocument("openapi: 3.1.0\npaths:\n  /agents/fight:"), true);
  assertEquals(isLikelyTextDocument("openapi: \u0000\u0001binary"), false);
});
