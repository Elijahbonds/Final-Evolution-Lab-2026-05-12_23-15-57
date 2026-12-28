// Server-side feature flags for FEL Build Store V1 (default OFF; only exact '1' is ON).
// Cyber C-8 & C-11: V1.2 Marketplace and Section 6 Community Server Launcher have named default-OFF switches.

export type EnvLike = Record<string, string | undefined>;

export const BUILD_STORE_V1_FLAG_ENV = 'FEL_BUILD_STORE_V1_ENABLED' as const;
export const BUILD_STORE_MARKETPLACE_V12_FLAG_ENV = 'FEL_BUILD_STORE_MARKETPLACE_V12_ENABLED' as const;
export const BUILD_STORE_COMMUNITY_LAUNCHER_FLAG_ENV = 'FEL_BUILD_STORE_COMMUNITY_LAUNCHER_ENABLED' as const;

export function isBuildStoreV1Enabled(env: EnvLike = process.env): boolean {
  return env[BUILD_STORE_V1_FLAG_ENV] === '1';
}

export function isBuildStoreMarketplaceV12Enabled(env: EnvLike = process.env): boolean {
  return isBuildStoreV1Enabled(env) && env[BUILD_STORE_MARKETPLACE_V12_FLAG_ENV] === '1';
}

export function isBuildStoreCommunityLauncherEnabled(env: EnvLike = process.env): boolean {
  return isBuildStoreV1Enabled(env) && env[BUILD_STORE_COMMUNITY_LAUNCHER_FLAG_ENV] === '1';
}
