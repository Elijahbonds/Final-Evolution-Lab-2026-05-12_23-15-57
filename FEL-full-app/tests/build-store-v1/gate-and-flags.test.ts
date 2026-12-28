import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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

describe('FEL Build Store V1 server-side age gate & page ordering (C-11, C-12, N-7)', () => {
  const now = new Date('2026-12-27T12:00:00Z');

  it('returns not-found (404) when flag is off, regardless of age', () => {
    expect(buildStoreAccess({ storeOn: false, dobYear: 1995, now })).toEqual({ kind: 'not-found' });
  });

  it('enforces exact boundary years in 2026: 2013 blocked (<13), 2012 teen (13-17), 1995 adult', () => {
    expect(buildStoreAccess({ storeOn: true, dobYear: 2016, now })).toEqual({ kind: 'not-found' });
    expect(buildStoreAccess({ storeOn: true, dobYear: 2013, now })).toEqual({ kind: 'not-found' });
    expect(buildStoreAccess({ storeOn: true, dobYear: 2012, now })).toEqual({
      kind: 'store',
      adultOnlyFeatures: false,
    });
    expect(buildStoreAccess({ storeOn: true, dobYear: 1995, now })).toEqual({
      kind: 'store',
      adultOnlyFeatures: true,
    });
  });

  it('returns age-prompt for unknown / missing birth year', () => {
    expect(buildStoreAccess({ storeOn: true, dobYear: null, now })).toEqual({ kind: 'age-prompt' });
    expect(buildStoreAccess({ storeOn: true, dobYear: undefined, now })).toEqual({ kind: 'age-prompt' });
  });

  it('checks flag BEFORE session and redirects signed-out visitors before DB age read', () => {
    const pageSrc = readFileSync(join(process.cwd(), 'app/play/build-store/page.tsx'), 'utf8');
    const flagIdx = pageSrc.indexOf('if (!isBuildStoreV1Enabled()) notFound();');
    const sessionIdx = pageSrc.indexOf('getServerSession(authOptions)');
    const redirectIdx = pageSrc.indexOf("if (!me) redirect(loginPath('/play/build-store'));");
    const dobIdx = pageSrc.indexOf('readDobYear(prisma, me');
    expect(flagIdx).toBeGreaterThan(-1);
    expect(sessionIdx).toBeGreaterThan(flagIdx);
    expect(redirectIdx).toBeGreaterThan(sessionIdx);
    expect(dobIdx).toBeGreaterThan(redirectIdx);
  });
});
