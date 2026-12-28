/**
 * lib/reputation/ledger.ts — quality pass 14: THE REPUTATION LEDGER. Pure and deterministic: a state, an event and a day in, a
 * state out. No clock, no storage, no switch, no import but the place list.
 *
 * WHAT IT IS (docs/DESIGN-REPUTATION-RIVALRIES-HYPE-EVENTS.md §1). A meter from 0 to 100 PER PLACE, and a city-wide read that is
 * the average of your best three places. The player sees five named steps, never the number.
 *
 * WHAT IT NEVER DOES. It never goes down because you lost, quit or played badly: every event adds 0 or more. The only way down is
 * time away, slowly, and never below the floor of the step you last fully earned. It never changes a stat, a score, a rating, a
 * difficulty or a payout: this file imports none of those and nothing here returns anything they read (isolation.test.ts).
 *
 * WHY IT CANNOT BE FARMED.
 *   1. an event with an id counts once (the run's server session id is remembered);
 *   2. the same source at the same place on the same day is worth less each time (REP_REPEAT_FALLOFF), and each source has a
 *      daily cap per place (REP_SOURCE_DAY_CAP);
 *   3. a place takes at most REP_PLACE_DAY_CAP a day, and the whole city at most REP_CITY_DAY_CAP a day, so spreading a grind
 *      over every place hits the same wall;
 *   4. the caller only reports runs the server accepted (lib/reputation/feed.ts), so an idle run is never an event.
 *
 * THE DAY is a whole number: days since 1970-01-01 UTC (`dayOf`). Every number below is an `assumption:` for the owner.
 */
import { REP_PLACE_IDS } from './places';

/** The top of a place's meter. */
export const REP_MAX = 100;

export interface RepTier { id: string; name: string; from: number }
/** The five steps and where each starts. assumption: the names are the design doc's drafts; the thresholds are a first guess. */
export const REP_TIERS: readonly RepTier[] = [
  { id: 'new', name: 'New here', from: 0 },
  { id: 'seen', name: 'Seen around', from: 12 },
  { id: 'regular', name: 'Regular', from: 30 },
  { id: 'known', name: 'Known', from: 55 },
  { id: 'legend', name: 'Local legend', from: 80 },
];

export type RepSource = 'game' | 'win' | 'quality' | 'fairPlay' | 'rematch' | 'training' | 'errand' | 'worldEvent' | 'streak';
export const REP_SOURCES: readonly RepSource[] = ['game', 'win', 'quality', 'fairPlay', 'rematch', 'training', 'errand', 'worldEvent', 'streak'];

/** What one event of each source is worth before the rules below. `quality` is this times the run's quality (0..1). */
export const REP_POINTS: Readonly<Record<RepSource, number>> = {
  game: 2,          // finished a game the server accepted
  win: 1,           // won it
  quality: 2,       // played it well (times the Performance Grade as 0..1)
  fairPlay: 1,      // good sport: finished a game you were losing
  rematch: 1,       // good sport: gave a rival a rematch
  training: 2,      // finished a training session
  errand: 1,        // ran an errand in the city
  worldEvent: 6,    // helped at a World Event (pass 15 reports these; the most, as the design says)
  streak: 3,        // showed up REP_STREAK_DAYS days in a row
};
/** The most one source can add at one place in one day. */
export const REP_SOURCE_DAY_CAP: Readonly<Record<RepSource, number>> = {
  game: 5, win: 2, quality: 3, fairPlay: 2, rematch: 2, training: 3, errand: 2, worldEvent: 12, streak: 3,
};
/** Each repeat of a source at a place on the same day is worth this much of the one before. */
export const REP_REPEAT_FALLOFF = 0.5;
/** The first event of the day at a place counts this many times over (one bonus a day per place). */
export const REP_FIRST_TODAY_MULT = 2;
/** The most a place can gain in one day, and the most the whole city can. */
export const REP_PLACE_DAY_CAP = 14;
export const REP_CITY_DAY_CAP = 24;
/** Time away: after this many days with no visit a place drifts down this much a day, to its floor. */
export const REP_DRIFT_AFTER_DAYS = 7;
export const REP_DRIFT_PER_DAY = 1;
/** Showing up: days in a row (anywhere in the city) that add the `streak` source once each. */
export const REP_STREAK_DAYS: readonly number[] = [3, 7, 14, 30];
/** The city-wide read is the average of this many best places. */
export const REP_CITY_BEST_PLACES = 3;
/** How many event ids are remembered. */
export const REP_SEEN_MAX = 80;
/** The longest event id that is remembered (a longer one cannot be told apart later, so its event does not count). */
export const REP_ID_MAX = 96;

export const MS_PER_DAY = 86_400_000;
/** The UTC day as a whole number. */
export const dayOf = (ms: number): number => Math.floor((Number.isFinite(ms) ? ms : 0) / MS_PER_DAY);

