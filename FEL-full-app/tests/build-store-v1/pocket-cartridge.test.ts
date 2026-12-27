import { describe, expect, it } from 'vitest';
import {
  CARTRIDGE_CACHE_PREFIX,
  checkStorageGuard,
  clearAllPocketCartridges,
  isAllowedCartridgeAssetUrl,
  isKeepableCartridgeResponse,
  reconcileEvictedCartridges,
  removePocketCartridge,
  savePocketCartridge,
  sha256Hex,
  type CacheLike,
  type CacheStorageLike,
  type CartridgeManifestRecord,
  type ManifestStoreLike,
} from '@/lib/build-store-v1/pocketCartridge';

function createFakeCacheStorage(initialKeys: string[] = []): {
  storage: CacheStorageLike;
  map: Map<string, Map<string, Response>>;
} {
  const map = new Map<string, Map<string, Response>>();
  for (const k of initialKeys) map.set(k, new Map());
  const storage: CacheStorageLike = {
    async open(name: string): Promise<CacheLike> {
      if (!map.has(name)) map.set(name, new Map());
      const bucket = map.get(name)!;
      return {
        async put(req: string, res: Response) {
          bucket.set(req, res);
        },
        async keys() {
          return Array.from(bucket.keys()).map((url) => ({ url }));
        },
      };
    },
    async keys() {
      return Array.from(map.keys());
    },
    async delete(name: string) {
      return map.delete(name);
    },
  };
  return { storage, map };
}

function createFakeManifestStore(): ManifestStoreLike & { rows: Map<string, CartridgeManifestRecord> } {
  const rows = new Map<string, CartridgeManifestRecord>();
  return {
    rows,
    async getAll() {
      return Array.from(rows.values());
    },
    async put(rec) {
      rows.set(rec.slug, rec);
    },
    async delete(slug) {
      rows.delete(slug);
    },
    async clear() {
      rows.clear();
    },
  };
}

