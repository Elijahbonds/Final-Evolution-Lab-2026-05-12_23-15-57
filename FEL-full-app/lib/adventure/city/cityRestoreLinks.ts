/**
 * LANTERNSIDE, PHASE 7 — drained → restored: the switches, the story table and "playing relights it" (lane/city-c7;
 * docs/WORLD-LOCATIONS-SPEC.md §2.6 "Restoring the city", §5.6 "Save state", §6 phase 7; owner card 2026-12-08 pick 3: "Drained
 * doors still open their game; playing a place's game relights it").
 *
 *   switches   `city.restore` (group "City · restore"): 1 = every story place has its two states — drained until the story (or your
 *              play) relights it, restored after — through env-restore's life level (lib/worldLife, `world.lifeOn`, never forked):
 *              with `world.lifeOn` 0 (shipped) the city is exactly today's whatever this says. `city.stormside`: Stormside's six
 *              story places (the First Court, the School Yard, the Corner Store, the Stoop, the Block Court, the Fence) as façades
 *              and door cards (cityStormside.ts); 0 = their dark arches.
 *   the table  every place of the city's districts whose card has a `story:` unlock (docs/world-locations.json; cityRestore.test
 *              holds the two in step) and the flags that relight it. Chapter 2 is NOT built: its beat flags (`ch02.bNN`) are the
 *              spec's PROPOSED names (CH02_BEAT_FLAGS), read and never written, so until the chapter's lane sets them Stormside
 *              restores by play only (§6 phase 7). A Chapter 2 beat place is also relit by `chapter.ch02.done` (a finished chapter
 *              has passed every beat).
 *   relit      "playing a place's game there relights it": the end screen of a game opened from a story place's door (the city's
 *              `?from=city&spot=<id>`, cityReturn.consumeCityReturnHref) marks the place relit; a place with no game (the Corner
 *              Store, the Fence) is relit by opening one of its pages from its door. The marks are the city's OWN save state, on
 *              this device only (localStorage `fel.city.relit`, beside the city's last position `fel.city.pos`), named as §5.6
 *              names them (`city.r.<placeId>`). Nothing is written to the Adventure save, no server is written, no table is added.
 *              `assumption:` §5.6 puts these flags in the Adventure save's `story.flags`, which the story's cloud save sends to the
 *              server; the brief says to stop before any server write, so they stay local (the owner's call to move them).
 *
 * LEAN ON PURPOSE (like cityLinks.ts and cityServiceLinks.ts): only the feel panel is imported, so the end screen (every game)
 * reads it without the city's or the story's code. Pure apart from the storage it is handed (every access in try/catch).
 */

import { feel } from '@/lib/feel-panel/feel';

/** city.restore: 1 = the story places' two states and "play relights a place" (needs world.lifeOn, or a preview); 0 = today.
 *  Ships 1 (measured 2026-12-16 inside the city row drained and restored, docs/FEEL-PANEL.md "city-c7"): with world.lifeOn 0
 *  (shipped) nothing is drawn differently; your play's relit marks are kept on this device for when the life switch is on. */
export const CITY_RESTORE = 1;
/** city.stormside: 1 = Stormside's six story places as façades and door cards (the Corner Store with its room); 0 = dark arches.
 *  Ships 0: measured inside the row, but it changes today's city with world.lifeOn 0, which the brief keeps as today (owner's call).
 *  lane/city-finish: ships 1, the owner's call on card c-storm (2026-12-17, "Stormside on"), re-measured on the phone row. */
export const CITY_STORMSIDE = 1;
export const cityRestoreOn = (): boolean => feel('city.restore', CITY_RESTORE) >= 0.5;
export const cityStormsideOn = (): boolean => feel('city.stormside', CITY_STORMSIDE) >= 0.5;