const r1 = (v: number): number => Math.round(v * 10) / 10;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export interface RepPlaceState {
  /** 0..REP_MAX. */
  pts: number;
  /** The highest step ever reached here (an index into REP_TIERS). */
  peak: number;
  /** The last day an event counted here, and the day the drift was last worked out to. */
  last: number;
  settled: number;
  /** Today's tally (reset when `day` is not today): events and points per source, and the day's total. */
  day: number;
  n: Partial<Record<RepSource, number>>;
  got: Partial<Record<RepSource, number>>;
  total: number;
}
export interface RepState {
  places: Record<string, RepPlaceState>;
  /** The whole city's tally for `cityDay`. */
  cityDay: number;
  cityTotal: number;
  /** Days in a row with an event anywhere: the last such day, the run, and the highest REP_STREAK_DAYS step already counted. */
  streak: { last: number; run: number; paid: number };
  /** Event ids already counted (newest last). */
  seen: string[];
}

export const emptyRepState = (): RepState => ({ places: {}, cityDay: 0, cityTotal: 0, streak: { last: 0, run: 0, paid: 0 }, seen: [] });

/** The step a number of points is on (an index into REP_TIERS). */
export function tierIndex(pts: number): number {
  let t = 0;
  for (let i = 0; i < REP_TIERS.length; i++) if (pts >= REP_TIERS[i].from) t = i;
  return t;
}
/** Time away never takes a place below this: the start of the step under the highest one it reached ("a Regular stays at least
 *  Seen around"). */
export const floorFor = (peak: number): number => REP_TIERS[clamp(Math.floor(peak) - 1, 0, REP_TIERS.length - 1)].from;

/** A place with time away worked out to `today`. Pure; a second call on the same day changes nothing. */
function settlePlace(p: RepPlaceState, today: number): RepPlaceState {
  const from = Math.max(p.last + REP_DRIFT_AFTER_DAYS, p.settled);
  const days = today - from;
  if (days <= 0) return p;
  const floor = floorFor(p.peak);
  const pts = Math.min(p.pts, Math.max(floor, r1(p.pts - days * REP_DRIFT_PER_DAY)));
  return { ...p, pts, settled: today };
}

/** The state with every place's time away worked out to `today`. Returns the same object when nothing moved. */
export function settle(state: RepState, today: number): RepState {
  let changed = false;
  const places: Record<string, RepPlaceState> = {};
  for (const [id, p] of Object.entries(state.places)) {
    const next = settlePlace(p, today);
    if (next !== p) changed = true;
    places[id] = next;
  }
  return changed ? { ...state, places } : state;
}

export type RepEventKind = 'game' | 'training' | 'errand' | 'worldEvent';
export interface RepEvent {
  kind: RepEventKind;
  /** A REP_PLACES id. An unknown place counts nothing. */
  place: string;
  /** What makes this event one event (a run's server session id). With an id, the same event never counts twice. */
  id?: string | null;
  /** game: the player won. A loss still counts as a game played. */
  won?: boolean;
  /** game: how well it was played, 0..1 (the Performance Grade). Left out = no quality part. */
  quality?: number | null;
  /** game: it was a rematch with a rival. */
  rematch?: boolean;
}
export interface RepGain {
  state: RepState;
  /** What the event added (0 or more: never less). */
  gained: number;
  parts: Partial<Record<RepSource, number>>;
  /** The place's step before and after. */
  tierBefore: number;
  tierAfter: number;
  counted: boolean;
}

/** The sources one event carries, and each one's worth before the day's rules. */
function sourcesOf(e: RepEvent): Array<[RepSource, number]> {
  if (e.kind === 'training') return [['training', REP_POINTS.training]];
  if (e.kind === 'errand') return [['errand', REP_POINTS.errand]];
  if (e.kind === 'worldEvent') return [['worldEvent', REP_POINTS.worldEvent]];
  const out: Array<[RepSource, number]> = [['game', REP_POINTS.game]];
  if (e.won) out.push(['win', REP_POINTS.win]); else out.push(['fairPlay', REP_POINTS.fairPlay]);
  const q = typeof e.quality === 'number' && Number.isFinite(e.quality) ? clamp(e.quality, 0, 1) : 0;
  if (q > 0) out.push(['quality', REP_POINTS.quality * q]);
  if (e.rematch) out.push(['rematch', REP_POINTS.rematch]);
  return out;
}

/** Count one event on `today`. Pure. An event that cannot count (unknown place, an id already seen, an id too long to remember)
 *  returns the settled state and 0. */
