import { assertEquals } from "jsr:@std/assert@1";
import { extractOfficialSourceText, isApprovedOfficialSourceUrl } from "./source-research.ts";

Deno.test("official source URL allowlist accepts the exact domain and subdomains only", () => {
  assertEquals(isApprovedOfficialSourceUrl("https://splinterlands.com/rules", "splinterlands.com"), true);
  assertEquals(isApprovedOfficialSourceUrl("https://support.splinterlands.com/rules", "splinterlands.com"), true);
  assertEquals(isApprovedOfficialSourceUrl("https://api.splinterlands.com/doc/", "splinterlands.com"), true);
  assertEquals(isApprovedOfficialSourceUrl("https://splinterlands.com.attacker.example/", "splinterlands.com"), false);
  assertEquals(isApprovedOfficialSourceUrl("http://splinterlands.com/", "splinterlands.com"), false);
  assertEquals(isApprovedOfficialSourceUrl("https://user:pass@splinterlands.com/", "splinterlands.com"), false);
  assertEquals(isApprovedOfficialSourceUrl("https://example.com/", "splinterlands.com"), false);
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

Deno.test("JSON source extraction produces readable bounded text", () => {
  const output = extractOfficialSourceText('{"xp":100,"reward":"daily"}', "application/json");
  assertEquals(output.includes('"xp": 100'), true);
  assertEquals(output.includes('"reward": "daily"'), true);
});
