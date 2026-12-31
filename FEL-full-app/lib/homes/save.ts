/**
 * HOMES: the device copy (lane/homes-cities; coordinator 2026-12-28: "homes save on the device first"). One key, everyone, guests too;
 * every access in try/catch, and the home works without storage. `spare` holds the home a template replaced, so a swap can be undone
 * another day. A copy that cannot be read is kept aside, never overwritten in silence.
 *
 * THE ACCOUNT COPY waits for the owner (docs/HOMES-CITIES-PLAN.md section 12): `homes.account` is 0 and nothing here sends anything. It is
 * account.ts, loaded only when that switch is 1.
 */
import { readBuild, type BuildDoc } from './doc';
import { starterHome } from './templates';

export const HOMES_KEY = 'fel.homes.v1', HOMES_ASIDE_KEY = 'fel.homes.v1.aside';
export interface HomeStore { getItem(k: string): string | null; setItem(k: string, v: string): void }
export interface HomeSave { v: 1; home: BuildDoc; spare: BuildDoc | null; rev: number }

/** The second home, on the coast (homes.coast): kept beside the first, by the same rules. */
export const COAST_HOMES_KEY = 'fel.homes.coast.v1';
export const homeStorage = (): HomeStore | null => { try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; } };

export function loadHome(store: HomeStore | null = homeStorage(), key: string = HOMES_KEY, first: () => BuildDoc = starterHome): HomeSave {
  const fresh = (): HomeSave => ({ v: 1, home: first(), spare: null, rev: 0 });
  let raw: string | null = null;
  try { raw = store?.getItem(key) ?? null; } catch { return fresh(); }
  if (!raw) return fresh();
  try {
    const o = JSON.parse(raw) as { v?: unknown; home?: unknown; spare?: unknown; rev?: unknown };
    const h = o?.v === 1 ? readBuild(o.home) : null;
    if (h?.ok) { const s = readBuild(o.spare); return { v: 1, home: h.doc, spare: s.ok ? s.doc : null, rev: typeof o.rev === 'number' && Number.isFinite(o.rev) ? o.rev : 0 }; }
  } catch { /* kept aside below */ }
  try { store?.setItem(key === HOMES_KEY ? HOMES_ASIDE_KEY : `${key}.aside`, raw); } catch { /* full or blocked: the starter home still opens */ }
  return fresh();
}
/** Write it; false: the device refused (the page says so: a change must not vanish quietly). */
export function storeHome(s: HomeSave, store: HomeStore | null = homeStorage(), key: string = HOMES_KEY): boolean {
  try { if (!store) return false; store.setItem(key, JSON.stringify(s)); return true; } catch { return false; }
}
