/**
 * lib/hype/hype.ts — quality pass 15 (audit Phase 12, last third): TOURNAMENT HYPE, the model. Pure and deterministic: a calendar,
 * a day and a few facts in, a meter and a stage out. No clock, no storage, no switch, no import from outside this folder.
 *
 * WHAT IT IS (docs/DESIGN-REPUTATION-RIVALRIES-HYPE-EVENTS.md §3). A meter from 0 to 100 per big game on the city's calendar. It
 * measures how much the city is looking forward to that game: it starts low when the poster goes up, climbs by itself as the day
 * gets closer (the last three days fastest), and climbs more with what you have done at the venue: how well the place knows you,
 * the games you have taken off a rival there, and how hot that rivalry is.
 *
 * WHAT IT NEVER DOES. It pays nothing and changes no stat, score, rating or difficulty: what comes out is a stage in plain words
 * and three flags (poster, countdown, banner). There is no entry fee, no prize, nothing staked. It never falls for resting: with
 * the same facts, a later day in the lead-up is never lower than an earlier one, and losing takes nothing away. After the day it
 * settles over a few days and a thank-you banner stays up for a week.
 *
 * assumption: THE CALENDAR. There is no tournament mode and no way to enter one yet, so the calendar is fixed data (a cup at the
 * Commons Courts, a showcase at Blossom Park Court, an open at the Ring Hall, an opener at Floodlight Stadium), the same for every
 * player, and everyone counts as entered. The "big game" is the venue's own game played on the day.
 * assumption: every number below. None has been seen or played.
 */

export interface HypeEventDef {
  id: string;
  /** The full name ("The Commons Cup") and a short form for a line a person says ("the cup"). */
  name: string;
  short: string;
  /** The venue: a reputation place id (the city's own place id) and its name. */
  place: string;
  venue: string;
  /** The real route of the venue's game. */
  href: string;
  /** One day it falls on (days since 1970-01-01 UTC, the reputation ledger's day) and how often it comes round (days). */
  firstDay: number;
  everyDays: number;
}

/** The calendar. Day 2 (1970-01-03) was a Saturday: every one of these falls on a Saturday. */
export const HYPE_EVENTS: readonly HypeEventDef[] = [
  { id: 'commons-cup', name: 'The Commons Cup', short: 'the cup', place: 'com.courts', venue: 'The Commons Courts', href: '/play/threevthree', firstDay: 2, everyDays: 14 },
  { id: 'blossom-showcase', name: 'The Blossom Showcase', short: 'the showcase', place: 'com.blossom', venue: 'Blossom Park Court', href: '/play/dunkduel', firstDay: 9, everyDays: 21 },
  { id: 'ringhall-open', name: 'The Ring Hall Open', short: 'the open', place: 'cs.ringhall', venue: 'The Ring Hall', href: '/play/karate-vs', firstDay: 16, everyDays: 28 },
  { id: 'floodlight-opener', name: 'The Floodlight Opener', short: 'the opener', place: 'fh.stadium', venue: 'Floodlight Stadium', href: '/play/soccer', firstDay: 23, everyDays: 28 },
];
export const hypeEventById = (id: string | null | undefined): HypeEventDef | undefined => (id ? HYPE_EVENTS.find((e) => e.id === id) : undefined);

/** The meter runs 0..HYPE_MAX. */
export const HYPE_MAX = 100;
/** The poster goes up this many days before (the lead-up), and the last HYPE_FINAL_DAYS climb fastest. */
export const HYPE_LEAD_DAYS = 10;
export const HYPE_FINAL_DAYS = 3;
/** After the day: it settles over this many days, and the thank-you banner stays this long. */
export const HYPE_SETTLE_DAYS = 3;
export const HYPE_BANNER_DAYS = 7;
/** What time alone gives: when the poster goes up, at the start of the last three days, and on the day. */
export const HYPE_TIME_START = 5;
export const HYPE_TIME_FINAL = 30;
export const HYPE_TIME_DAY = 60;
/** What you add: a point value per reputation step at the venue (0..4), per game taken off a rival there (counted up to
 *  HYPE_WINS_MAX), per step of that rival's heat (0..5), and a bonus once the rivalry is hot (heat HYPE_HOT_HEAT or more). */
export const HYPE_PER_TIER = 3;
export const HYPE_PER_WIN = 2;
export const HYPE_WINS_MAX = 6;
export const HYPE_PER_HEAT = 2;
export const HYPE_HOT_HEAT = 3;
export const HYPE_HOT_BONUS = 6;
/** The meter at which the city is "building" and "high" whatever the day. */
export const HYPE_BUILDING_AT = 25;
export const HYPE_HIGH_AT = 55;

/** The stages, quietest first. */
export const HYPE_STAGES = ['quiet', 'posted', 'building', 'high', 'today', 'after'] as const;
export type HypeStage = (typeof HYPE_STAGES)[number];

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const whole = (v: unknown, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? clamp(Math.floor(v), lo, hi) : lo);
const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** The next day this event falls on, today included. */
export function nextDay(def: HypeEventDef, today: number): number {
  const t = whole(today, 0, 10_000_000), every = Math.max(1, Math.floor(def.everyDays));
  return t + mod(def.firstDay - t, every);
}
/** The last day it fell on before today (may be before 1970 for a first week: a number, never used as a date). */
export const lastDay = (def: HypeEventDef, today: number): number => nextDay(def, today) - Math.max(1, Math.floor(def.everyDays));

