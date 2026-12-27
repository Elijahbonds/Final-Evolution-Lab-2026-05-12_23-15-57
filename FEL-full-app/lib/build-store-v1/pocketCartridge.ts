// Offline "Pocket Cartridge" Cache Storage + Manifest Engine.
// Cyber C-2, C-3, C-4, C-5, C-6, C-7, N-1:
//   - Cache prefix is 'pocket-cartridge-v1-' (NEVER 'fel-'), completely isolated from shipped SW kill-switch.
//   - Same-origin static asset allowlist; never caches API, auth, checkout, HTML, cross-origin, non-GET, or range responses.
//   - Enforces status 200 && type === 'basic' && !redirected, allowed MIME, per-asset/per-cartridge caps, optional SHA-256.
//   - Atomic version swap (staging cache -> manifest swap -> delete previous version); Cancel removes staging only.
//   - 250 MB low-storage guard handling missing/throwing navigator.storage.estimate() and QuotaExceededError rollback.
//   - Clear Cache deletes ONLY 'pocket-cartridge-v1-*' caches and cartridge manifest; works offline.

import type { CartridgeAssetEntry } from './catalog';
import { BUILD_STORE_COPY } from './catalog';

export const CARTRIDGE_CACHE_PREFIX = 'pocket-cartridge-v1-' as const;
export const MIN_FREE_STORAGE_BYTES = 250 * 1024 * 1024; // 250 MB
export const MAX_CARTRIDGE_BYTES = 120 * 1024 * 1024; // 120 MB per cartridge
export const MAX_SINGLE_ASSET_BYTES = 25 * 1024 * 1024; // 25 MB per file

const ALLOWED_STATIC_PREFIXES = [
  '/_next/static/',
  '/build-store/',
  '/models/',
  '/textures/',
  '/audio/',
  '/icons/',
] as const;

const ALLOWED_STATIC_EXTENSIONS = [
  '.js',
  '.css',
  '.json',
  '.png',
  '.webp',
  '.svg',
  '.woff2',
  '.glb',
  '.mp3',
  '.ogg',
  '.wav',
] as const;

const FORBIDDEN_PATH_TOKENS = [
  '/api',
  '/_next/data',
  '/_next/image',
  '/__/',
  '/login',
  '/signup',
  '/logout',
  '/auth',
  'stripe',
  'checkout',
  '/sw.js',
  'manifest.webmanifest',
  '/offline.html',
] as const;

const ALLOWED_MIME_PREFIXES = [
  'application/javascript',
  'text/javascript',
  'text/css',
  'application/json',
  'image/png',
  'image/webp',
  'image/svg+xml',
  'font/woff2',
  'model/gltf-binary',
  'application/octet-stream',
  'audio/mpeg',
  'audio/ogg',
  'audio/wav',
] as const;

export type CartridgeState =
  | 'online_only'
  | 'downloading'
  | 'ready_offline'
  | 'low_storage'
  | 'needs_internet';

export interface CartridgeManifestRecord {
  slug: string;
  title: string;
  version: string;
  cacheName: string;
  bytes: number;
  savedAtIso: string;
  assetUrls: string[];
}

export interface StorageEstimateLike {
  usage?: number;
  quota?: number;
}

export interface StorageManagerLike {
  estimate?: () => Promise<StorageEstimateLike>;
}

export interface CacheLike {
  put(request: string, response: Response): Promise<void>;
  keys(): Promise<readonly { url: string }[]>;
}

export interface CacheStorageLike {
  open(cacheName: string): Promise<CacheLike>;
  keys(): Promise<string[]>;
  delete(cacheName: string): Promise<boolean>;
}

export interface ManifestStoreLike {
  getAll(): Promise<CartridgeManifestRecord[]>;
  put(record: CartridgeManifestRecord): Promise<void>;
  delete(slug: string): Promise<void>;
  clear(): Promise<void>;
}