/** Chapter 1's end (exists: story/flags.ts chapterDoneFlag('ch01')), and Chapter 2's and 3's (proposed: the chapters are not built). */
export const CH01_DONE = 'chapter.ch01.done';
export const CH02_DONE = 'chapter.ch02.done';
export const CH03_DONE = 'chapter.ch03.done';
/**
 * Chapter 2's beat flags, PROPOSED (WORLD-LOCATIONS-SPEC §2.6: "`ch02.b04`, `ch02.b09`, `ch02.b10` (new)"; the beat numbers are
 * STORY-PROPOSALS §3.2's, the spec's assumption). Chapter 2 is not built, so nothing sets them: the city reads them and never writes
 * them, and invents no Chapter 2 content. Its lane sets them when the beats exist.
 */
export const CH02_BEAT_FLAGS = {
  /** beat 4: Chapter 2 begins at the First Court. */
  firstCourt: 'ch02.b04',
  /** beat 9: the wall beat (the School Yard) and the Corner Store open. */
  schoolYard: 'ch02.b09',
  /** beat 10: the Downpour fight at the Block Court. */
  blockCourt: 'ch02.b10',
} as const;

/** A story place: the flags that relight it (any one of them), and the chapter its card names ("Its lights come back with …"). */
export interface StoryPlace { flags: readonly string[]; chapter: number | null }
const sp = (chapter: number | null, ...flags: string[]): StoryPlace => ({ flags, chapter });

/** Every place of the city's districts with a `story:` unlock (docs/world-locations.json), and what relights it (§2.6's table). */
export const STORY_PLACES: Readonly<Record<string, StoryPlace>> = {
  // Stormside (Chapter 2, beat by beat; the chapter's end relights each too)
  'sts.firstcourt': sp(2, CH02_BEAT_FLAGS.firstCourt, CH02_DONE),
  'sts.schoolyard': sp(2, CH02_BEAT_FLAGS.schoolYard, CH02_DONE),
  'sts.cornerstore': sp(2, CH02_BEAT_FLAGS.schoolYard, CH02_DONE),
  'sts.blockcourt': sp(2, CH02_BEAT_FLAGS.blockCourt, CH02_DONE),
  'sts.stoop': sp(2, CH02_DONE),
  'sts.fence': sp(2, CH02_DONE),
  // Chapter 1 done: Cedar Steps, Groove Academy, The Cypher, Deep Crates, the Pitch-and-Putt
  'com.green': sp(1, CH01_DONE),
  'sr.studio': sp(1, CH01_DONE), 'sr.cypher': sp(1, CH01_DONE), 'sr.records': sp(1, CH01_DONE),
  'cs.dojo': sp(1, CH01_DONE), 'cs.ringhall': sp(1, CH01_DONE), 'cs.cage': sp(1, CH01_DONE), 'cs.yard': sp(1, CH01_DONE), 'cs.canopy': sp(1, CH01_DONE),
  // Chapter 2 done: The Read, The Scene Vault, the Night Rooftop, the Radio Tower and the Lantern Gym
  'sr.theatre': sp(2, CH02_DONE), 'sr.cinema': sp(2, CH02_DONE), 'sr.rooftop': sp(2, CH02_DONE), 'sr.radio': sp(2, CH02_DONE),
  'fh.lanterngym': sp(2, CH02_DONE),
  // Chapter 3 done: Floodlight Hill's big stages, Harborline, the Airfield, the Cable Car
  'fh.arena': sp(3, CH03_DONE), 'fh.stadium': sp(3, CH03_DONE), 'fh.ballpark': sp(3, CH03_DONE), 'fh.clay': sp(3, CH03_DONE),
  'fh.banners': sp(3, CH03_DONE), 'fh.jumbotron': sp(3, CH03_DONE),
  'hb.circuit': sp(3, CH03_DONE), 'hb.garage': sp(3, CH03_DONE), 'hb.freight': sp(3, CH03_DONE),
  'sf.airfield': sp(3, CH03_DONE), 'hp.lift': sp(3, CH03_DONE),
  // the end of Chapter 6: the Hangar (the spec's proposed flag, as the place list writes it)
  'sf.hangar': sp(6, 'ship'),
};
export const isStoryPlace = (id: string | null | undefined): boolean => !!id && Object.prototype.hasOwnProperty.call(STORY_PLACES, id);
/** "Its lights come back with Chapter N." (the drained line of C2's gym and C4a's arts), for a place by its id. */
export const relitChapterLine = (id: string): string | null => {
  const c = STORY_PLACES[id]?.chapter;
  return c ? `Its lights come back with Chapter ${c}. The door is open now.` : null;
};
/** The card's second line while drained, under `city.restore` (owner pick 3: your play relights it). */
export const PLAY_RELIGHTS_LINE = 'Play here and its lights come back.';

