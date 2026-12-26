// PLAY LEADS WITH FOUR TILES THAT FOLLOW THE PLAYER (owner, 2026-12-26: "Let it follow the player").
// Under Play's one main button sit four tiles: the four places this player opened most recently. A new player sees the
// four defaults below.
//
// WHERE THE HISTORY LIVES: there was no record of "what did this player open last" anywhere in the app (no table, no
// field; the shared Profile object is not touched). So it is a small record in this browser's local storage
// (`fel:play:recent`): the addresses of the last places opened, newest first. It holds no score and no personal data, it
// stays on the device, and clearing the browser resets Play to the defaults. A second device starts from the defaults.

export const PLAY_RECENT_KEY = 'fel:play:recent';
export const PLAY_RECENT_MAX = 12;
export const PLAY_LEAD_COUNT = 4;

export interface LeadTile {
  /** the candidate's id (a mode key, or 'story' / 'city') */
  id: string;
  href: string;
  label: string;
  /** the small line under the name: the venue, in the app's existing words */
  line: string;
  /** the mode's own colour (lib/mode-menu.ts) */
  color: string;
}

/** assumption (owner said "follow the player"; the defaults were not named by the owner): a new player's four. */
export const PLAY_LEAD_DEFAULTS: readonly string[] = ['dunkContest', 'hoops1v1', 'story', 'city'];
/** If a default is switched off (the city chip's flag), the next of these takes its place. */
export const PLAY_LEAD_SPARES: readonly string[] = ['hoops3v3', 'threePoint', 'karateEndless', 'velocityKart'];

const clean = (href: string): string => href.split(/[?#]/)[0].replace(/\/+$/, '') || '/';

/** The newest-first list of addresses with `href` put at the front (no repeats, at most PLAY_RECENT_MAX). */
export function withPlay(recent: readonly string[], href: string): string[] {
  const h = clean(href);
  return [h, ...recent.filter((r) => r !== h)].slice(0, PLAY_RECENT_MAX);
}

/** Read the record. Anything unreadable is an empty history (a new player). */
export function parseRecent(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.startsWith('/')).slice(0, PLAY_RECENT_MAX) : [];
  } catch { return []; }
}

/**
 * The four tiles: the player's most recent places first (only places that are candidates today), then the defaults, then
 * the spares, never the same place twice, always exactly PLAY_LEAD_COUNT while there are enough candidates.
 */
export function leadTiles(recent: readonly string[], candidates: readonly LeadTile[]): LeadTile[] {
  const byHref = new Map(candidates.map((c) => [clean(c.href), c]));
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const out: LeadTile[] = [];
  const add = (c: LeadTile | undefined) => { if (c && !out.includes(c) && out.length < PLAY_LEAD_COUNT) out.push(c); };
  for (const r of recent) add(byHref.get(clean(r)));
  for (const id of PLAY_LEAD_DEFAULTS) add(byId.get(id));
  for (const id of PLAY_LEAD_SPARES) add(byId.get(id));
  for (const c of candidates) add(c);
  return out;
}

/** Is this address one a tile could show? (What the recorder keeps.) */
export function isLeadPlace(path: string, candidates: readonly Pick<LeadTile, 'href'>[]): boolean {
  const p = clean(path);
  return candidates.some((c) => clean(c.href) === p);
}

export function readRecent(): string[] {
  if (typeof window === 'undefined') return [];
  try { return parseRecent(window.localStorage.getItem(PLAY_RECENT_KEY)); } catch { return []; }
}

export function recordPlay(href: string): void {
  if (typeof window === 'undefined') return;
  try { window.localStorage.setItem(PLAY_RECENT_KEY, JSON.stringify(withPlay(readRecent(), href))); } catch { /* storage off: Play stays on the defaults */ }
}
