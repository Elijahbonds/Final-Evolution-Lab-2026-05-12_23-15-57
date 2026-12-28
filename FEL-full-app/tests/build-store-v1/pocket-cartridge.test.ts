import { describe, expect, it } from 'vitest';
import {
  CARTRIDGE_CACHE_PREFIX,
  checkStorageGuard,
  clearAllPocketCartridges,
  getOfflineStatusLabel,
  isAllowedCartridgeAssetUrl,
  isKeepableCartridgeResponse,
  isOfflinePlayable,
  isValidSha256Hex,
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

describe('Pocket Cartridge security, integrity & SW controller gates (B-1, B-2, C-2..C-7, N-4, N-5, N-8)', () => {
  const origin = 'https://go.finalevolutiongroup.com';

  it('uses a non-fel- cache prefix (C-4)', () => {
    expect(CARTRIDGE_CACHE_PREFIX.startsWith('fel-')).toBe(false);
    expect(CARTRIDGE_CACHE_PREFIX).toBe('pocket-cartridge-v1-');
  });

  it('gates offline-ready badge and offline Quick Play on controlling SW (B-2)', () => {
    expect(isOfflinePlayable(true, false)).toBe(false);
    expect(isOfflinePlayable(true, true)).toBe(true);
    expect(getOfflineStatusLabel(true, true, false, 10 * 1024 * 1024)).toBe(
      'Cached · Needs Internet (offline mode off)',
    );
    expect(getOfflineStatusLabel(false, true, false, 10 * 1024 * 1024)).toBe('Needs Internet');
    expect(getOfflineStatusLabel(false, true, true, 18 * 1024 * 1024)).toBe('Pocket Cartridge · 18 MB');
  });

  it('enforces relative same-origin static allowlist and blocks SVG/absolute/API/auth/checkout/HTML (C-2, C-7, N-4)', () => {
    expect(isAllowedCartridgeAssetUrl('/build-store/cartridges/venice-lines/manifest.json', origin)).toBe(true);
    expect(isAllowedCartridgeAssetUrl('/_next/static/chunks/game.js', origin)).toBe(true);
    expect(isAllowedCartridgeAssetUrl('/models/venice.glb', origin)).toBe(true);

    // Blocked paths (including absolute URLs and .svg per N-4)
    expect(isAllowedCartridgeAssetUrl('https://go.finalevolutiongroup.com/build-store/a.json', origin)).toBe(false);
    expect(isAllowedCartridgeAssetUrl('/icons/logo.svg', origin)).toBe(false);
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

  it('rejects HTML, Set-Cookie, no-store/private, octet-stream, redirected, and opaque responses (C-3, N-4)', () => {
    const okRes = new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } });
    expect(isKeepableCartridgeResponse(okRes, 11)).toBe(true);

    const cookieRes = new Response('{"ok":true}', {
      status: 200,
      headers: { 'content-type': 'application/json', 'set-cookie': 'sid=1' },
    });
    expect(isKeepableCartridgeResponse(cookieRes, 11)).toBe(false);

    const noStoreRes = new Response('{"ok":true}', {
      status: 200,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    });
    expect(isKeepableCartridgeResponse(noStoreRes, 11)).toBe(false);

    const privateRes = new Response('{"ok":true}', {
      status: 200,
      headers: { 'content-type': 'application/json', 'cache-control': 'private, max-age=60' },
    });
    expect(isKeepableCartridgeResponse(privateRes, 11)).toBe(false);

    const octetRes = new Response('bin', { status: 200, headers: { 'content-type': 'application/octet-stream' } });
    expect(isKeepableCartridgeResponse(octetRes, 3)).toBe(false);

    const redirectedLike = {
      status: 200,
      redirected: true,
      type: 'basic',
      headers: new Headers({ 'content-type': 'application/json' }),
    } as unknown as Response;
    expect(isKeepableCartridgeResponse(redirectedLike, 10)).toBe(false);

    const opaqueLike = {
      status: 200,
      redirected: false,
      type: 'opaque',
      headers: new Headers({ 'content-type': 'application/json' }),
    } as unknown as Response;
    expect(isKeepableCartridgeResponse(opaqueLike, 10)).toBe(false);
  });

  it('fails closed BEFORE fetching on missing/malformed SHA-256 and leaves no partial cache on mismatch (B-1)', async () => {
    expect(isValidSha256Hex('')).toBe(false);
    expect(isValidSha256Hex('not-a-hash')).toBe(false);

    const { storage, map } = createFakeCacheStorage();
    const manifest = createFakeManifestStore();
    let fetchCalls = 0;

    const malformed = await savePocketCartridge({
      slug: 'venice-lines',
      title: 'Venice Lines',
      version: '1.0.0',
      origin,
      assets: [{ url: '/build-store/cartridges/venice-lines/manifest.json', bytes: 10, sha256: 'bad' }],
      cacheStorage: storage,
      manifestStore: manifest,
      storageApi: { estimate: async () => ({ quota: 4 * 1024 * 1024 * 1024, usage: 100 * 1024 * 1024 }) },
      fetcher: async () => {
        fetchCalls += 1;
        return new Response('{"x":1}', { status: 200, headers: { 'content-type': 'application/json' } });
      },
    });
    expect(malformed.ok).toBe(false);
    expect(fetchCalls).toBe(0);
    expect(map.size).toBe(0);

    const mismatched = await savePocketCartridge({
      slug: 'venice-lines',
      title: 'Venice Lines',
      version: '1.0.0',
      origin,
      assets: [{ url: '/build-store/cartridges/venice-lines/manifest.json', bytes: 10, sha256: 'a'.repeat(64) }],
      cacheStorage: storage,
      manifestStore: manifest,
      storageApi: { estimate: async () => ({ quota: 4 * 1024 * 1024 * 1024, usage: 100 * 1024 * 1024 }) },
      fetcher: async () => new Response('{"tampered":true}', { status: 200, headers: { 'content-type': 'application/json' } }),
    });
    expect(mismatched.ok).toBe(false);
    expect(map.size).toBe(0);
    expect(manifest.rows.size).toBe(0);
  });

  it('enforces 250 MB low-storage guard and handles missing/throwing estimate() (C-5)', async () => {
    expect((await checkStorageGuard(10 * 1024 * 1024, undefined)).ok).toBe(false);
    expect(
      (
        await checkStorageGuard(10 * 1024 * 1024, {
          estimate: async () => {
            throw new Error('blocked');
          },
        })
      ).ok,
    ).toBe(false);
    expect(
      (
        await checkStorageGuard(20 * 1024 * 1024, {
          estimate: async () => ({ quota: 2 * 1024 * 1024 * 1024, usage: 200 * 1024 * 1024 }),
        })
      ).ok,
    ).toBe(true);
  });

  it('isolates old-generation cleanup errors (N-8), verifies per-asset eviction (N-5), and preserves fel-* on Clear All (C-6)', async () => {
    const { storage, map } = createFakeCacheStorage(['fel-static-v1', `${CARTRIDGE_CACHE_PREFIX}venice-lines-v0.9.0`]);
    const manifest = createFakeManifestStore();
    const payload = '{"slug":"venice-lines","v":"1.0.0"}';
    const expectedHash = await sha256Hex(new TextEncoder().encode(payload).buffer);

    // Throw when deleting old generation cache to verify N-8 isolation
    const flakyStorage: CacheStorageLike = {
      open: storage.open,
      keys: storage.keys,
      async delete(name: string) {
        if (name.endsWith('v0.9.0')) throw new Error('cleanup blip');
        return storage.delete(name);
      },
    };

    const saved = await savePocketCartridge({
      slug: 'venice-lines',
      title: 'Venice Lines',
      version: '1.0.0',
      origin,
      assets: [{ url: '/build-store/cartridges/venice-lines/manifest.json', bytes: payload.length, sha256: expectedHash }],
      cacheStorage: flakyStorage,
      manifestStore: manifest,
      storageApi: { estimate: async () => ({ quota: 4 * 1024 * 1024 * 1024, usage: 100 * 1024 * 1024 }) },
      fetcher: async () => new Response(payload, { status: 200, headers: { 'content-type': 'application/json' } }),
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) throw new Error('expected ok');
    expect(map.has(saved.record.cacheName)).toBe(true);
    expect(manifest.rows.has('venice-lines')).toBe(true);

    // Partial asset eviction: remove the asset from the bucket while cache name still exists (N-5)
    map.get(saved.record.cacheName)!.clear();
    const reconciled = await reconcileEvictedCartridges(storage, manifest);
    expect(reconciled).toEqual([]);
    expect(manifest.rows.has('venice-lines')).toBe(false);

    // Clear All preserves fel-static-v1 (C-6)
    await clearAllPocketCartridges(storage, manifest);
    expect(map.has('fel-static-v1')).toBe(true);

    // Per-game removal works cleanly
    map.set(`${CARTRIDGE_CACHE_PREFIX}the-break-v1.0.0`, new Map());
    await removePocketCartridge('the-break', storage, manifest);
    expect(map.has(`${CARTRIDGE_CACHE_PREFIX}the-break-v1.0.0`)).toBe(false);
    expect(map.has('fel-static-v1')).toBe(true);
  });
});