export function applyEvent(state: RepState, e: RepEvent, today: number): RepGain {
  const base = settle(state, today);
  const nothing = (s: RepState): RepGain => {
    const t = tierIndex(s.places[e.place]?.pts ?? 0);
    return { state: s, gained: 0, parts: {}, tierBefore: t, tierAfter: t, counted: false };
  };
  if (!REP_PLACE_IDS.includes(e.place)) return nothing(base);
  const id = typeof e.id === 'string' && e.id.length > 0 ? e.id : null;
  if (id && (id.length > REP_ID_MAX || base.seen.includes(id))) return nothing(base);

  const was = base.places[e.place] ?? { pts: 0, peak: 0, last: today, settled: today, day: today, n: {}, got: {}, total: 0 };
  const fresh = was.day !== today;
  const p: RepPlaceState = fresh ? { ...was, day: today, n: {}, got: {}, total: 0 } : { ...was, n: { ...was.n }, got: { ...was.got } };
  // the first event of the day at this place: the "showing up" bonus
  const first = REP_SOURCES.every((s) => !(p.n[s] ?? 0));
  const cityTotal = base.cityDay === today ? base.cityTotal : 0;

  // days in a row, city-wide: only the first event of a new day moves it
  let streak = base.streak;
  const sources = sourcesOf(e);
  if (streak.last !== today) {
    const run = streak.last === today - 1 ? streak.run + 1 : 1;
    const paid = run === 1 ? 0 : streak.paid;
    streak = { last: today, run, paid };
    if (REP_STREAK_DAYS.includes(run) && run > paid) { sources.push(['streak', REP_POINTS.streak]); streak = { ...streak, paid: run }; }
  }

  const tierBefore = tierIndex(p.pts);
  const parts: Partial<Record<RepSource, number>> = {};
  let gained = 0;
  let placeRoom = Math.max(0, REP_PLACE_DAY_CAP - p.total);
  let cityRoom = Math.max(0, REP_CITY_DAY_CAP - cityTotal);
  let meterRoom = Math.max(0, REP_MAX - p.pts);
  for (const [src, worth] of sources) {
    const n = p.n[src] ?? 0;
    const raw = worth * REP_REPEAT_FALLOFF ** n * (first ? REP_FIRST_TODAY_MULT : 1);
    const sourceRoom = Math.max(0, REP_SOURCE_DAY_CAP[src] - (p.got[src] ?? 0));
    const add = r1(Math.max(0, Math.min(raw, sourceRoom, placeRoom, cityRoom, meterRoom)));
    p.n[src] = n + 1;
    if (add <= 0) continue;
    p.got[src] = r1((p.got[src] ?? 0) + add);
    parts[src] = add;
    gained = r1(gained + add); placeRoom = r1(placeRoom - add); cityRoom = r1(cityRoom - add); meterRoom = r1(meterRoom - add);
  }
  p.pts = r1(clamp(p.pts + gained, 0, REP_MAX));
  p.total = r1(p.total + gained);
  p.last = today; p.settled = today;
  const tierAfter = tierIndex(p.pts);
  p.peak = Math.max(p.peak, tierAfter);
  const seen = id ? [...base.seen, id].slice(-REP_SEEN_MAX) : base.seen;
  return {
    state: { places: { ...base.places, [e.place]: p }, cityDay: today, cityTotal: r1(cityTotal + gained), streak, seen },
    gained, parts, tierBefore, tierAfter, counted: true,
  };
}

/** A place's points as of `today` (time away worked out). 0 for a place never visited. */
export function placePoints(state: RepState, place: string, today: number): number {
  const p = state.places[place];
  return p ? settlePlace(p, today).pts : 0;
}
/** The city-wide read: the average of the best REP_CITY_BEST_PLACES places (a place never visited is 0). */
export function cityPoints(state: RepState, today: number): number {
  const best = Object.keys(state.places).map((id) => placePoints(state, id, today)).sort((a, b) => b - a).slice(0, REP_CITY_BEST_PLACES);
  return r1(best.reduce((a, b) => a + b, 0) / REP_CITY_BEST_PLACES);
}
export const placeTier = (state: RepState, place: string, today: number): number => tierIndex(placePoints(state, place, today));
export const cityTier = (state: RepState, today: number): number => tierIndex(cityPoints(state, today));
/** True when a place has been drifting (time away past the grace days): its people say they missed you, never anything cold. */
export function placeAway(state: RepState, place: string, today: number): boolean {
  const p = state.places[place];
  return !!p && today - p.last > REP_DRIFT_AFTER_DAYS;
}

export type RepProgress = 'top' | 'start' | 'half' | 'close';
/** How far along the way to the next step, as one of three words-sized stages (the number is never shown). */
export function progressToNext(pts: number): { tier: number; next: number | null; stage: RepProgress } {
  const tier = tierIndex(pts);
  if (tier >= REP_TIERS.length - 1) return { tier, next: null, stage: 'top' };
  const from = REP_TIERS[tier].from, to = REP_TIERS[tier + 1].from;
  const f = (pts - from) / (to - from);
  return { tier, next: tier + 1, stage: f < 1 / 3 ? 'start' : f < 2 / 3 ? 'half' : 'close' };
}
