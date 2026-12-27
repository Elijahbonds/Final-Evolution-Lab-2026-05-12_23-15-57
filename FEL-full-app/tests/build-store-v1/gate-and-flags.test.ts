import { describe, expect, it } from 'vitest';
import {
  isBuildStoreCommunityLauncherEnabled,
  isBuildStoreMarketplaceV12Enabled,
  isBuildStoreV1Enabled,
} from '@/lib/build-store-v1/flags';
import { buildStoreAccess } from '@/lib/build-store-v1/gate';

describe('FEL Build Store V1 flags (C-8, C-11)', () => {
  it('defaults all three switches OFF and enables only on exact "1"', () => {
    expect(isBuildStoreV1Enabled({})).toBe(false);
    expect(isBuildStoreV1Enabled({ FEL_BUILD_STORE_V1_ENABLED: '0' })).toBe(false);
    expect(isBuildStoreV1Enabled({ FEL_BUILD_STORE_V1_ENABLED: 'true' })).toBe(false);
    expect(isBuildStoreV1Enabled({ FEL_BUILD_STORE_V1_ENABLED: '1' })).toBe(true);

    // Marketplace V1.2 & Section 6 Community Launcher require V1 flag AND their own exact '1'
    expect(isBuildStoreMarketplaceV12Enabled({ FEL_BUILD_STORE_MARKETPLACE_V12_ENABLED: '1' })).toBe(false);
    expect(
      isBuildStoreMarketplaceV12Enabled({
        FEL_BUILD_STORE_V1_ENABLED: '1',
        FEL_BUILD_STORE_MARKETPLACE_V12_ENABLED: '0',
      }),
    ).toBe(false);
    expect(
      isBuildStoreMarketplaceV12Enabled({
        FEL_BUILD_STORE_V1_ENABLED: '1',
        FEL_BUILD_STORE_MARKETPLACE_V12_ENABLED: '1',
      }),
    ).toBe(true);

    expect(
      isBuildStoreCommunityLauncherEnabled({ FEL_BUILD_STORE_COMMUNITY_LAUNCHER_ENABLED: '1' }),
    ).toBe(false);
    expect(
      isBuildStoreCommunityLauncherEnabled({
        FEL_BUILD_STORE_V1_ENABLED: '1',
        FEL_BUILD_STORE_COMMUNITY_LAUNCHER_ENABLED: '1',
      }),
    ).toBe(true);
  });
});

describe('FEL Build Store V1 server-side age gate (C-11, C-12)', () => {
  const now = new Date('2026-12-27T12:00:00Z');

  it('returns not-found (404) when flag is off, regardless of age', () => {
    expect(buildStoreAccess({ storeOn: false, dobYear: 1995, now })).toEqual({ kind: 'not-found' });
  });

  it('returns not-found (404) for under-13 accounts', () => {
    expect(buildStoreAccess({ storeOn: true, dobYear: 2016, now })).toEqual({ kind: 'not-found' });
  });

  it('returns age-prompt for unknown / missing birth year', () => {
    expect(buildStoreAccess({ storeOn: true, dobYear: null, now })).toEqual({ kind: 'age-prompt' });
    expect(buildStoreAccess({ storeOn: true, dobYear: undefined, now })).toEqual({ kind: 'age-prompt' });
  });

  it('allows teens (13-17) into free V1 store with adultOnlyFeatures=false', () => {
    expect(buildStoreAccess({ storeOn: true, dobYear: 2011, now })).toEqual({
      kind: 'store',
      adultOnlyFeatures: false,
    });
  });

  it('allows verified adults (18+) into free V1 store with adultOnlyFeatures=true', () => {
    expect(buildStoreAccess({ storeOn: true, dobYear: 1995, now })).toEqual({
      kind: 'store',
      adultOnlyFeatures: true,
    });
  });
});