describe('Pocket Cartridge security & cache isolation (C-2..C-7)', () => {
  const origin = 'https://go.finalevolutiongroup.com';

  it('uses a non-fel- cache prefix (C-4)', () => {
    expect(CARTRIDGE_CACHE_PREFIX.startsWith('fel-')).toBe(false);
    expect(CARTRIDGE_CACHE_PREFIX).toBe('pocket-cartridge-v1-');
  });

  it('enforces same-origin static allowlist and blocks API/auth/checkout/HTML/cross-origin (C-2, C-7)', () => {
    expect(isAllowedCartridgeAssetUrl('/build-store/cartridges/venice-lines/manifest.json', origin)).toBe(true);
    expect(isAllowedCartridgeAssetUrl('/_next/static/chunks/game.js', origin)).toBe(true);
    expect(isAllowedCartridgeAssetUrl('/models/venice.glb', origin)).toBe(true);

    // Blocked paths
    expect(isAllowedCartridgeAssetUrl('/api/user/me', origin)).toBe(false);
    expect(isAllowedCartridgeAssetUrl('/_next/data/build/play.json', origin)).toBe(false);
    expect(isAllowedCartridgeAssetUrl('/build-store/page.html', origin)).toBe(false);
    expect(isAllowedCartridgeAssetUrl('/build-store/auth/token.json', origin)).toBe(false);
    expect(isAllowedCartridgeAssetUrl('/build-store/stripe/checkout.json', origin)).toBe(false);
    expect(isAllowedCartridgeAssetUrl('https://evil.example/build-store/a.json', origin)).toBe(false);
    expect(isAllowedCartridgeAssetUrl('//evil.example/build-store/a.json', origin)).toBe(false);
    expect(isAllowedCartridgeAssetUrl('/build-store/../api/secret.json', origin)).toBe(false);
    expect(isAllowedCartridgeAssetUrl('/build-store/cartridge.json?token=1', origin)).toBe(false);
  });

  it('validates response status, MIME, redirect, and size cap (C-3)', () => {
    const okRes = new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } });
    expect(isKeepableCartridgeResponse(okRes, 11)).toBe(true);

    const htmlRes = new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } });
    expect(isKeepableCartridgeResponse(htmlRes, 13)).toBe(false);

    const errRes = new Response('err', { status: 500, headers: { 'content-type': 'application/json' } });
    expect(isKeepableCartridgeResponse(errRes, 3)).toBe(false);

    expect(isKeepableCartridgeResponse(okRes, 30 * 1024 * 1024)).toBe(false);
  });

  it('enforces 250 MB low-storage guard and handles missing/throwing estimate() (C-5)', async () => {
    const missing = await checkStorageGuard(10 * 1024 * 1024, undefined);
    expect(missing.ok).toBe(false);
    expect(missing.message).toContain('Not enough space to save this game.');

    const throwing = await checkStorageGuard(10 * 1024 * 1024, {
      estimate: async () => {
        throw new Error('blocked');
      },
    });
    expect(throwing.ok).toBe(false);

    const tight = await checkStorageGuard(20 * 1024 * 1024, {
      estimate: async () => ({ quota: 300 * 1024 * 1024, usage: 60 * 1024 * 1024 }),
    });
    expect(tight.ok).toBe(false);

    const roomy = await checkStorageGuard(20 * 1024 * 1024, {
      estimate: async () => ({ quota: 2 * 1024 * 1024 * 1024, usage: 200 * 1024 * 1024 }),
    });
    expect(roomy.ok).toBe(true);
  });

  it('saves atomically with SHA-256 verification, removes per-game, clears ONLY cartridge caches, and detects eviction (C-3, C-5, C-6)', async () => {
    const { storage, map } = createFakeCacheStorage(['fel-static-v1']);
    const manifest = createFakeManifestStore();
    const payload = '{"slug":"venice-lines","v":"1.0.0"}';
    const expectedHash = await sha256Hex(new TextEncoder().encode(payload).buffer);

    const saved = await savePocketCartridge({
      slug: 'venice-lines',
      title: 'Venice Lines',
      version: '1.0.0',
      origin,
      assets: [{ url: '/build-store/cartridges/venice-lines/manifest.json', bytes: payload.length, sha256: expectedHash }],
      cacheStorage: storage,
      manifestStore: manifest,
      storageApi: { estimate: async () => ({ quota: 4 * 1024 * 1024 * 1024, usage: 100 * 1024 * 1024 }) },
      fetcher: async () => new Response(payload, { status: 200, headers: { 'content-type': 'application/json' } }),
    });

    expect(saved.ok).toBe(true);
    expect(manifest.rows.has('venice-lines')).toBe(true);
    expect(map.has('fel-static-v1')).toBe(true);

    // Clear all preserves shipped 'fel-*' cache (C-6)
    const removedCount = await clearAllPocketCartridges(storage, manifest);
    expect(removedCount).toBe(1);
    expect(manifest.rows.size).toBe(0);
    expect(map.has('fel-static-v1')).toBe(true);

    // Eviction detection prunes orphaned manifest row (C-5)
    await manifest.put({
      slug: 'storm-duel',
      title: 'Storm Duel',
      version: '1.0.0',
      cacheName: `${CARTRIDGE_CACHE_PREFIX}storm-duel-v1.0.0`,
      bytes: 100,
      savedAtIso: new Date().toISOString(),
      assetUrls: [],
    });
    const reconciled = await reconcileEvictedCartridges(storage, manifest);
    expect(reconciled).toEqual([]);
    expect(manifest.rows.has('storm-duel')).toBe(false);

    // Per-game removal works cleanly
    map.set(`${CARTRIDGE_CACHE_PREFIX}the-break-v1.0.0`, new Map());
    await manifest.put({
      slug: 'the-break',
      title: 'The Break',
      version: '1.0.0',
      cacheName: `${CARTRIDGE_CACHE_PREFIX}the-break-v1.0.0`,
      bytes: 100,
      savedAtIso: new Date().toISOString(),
      assetUrls: [],
    });
    await removePocketCartridge('the-break', storage, manifest);
    expect(map.has(`${CARTRIDGE_CACHE_PREFIX}the-break-v1.0.0`)).toBe(false);
    expect(map.has('fel-static-v1')).toBe(true);
  });
});
