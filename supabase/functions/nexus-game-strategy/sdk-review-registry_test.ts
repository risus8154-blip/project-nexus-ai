import { assertEquals, assertThrows } from "jsr:@std/assert@1";
import {
  getEnabledSdkReviewProfile,
  listEnabledSdkReviewGames,
  validateSdkReviewProfile,
} from "./sdk-review-registry.ts";

Deno.test("only the independently reviewed Splinterlands read-only SDK profile is enabled", () => {
  assertEquals(listEnabledSdkReviewGames(), ["splinterlands-readonly"]);
  const profile = getEnabledSdkReviewProfile("splinterlands-readonly");
  assertEquals(profile.repository, "steem-monsters/splinterlands-js");
  assertEquals(profile.license, "MIT");
  assertEquals(validateSdkReviewProfile(profile), true);
});

Deno.test("unknown games fail closed and are not implicitly enabled", () => {
  assertThrows(() => getEnabledSdkReviewProfile("another-game"), Error, "No independently approved");
  assertThrows(() => getEnabledSdkReviewProfile(""), Error, "No independently approved");
});

Deno.test("profile validation rejects malformed pins, unsafe paths, and excessive files", () => {
  const base = getEnabledSdkReviewProfile("splinterlands-readonly");
  assertEquals(validateSdkReviewProfile({ ...base, sourceFiles: [{ path: "../../secrets.ts", blobSha: "a".repeat(40) }] }), false);
  assertEquals(validateSdkReviewProfile({ ...base, sourceFiles: [{ path: "src/a.ts", blobSha: "not-a-git-sha" }] }), false);
  assertEquals(validateSdkReviewProfile({ ...base, sourceFiles: Array.from({ length: 6 }, (_, i) => ({ path: `src/${i}.ts`, blobSha: "a".repeat(40) })) }), false);
});