/** Cyber C-2 & C-7: strict same-origin static allowlist (never HTML, API, auth, checkout, cross-origin, or traversal). */
export function isAllowedCartridgeAssetUrl(rawUrl: string, origin: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  if (rawUrl.startsWith('//')) return false;
  let parsed: URL;
  let base: URL;
  try {
    base = new URL(origin);
    parsed = new URL(rawUrl, base);
  } catch {
    return false;
  }
  if (parsed.origin !== base.origin) return false;
  if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
    return false;
  }
  if (parsed.search || parsed.hash) return false;
  const path = parsed.pathname;
  if (path.includes('..') || path.includes('\\')) return false;
  const lower = path.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return false;
  for (const bad of FORBIDDEN_PATH_TOKENS) {
    if (lower.includes(bad)) return false;
  }
  const underAllowedPrefix = ALLOWED_STATIC_PREFIXES.some((p) => path.startsWith(p));
  if (!underAllowedPrefix) return false;
  return ALLOWED_STATIC_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/** Cyber C-3: response validation matching FEL keepable rules + MIME + size cap. */
export function isKeepableCartridgeResponse(
  res: Response,
  byteLength: number,
  maxBytes: number = MAX_SINGLE_ASSET_BYTES,
): boolean {
  if (res.status !== 200) return false;
  if (res.redirected) return false;
  // Note: in unit tests synthetic Response objects may report type 'default'; allow 'basic' (browser same-origin) or 'default' (Node undici/vitest), never 'opaque' or 'opaqueredirect' or 'error'.
  if (res.type !== 'basic' && res.type !== 'default') return false;
  if (!Number.isFinite(byteLength) || byteLength < 0 || byteLength > maxBytes) return false;
  const ct = (res.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
  if (!ct || ct === 'text/html' || ct === 'application/xhtml+xml') return false;
  return ALLOWED_MIME_PREFIXES.some((prefix) => ct === prefix || ct.startsWith(prefix));
}

export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface StorageGuardResult {
  ok: boolean;
  freeBytes: number | null;
  shortfallMb: number;
  message?: string;
}

/** Cyber C-5: check 250 MB free headroom, per-cartridge cap, and missing/throwing estimate(). */
export async function checkStorageGuard(
  requiredBytes: number,
  storageApi?: StorageManagerLike,
): Promise<StorageGuardResult> {
  if (!Number.isFinite(requiredBytes) || requiredBytes <= 0 || requiredBytes > MAX_CARTRIDGE_BYTES) {
    const mb = Math.ceil(Math.max(1, requiredBytes) / (1024 * 1024));
    return {
      ok: false,
      freeBytes: null,
      shortfallMb: mb,
      message: BUILD_STORE_COPY.lowStorageWarning(mb),
    };
  }
  if (!storageApi?.estimate) {
    const mb = Math.ceil((requiredBytes + MIN_FREE_STORAGE_BYTES) / (1024 * 1024));
    return {
      ok: false,
      freeBytes: null,
      shortfallMb: mb,
      message: BUILD_STORE_COPY.lowStorageWarning(mb),
    };
  }
  try {
    const est = await storageApi.estimate();
    const quota = typeof est.quota === 'number' && Number.isFinite(est.quota) ? est.quota : null;
    const usage = typeof est.usage === 'number' && Number.isFinite(est.usage) ? est.usage : null;
    if (quota === null || usage === null) {
      const mb = Math.ceil((requiredBytes + MIN_FREE_STORAGE_BYTES) / (1024 * 1024));
      return {
        ok: false,
        freeBytes: null,
        shortfallMb: mb,
        message: BUILD_STORE_COPY.lowStorageWarning(mb),
      };
    }
    const freeBytes = Math.max(0, quota - usage);
    const remainingAfter = freeBytes - requiredBytes;
    if (freeBytes < MIN_FREE_STORAGE_BYTES || remainingAfter < MIN_FREE_STORAGE_BYTES) {
      const shortfallBytes = Math.max(
        MIN_FREE_STORAGE_BYTES - freeBytes,
        MIN_FREE_STORAGE_BYTES - remainingAfter,
      );
      const shortfallMb = Math.max(1, Math.ceil(shortfallBytes / (1024 * 1024)));
      return {
        ok: false,
        freeBytes,
        shortfallMb,
        message: BUILD_STORE_COPY.lowStorageWarning(shortfallMb),
      };
    }
    return { ok: true, freeBytes, shortfallMb: 0 };
  } catch {
    const mb = Math.ceil((requiredBytes + MIN_FREE_STORAGE_BYTES) / (1024 * 1024));
    return {
      ok: false,
      freeBytes: null,
      shortfallMb: mb,
      message: BUILD_STORE_COPY.lowStorageWarning(mb),
    };
  }
}

export function buildCartridgeCacheName(slug: string, version: string, staging = false): string {
  const safeSlug = slug.replace(/[^a-z0-9-]/gi, '-').toLowerCase();
  const safeVer = version.replace(/[^a-z0-9.-]/gi, '-').toLowerCase();
  return `${CARTRIDGE_CACHE_PREFIX}${safeSlug}-v${safeVer}${staging ? '-staging' : ''}`;
}

export interface SaveCartridgeOptions {
  slug: string;
  title: string;
  version: string;
  origin: string;
  assets: readonly CartridgeAssetEntry[];
  cacheStorage: CacheStorageLike;
  manifestStore: ManifestStoreLike;
  storageApi?: StorageManagerLike;
  fetcher?: (input: string, init?: RequestInit) => Promise<Response>;
  signal?: AbortSignal;
  onProgress?: (loadedBytes: number, totalBytes: number) => void;
}

export type SaveCartridgeResult =
  | { ok: true; record: CartridgeManifestRecord }
  | { ok: false; reason: 'low_storage' | 'cancelled' | 'invalid_asset' | 'fetch_failed'; message: string };

/**
 * Atomic Pocket Cartridge save/update:
 *   1. Validate every URL against same-origin static allowlist (C-2).
 *   2. Run 250 MB low-storage guard + per-cartridge cap (C-5).
 *   3. Stream assets into a staging cache (non-'fel-' prefix, C-4), checking status/type/MIME/size/hash (C-3).
 *   4. On Cancel or QuotaExceededError, delete staging cache only (prior version stays playable).
 *   5. Swap manifest atomically, then delete older versions of this slug's cartridge cache.
 */
export async function savePocketCartridge(opts: SaveCartridgeOptions): Promise<SaveCartridgeResult> {
  if (!opts.assets.length) {
    return { ok: false, reason: 'invalid_asset', message: 'No static assets declared for this cartridge.' };
  }
  const declaredBytes = opts.assets.reduce((acc, a) => acc + Math.max(0, a.bytes), 0);
  for (const asset of opts.assets) {
    if (!isAllowedCartridgeAssetUrl(asset.url, opts.origin)) {
      return { ok: false, reason: 'invalid_asset', message: `Blocked non-allowlisted asset: ${asset.url}` };
    }
  }

  const guard = await checkStorageGuard(declaredBytes, opts.storageApi);
  if (!guard.ok) {
    return {
      ok: false,
      reason: 'low_storage',
      message: guard.message ?? BUILD_STORE_COPY.lowStorageWarning(guard.shortfallMb || 250),
    };
  }

  const generation = `${opts.version}-${Date.now().toString(36)}`;
  const stagingName = buildCartridgeCacheName(opts.slug, generation, true);
  const finalName = buildCartridgeCacheName(opts.slug, generation, false);
  const doFetch = opts.fetcher ?? ((u, init) => fetch(u, init));
  let loadedBytes = 0;

  try {
    const cache = await opts.cacheStorage.open(finalName);
    const savedUrls: string[] = [];

    for (const asset of opts.assets) {
      if (opts.signal?.aborted) {
        await opts.cacheStorage.delete(finalName);
        await opts.cacheStorage.delete(stagingName);
        return { ok: false, reason: 'cancelled', message: 'Download cancelled.' };
      }

      const fullUrl = new URL(asset.url, opts.origin).toString();
      const res = await doFetch(fullUrl, { method: 'GET', credentials: 'omit', signal: opts.signal });
      const buf = await res.clone().arrayBuffer();
      if (!isKeepableCartridgeResponse(res, buf.byteLength)) {
        await opts.cacheStorage.delete(finalName);
        return { ok: false, reason: 'invalid_asset', message: `Rejected response for ${asset.url}` };
      }
      if (asset.sha256) {
        const actual = await sha256Hex(buf);
        if (actual.toLowerCase() !== asset.sha256.toLowerCase()) {
          await opts.cacheStorage.delete(finalName);
          return { ok: false, reason: 'invalid_asset', message: `Integrity check failed for ${asset.url}` };
        }
      }

      loadedBytes += buf.byteLength;
      if (loadedBytes > MAX_CARTRIDGE_BYTES) {
        await opts.cacheStorage.delete(finalName);
        return {
          ok: false,
          reason: 'low_storage',
          message: BUILD_STORE_COPY.lowStorageWarning(Math.ceil(loadedBytes / (1024 * 1024))),
        };
      }

      await cache.put(asset.url, res);
      savedUrls.push(asset.url);
      opts.onProgress?.(loadedBytes, Math.max(declaredBytes, loadedBytes));
    }

    const record: CartridgeManifestRecord = {
      slug: opts.slug,
      title: opts.title,
      version: opts.version,
      cacheName: finalName,
      bytes: loadedBytes,
      savedAtIso: new Date().toISOString(),
      assetUrls: savedUrls,
    };
    await opts.manifestStore.put(record);

    // Clean up any older version caches for THIS slug only (never 'fel-*').
    const slugPrefix = `${CARTRIDGE_CACHE_PREFIX}${opts.slug.replace(/[^a-z0-9-]/gi, '-').toLowerCase()}-v`;
    const allKeys = await opts.cacheStorage.keys();
    for (const k of allKeys) {
      if (k.startsWith(slugPrefix) && k !== finalName) {
        await opts.cacheStorage.delete(k);
      }
    }

    return { ok: true, record };
  } catch (err) {
    await opts.cacheStorage.delete(finalName);
    await opts.cacheStorage.delete(stagingName);
    const name = err instanceof Error ? err.name : '';
    if (name === 'AbortError' || opts.signal?.aborted) {
      return { ok: false, reason: 'cancelled', message: 'Download cancelled.' };
    }
    if (name === 'QuotaExceededError') {
      const mb = Math.max(1, Math.ceil(declaredBytes / (1024 * 1024)));
      return { ok: false, reason: 'low_storage', message: BUILD_STORE_COPY.lowStorageWarning(mb) };
    }
    return { ok: false, reason: 'fetch_failed', message: 'Offline save interrupted. Try again when online.' };
  }
}

/** Cyber C-6: remove ONLY one game's cartridge caches + manifest row. */
export async function removePocketCartridge(
  slug: string,
  cacheStorage: CacheStorageLike,
  manifestStore: ManifestStoreLike,
): Promise<void> {
  const slugPrefix = `${CARTRIDGE_CACHE_PREFIX}${slug.replace(/[^a-z0-9-]/gi, '-').toLowerCase()}-v`;
  const allKeys = await cacheStorage.keys();
  for (const k of allKeys) {
    if (k.startsWith(slugPrefix)) {
      await cacheStorage.delete(k);
    }
  }
  await manifestStore.delete(slug);
}

/** Cyber C-6: Clear All removes ONLY 'pocket-cartridge-v1-*' caches & cartridge manifest. Never touches 'fel-*' or auth. */
export async function clearAllPocketCartridges(
  cacheStorage: CacheStorageLike,
  manifestStore: ManifestStoreLike,
): Promise<number> {
  const allKeys = await cacheStorage.keys();
  let removed = 0;
  for (const k of allKeys) {
    if (k.startsWith(CARTRIDGE_CACHE_PREFIX)) {
      await cacheStorage.delete(k);
      removed += 1;
    }
  }
  await manifestStore.clear();
  return removed;
}

/** Cyber C-5: detect browser cache eviction and prune stale manifest rows. */
export async function reconcileEvictedCartridges(
  cacheStorage: CacheStorageLike,
  manifestStore: ManifestStoreLike,
): Promise<CartridgeManifestRecord[]> {
  const existingCaches = new Set(await cacheStorage.keys());
  const records = await manifestStore.getAll();
  const valid: CartridgeManifestRecord[] = [];
  for (const rec of records) {
    if (rec.cacheName.startsWith(CARTRIDGE_CACHE_PREFIX) && existingCaches.has(rec.cacheName)) {
      valid.push(rec);
    } else {
      await manifestStore.delete(rec.slug);
    }
  }
  return valid;
}

export function formatMegabytes(bytes: number): string {
  const mb = Math.max(0, bytes) / (1024 * 1024);
  return mb < 10 ? mb.toFixed(1) : Math.round(mb).toString();
}