/** Stormside's six (phase 7), by id: the façades replace their dark arches; the return mark and the way back know them. */
export const STORMSIDE_IDS: readonly string[] = ['sts.firstcourt', 'sts.schoolyard', 'sts.cornerstore', 'sts.stoop', 'sts.blockcourt', 'sts.fence'];
/** The lowrise blocks Stormside's open-air places stand on (cityBlocks: cleared under `city.stormside`): the First Court's, the
 *  School Yard's and the Block Court's two (their lots become the courts; every other block of the district stays as it is). */
export const STORMSIDE_CLEARED: ReadonlySet<string> = new Set(['city.7.10.00', 'city.7.10.11', 'city.8.10.01', 'city.8.10.11']);

// ── relit by play: the city's own device save ─────────────────────────────────────────────────────────────────────────────

export interface StoreLike { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
export const CITY_RELIT_KEY = 'fel.city.relit';
/** §5.6's name for a place relit by play. */
export const relitFlag = (id: string): string => `city.r.${id}`;
const local = (): StoreLike | null => { try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; } };

/** The places relit by play on this device (their ids). Unknown or malformed entries are ignored. */
export function readRelit(store: StoreLike | null = local()): Set<string> {
  const out = new Set<string>();
  try {
    const raw = store?.getItem(CITY_RELIT_KEY);
    if (!raw) return out;
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
    for (const [k, v] of Object.entries(o)) {
      const id = k.startsWith('city.r.') ? k.slice(7) : '';
      if (isStoryPlace(id) && typeof v === 'number' && Number.isFinite(v)) out.add(id);
    }
  } catch { /* a convenience: an unreadable mark relights nothing */ }
  return out;
}

/** Mark a story place relit by play (a place that is not a story place, or `city.restore` off, writes nothing). True if written. */
export function markRelit(id: string, now: number, store: StoreLike | null = local(), on: boolean = cityRestoreOn()): boolean {
  if (!on || !isStoryPlace(id)) return false;
  try {
    const raw = store?.getItem(CITY_RELIT_KEY);
    let o: Record<string, number> = {};
    try { const p = raw ? JSON.parse(raw) : null; if (p && typeof p === 'object' && !Array.isArray(p)) o = p as Record<string, number>; } catch { o = {}; }
    const keep: Record<string, number> = {};
    for (const [k, v] of Object.entries(o)) if (isStoryPlace(k.slice(7)) && k.startsWith('city.r.') && typeof v === 'number') keep[k] = v;
    if (keep[relitFlag(id)]) return false;
    keep[relitFlag(id)] = now;
    store?.setItem(CITY_RELIT_KEY, JSON.stringify(keep));
    return true;
  } catch { return false; }
}

/** The end screen's hook: the city href a finished game goes back to (`/play/city?spot=<id>`) relights that place. */
export function relightFromCityHref(href: string | null, now: number, store: StoreLike | null = local(), on: boolean = cityRestoreOn()): boolean {
  if (!href) return false;
  try {
    const q = href.split('?')[1] ?? '';
    const spot = new URLSearchParams(q).get('spot');
    return spot ? markRelit(spot, now, store, on) : false;
  } catch { return false; }
}
