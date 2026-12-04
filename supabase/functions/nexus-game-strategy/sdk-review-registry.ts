/**
 * NEXUS licensed SDK review registry.
 *
 * A profile is enabled only after repository ownership/source scope, license text,
 * package metadata, immutable Git blob IDs, and static-review safety tests have
 * been independently checked. Adding a profile does not grant gameplay permissions.
 */
export type SdkReviewProfile = Readonly<{
  gameSlug: string;
  repository: string;
  license: "MIT";
  packageName: string;
  licenseBlobSha: string;
  packageBlobSha: string;
  sourceFiles: ReadonlyArray<Readonly<{ path: string; blobSha: string }>>;
  enabled: boolean;
}>;

const profiles: Readonly<Record<string, SdkReviewProfile>> = Object.freeze({
  "splinterlands-readonly": Object.freeze({
    gameSlug: "splinterlands-readonly",
    repository: "steem-monsters/splinterlands-js",
    license: "MIT",
    packageName: "splinterlands-js",
    licenseBlobSha: "32ca5d31ccbd1fa9152bb26ed1962144a49697fd",
    packageBlobSha: "b9a57ba66ee9b24fe5c1fe8526eead7dac1a16f5",
    sourceFiles: Object.freeze([
      Object.freeze({
        path: "src/classes/card_details.js",
        blobSha: "81b982b4ff4e5cc7f09174103ae28fc9f0dea48c",
      }),
    ]),
    enabled: true,
  }),
});

export function getEnabledSdkReviewProfile(gameSlug: string): SdkReviewProfile {
  const profile = profiles[gameSlug];
  if (!profile || !profile.enabled) {
    throw new Error("No independently approved licensed SDK review profile is enabled for this game.");
  }
  return profile;
}

export function listEnabledSdkReviewGames(): string[] {
  return Object.values(profiles).filter(profile => profile.enabled).map(profile => profile.gameSlug);
}

/** Fail-closed metadata validation used by registry onboarding and CI tests. */
export function validateSdkReviewProfile(profile: SdkReviewProfile): boolean {
  if (!/^[a-z0-9][a-z0-9-]{1,79}$/.test(profile.gameSlug)) return false;
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(profile.repository)) return false;
  if (profile.license !== "MIT" || !profile.packageName.trim()) return false;
  if (![profile.licenseBlobSha, profile.packageBlobSha, ...profile.sourceFiles.map(file => file.blobSha)]
    .every(sha => /^[a-f0-9]{40}$/.test(sha))) return false;
  if (!profile.sourceFiles.length || profile.sourceFiles.length > 5) return false;
  if (new Set(profile.sourceFiles.map(file => file.path)).size !== profile.sourceFiles.length) return false;
  return profile.sourceFiles.every(file =>
    file.path.startsWith("src/") &&
    !file.path.includes("..") &&
    !/\.(?:test|spec)\./i.test(file.path) &&
    typeof file.path === "string"
  );
}