/** What you bring to one event: all read-only facts, each clamped here whatever is handed in. */
export interface HypeFacts {
  /** The reputation step at the venue, 0..4. */
  placeTier: number;
  /** Games you have taken off a city rival at the venue (head to head). A loss is never counted against you. */
  rivalWins: number;
  /** The hottest rivalry at the venue, 0..5. */
  rivalHeat: number;
}
export const NO_FACTS: HypeFacts = { placeTier: 0, rivalWins: 0, rivalHeat: 0 };

/** What time alone gives with `daysUntil` days to go (0 = the day; past the lead-up: 0). Never lower on a later day. */
export function timePart(daysUntil: number): number {
  const d = whole(daysUntil, 0, 10_000_000);
  if (d > HYPE_LEAD_DAYS) return 0;
  if (d <= HYPE_FINAL_DAYS) return HYPE_TIME_FINAL + ((HYPE_FINAL_DAYS - d) / HYPE_FINAL_DAYS) * (HYPE_TIME_DAY - HYPE_TIME_FINAL);
  return HYPE_TIME_START + ((HYPE_LEAD_DAYS - d) / (HYPE_LEAD_DAYS - HYPE_FINAL_DAYS)) * (HYPE_TIME_FINAL - HYPE_TIME_START);
}
/** What you add (0..40). More of anything is never less. */
export function factsPart(f: HypeFacts): number {
  const heat = whole(f.rivalHeat, 0, 5);
  return whole(f.placeTier, 0, 4) * HYPE_PER_TIER + whole(f.rivalWins, 0, HYPE_WINS_MAX) * HYPE_PER_WIN + heat * HYPE_PER_HEAT + (heat >= HYPE_HOT_HEAT ? HYPE_HOT_BONUS : 0);
}

export interface HypeRead {
  id: string;
  name: string;
  short: string;
  place: string;
  venue: string;
  href: string;
  /** 0..100, whole. For ordering and the tests: the surfaces show the stage's words, not this. */
  hype: number;
  stage: HypeStage;
  /** Whole days to go (0 on the day), or null once it is over. */
  daysUntil: number | null;
  /** Whole days since it was played (stage 'after'), else null. */
  daysSince: number | null;
  /** What the city can show at the venue: a poster with the date, a sign counting the days, banners. */
  poster: boolean;
  countdown: number | null;
  banner: boolean;
}

/** One event as of `today`. Pure: the same day and facts give the same read. */
export function hypeFor(def: HypeEventDef, today: number, facts: HypeFacts = NO_FACTS): HypeRead {
  const next = nextDay(def, today), until = next - whole(today, 0, 10_000_000), since = whole(today, 0, 10_000_000) - lastDay(def, today);
  const base = { id: def.id, name: def.name, short: def.short, place: def.place, venue: def.venue, href: def.href };
  const add = factsPart(facts);
  // just played: it settles first, even when the next one's poster would already be up
  if (since <= HYPE_SETTLE_DAYS || (until > HYPE_LEAD_DAYS && since <= HYPE_BANNER_DAYS)) {
    const left = Math.max(0, 1 - since / HYPE_SETTLE_DAYS);
    return { ...base, hype: Math.round(clamp((HYPE_TIME_DAY + add) * left, 0, HYPE_MAX)), stage: 'after', daysUntil: null, daysSince: since, poster: false, countdown: null, banner: true };
  }
  if (until > HYPE_LEAD_DAYS) return { ...base, hype: 0, stage: 'quiet', daysUntil: until, daysSince: null, poster: false, countdown: null, banner: false };
  const hype = Math.round(clamp(timePart(until) + add, 0, HYPE_MAX));
  const stage: HypeStage = until === 0 ? 'today' : until <= HYPE_FINAL_DAYS || hype >= HYPE_HIGH_AT ? 'high' : hype >= HYPE_BUILDING_AT ? 'building' : 'posted';
  return { ...base, hype, stage, daysUntil: until, daysSince: null, poster: true, countdown: stage === 'posted' ? null : until, banner: stage === 'high' || stage === 'today' };
}

const STAGE_RANK: Readonly<Record<HypeStage, number>> = { quiet: 0, after: 1, posted: 2, building: 3, high: 4, today: 5 };
/** Every event on the calendar as of `today`, the liveliest first (the stage, then the meter, then the id). */
export function hypeBoard(today: number, factsAt: (place: string) => HypeFacts = () => NO_FACTS): HypeRead[] {
  return HYPE_EVENTS
    .map((def) => hypeFor(def, today, factsAt(def.place)))
    .sort((a, b) => STAGE_RANK[b.stage] - STAGE_RANK[a.stage] || b.hype - a.hype || (a.id < b.id ? -1 : 1));
}
