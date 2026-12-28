/**
 * WHERE A PLACE WAS OPENED FROM, kept while you are away from it again (lane/travel, 2026-12-28; docs/WORLD-SEAMS.md).
 *
 * The Coast and the story read `?from=city&spot=` to know their way out. Going on from there (a surf heat, the Sanctuary) and coming back
 * opened them without it, so the boat left for the old Venice page instead of the city and the story said "Back to Play". The place now writes
 * its origin down when it is opened with one, and reads it when you come BACK to it (`from=sanctuary`, or the coast's own `?spot=`). Opened
 * afresh (a link, the Play tab) it starts clean. sessionStorage, three hours, like the other return marks; every access is guarded.
 */
export type OriginPlace = 'coast' | 'story';
export interface StoreLike { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
const KEY = (p: OriginPlace): string => `fel.origin.${p}`;
export const ORIGIN_TTL_MS = 3 * 60 * 60 * 1000;
export const FROM_SANCTUARY = 'sanctuary';
const session = (): StoreLike | null => { try { return typeof window !== 'undefined' ? window.sessionStorage : null; } catch { return null; } };
const OK = /^[a-z0-9.]{1,40}$/;

/** The query the place's way out should read: its own when it names an origin, else the one it was opened with before you went on from it. */
export function withOrigin(place: OriginPlace, search: string, now: number, store: StoreLike | null = session()): string {
  try {
    const q = new URLSearchParams(search), from = q.get('from'), spot = q.get('spot');
    if (from === 'city' || from === 'venice') {
      store?.setItem(KEY(place), JSON.stringify({ from, spot: spot && OK.test(spot) ? spot : null, at: now }));
      return search;
    }
    if (from !== FROM_SANCTUARY && !(place === 'coast' && spot)) { store?.removeItem(KEY(place)); return search; }
    const m = JSON.parse(store?.getItem(KEY(place)) ?? 'null') as { from?: unknown; spot?: unknown; at?: unknown } | null;
    if (!m || (m.from !== 'city' && m.from !== 'venice') || typeof m.at !== 'number' || now < m.at || now - m.at > ORIGIN_TTL_MS) return search;
    return `?${new URLSearchParams({ from: m.from, ...(typeof m.spot === 'string' && OK.test(m.spot) ? { spot: m.spot } : {}) }).toString()}`;
  } catch { return search; }
}
