import { assertEquals, assertThrows } from "jsr:@std/assert@1";
import { analyzeLicensedSdkSnapshot, APPROVED_SDK_SNAPSHOT } from "./sdk-source-review.ts";

const safeSource = `splinterlands.CardDetails = class {
  get max_level() { return 10 - (this.rarity - 1) * 2; }
  abilities_by_level(level) { return this.stats.abilities.slice(0, level); }
  level_limit_by_level_rarity(level, rarity) {
    let max_levels = [10, 8, 6, 4];
    return Math.round(max_levels[rarity - 1] / this.max_level * level);
  }
}`;

const input = (overrides = {}) => ({
  repository: APPROVED_SDK_SNAPSHOT.repository,
  license: "MIT",
  files: [{ ...APPROVED_SDK_SNAPSHOT.files[0], content: safeSource }],
  ...overrides,
});

Deno.test("reviews only the approved MIT repository and immutable card-details blob", () => {
  const result = analyzeLicensedSdkSnapshot(input());
  assertEquals(result.reviewMode, "static_read_only");
  assertEquals(result.executed, false);
  assertEquals(result.findings.map(item => item.id), ["card-level-cap", "abilities-by-level", "rarity-level-limit"]);
  assertEquals(result.filesReviewed[0].blobSha, APPROVED_SDK_SNAPSHOT.files[0].blobSha);
});

Deno.test("rejects unknown repository, non-MIT license, and unapproved blob/path", () => {
  assertThrows(() => analyzeLicensedSdkSnapshot(input({ repository: "attacker/repo" })), Error, "not on the NEXUS source allowlist");
  assertThrows(() => analyzeLicensedSdkSnapshot(input({ license: "NOASSERTION" })), Error, "verified MIT license");
  assertThrows(() => analyzeLicensedSdkSnapshot(input({ files: [{ path: "src/classes/battle.js", blobSha: "0".repeat(40), content: safeSource }] })), Error, "not approved");
});

Deno.test("rejects runtime, credential, wallet, transaction, and gameplay action surfaces", () => {
  for (const unsafe of [
    "async login(password) {}",
    "const key = localStorage.getItem('wallet')",
    "await fetch('/private')",
    "signTransaction()",
    "claim_rewards()",
    "submit_battle()",
    "eval('1 + 1')",
  ]) {
    assertThrows(() => analyzeLicensedSdkSnapshot(input({
      files: [{ ...APPROVED_SDK_SNAPSHOT.files[0], content: safeSource + "\n" + unsafe }],
    })), Error, "disallowed");
  }
});

Deno.test("rejects oversized and empty source snapshots", () => {
  for (const content of ["", "x".repeat(64_001)]) {
    assertThrows(() => analyzeLicensedSdkSnapshot(input({
      files: [{ ...APPROVED_SDK_SNAPSHOT.files[0], content }],
    })), Error, "missing or exceeds");
  }
});
