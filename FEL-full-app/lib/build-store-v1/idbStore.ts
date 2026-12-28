'use client';

// Local-only IndexedDB manifest + offline personal-best storage for FEL Build Store V1 ($0/mo, zero cloud storage).
// Cyber C-6 & N-1: isolated database name ('fel-pocket-cartridge-db'); Clear Cache never touches auth/session/settings.

import type { CartridgeManifestRecord, ManifestStoreLike } from './pocketCartridge';

const DB_NAME = 'fel-pocket-cartridge-db';
const DB_VERSION = 1;
const MANIFEST_STORE = 'cartridge_manifest';
const SHELF_STORE = 'house_shelf';

export interface HouseShelfEntry {
  slug: string;
  grabbed: boolean;
  bestRun: number | null;
  lastPlayedIso: string | null;
  labLegendEarned: boolean;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MANIFEST_STORE)) {
        db.createObjectStore(MANIFEST_STORE, { keyPath: 'slug' });
      }
      if (!db.objectStoreNames.contains(SHELF_STORE)) {
        db.createObjectStore(SHELF_STORE, { keyPath: 'slug' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

export function createBrowserManifestStore(): ManifestStoreLike {
  const memoryFallback = new Map<string, CartridgeManifestRecord>();

  return {
    async getAll(): Promise<CartridgeManifestRecord[]> {
      try {
        const db = await openDb();
        return await new Promise<CartridgeManifestRecord[]>((resolve, reject) => {
          const tx = db.transaction(MANIFEST_STORE, 'readonly');
          const req = tx.objectStore(MANIFEST_STORE).getAll();
          req.onsuccess = () => resolve((req.result as CartridgeManifestRecord[]) ?? []);
          req.onerror = () => reject(req.error);
        });
      } catch {
        return Array.from(memoryFallback.values());
      }
    },
    async put(record: CartridgeManifestRecord): Promise<void> {
      if (typeof indexedDB === 'undefined') {
        memoryFallback.set(record.slug, record);
        return;
      }
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(MANIFEST_STORE, 'readwrite');
        tx.objectStore(MANIFEST_STORE).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
      });
      memoryFallback.set(record.slug, record);
    },
    async delete(slug: string): Promise<void> {
      memoryFallback.delete(slug);
      try {
        const db = await openDb();
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(MANIFEST_STORE, 'readwrite');
          tx.objectStore(MANIFEST_STORE).delete(slug);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      } catch {
        // Fallback already updated.
      }
    },
    async clear(): Promise<void> {
      memoryFallback.clear();
      try {
        const db = await openDb();
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(MANIFEST_STORE, 'readwrite');
          tx.objectStore(MANIFEST_STORE).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      } catch {
        // Fallback already updated.
      }
    },
  };
}

export async function readHouseShelf(): Promise<Record<string, HouseShelfEntry>> {
  try {
    const db = await openDb();
    const rows = await new Promise<HouseShelfEntry[]>((resolve, reject) => {
      const tx = db.transaction(SHELF_STORE, 'readonly');
      const req = tx.objectStore(SHELF_STORE).getAll();
      req.onsuccess = () => resolve((req.result as HouseShelfEntry[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    const out: Record<string, HouseShelfEntry> = {};
    for (const r of rows) out[r.slug] = r;
    return out;
  } catch {
    return {};
  }
}

export async function saveHouseShelfEntry(entry: HouseShelfEntry): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SHELF_STORE, 'readwrite');
      tx.objectStore(SHELF_STORE).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-blocking local-only fallback.
  }
}
