/**
 * lib/reputation/rivals.ts — quality pass 14: RIVALRIES. Pure and deterministic: a state, a game and a day in, a state out. No
 * clock, no storage, no switch.
 *
 * WHAT IT IS (docs/DESIGN-REPUTATION-RIVALRIES-HYPE-EVENTS.md §2). A small cast of CITY rivals, each tied to a place and a mode.
 * One becomes YOUR rival there after you have met a few times. A rivalry has a head-to-head record, the last result, a streak and
 * a HEAT from 0 to 5 that rises with close games and cools with time. At most three are live at once. A cooled or settled rivalry
 * is kept, not deleted.
 *
 * THE CAST is the game's own named opponents: the forge rival bodies (lib/babylon/core/athleteRoster.ts ATHLETE_ROSTER), each
 * picked from the cast its mode already draws from (MODE_CAST; rivals.test.ts holds that). No new character, no new model. A rival
 * is never another real player.
 *
 * WHAT IT NEVER DOES. It never changes a score, a rating, a difficulty or a payout. `eased` (the rival won five in a row and
 * eases off) is a flag for a later pass to read; nothing reads it for tuning today.
 *
 * WHY HEAT CANNOT BE FARMED. One day can add at most HEAT_DAY_CAP, whatever is played; a blowout adds the least; and five wins in
 * a row SETTLE the rivalry down to heat 1 instead of feeding it.
 *
 * THE DAY is the ledger's (days since 1970-01-01 UTC). Every number below is an `assumption:` for the owner.
 */
import { placeById } from './places';

export interface RivalDef {
  /** The roster key of the rival's body (ATHLETE_ROSTER). */
  id: string;
  name: string;
  /** The GameShell mode the rivalry is played in, and the roster cast (MODE_CAST key) the body comes from. */
  mode: string;
  castMode: string;
  /** The rival's home (a REP_PLACES id) and the real route of the mode. */
  place: string;
  href: string;
  /** How they play, in a few plain words. */
  style: string;
}

/** assumption: who the rivals are and where. The names are the roster's own keys, capitalised. */
export const RIVAL_CAST: readonly RivalDef[] = [
  { id: 'ace', name: 'Ace', mode: 'hoops1v1', castMode: 'onevone', place: 'com.courts', href: '/play/onevone', style: 'Quick first step, loves the pull-up.' },
  { id: 'mako', name: 'Mako', mode: 'hoops3v3', castMode: 'threevthree', place: 'com.courts', href: '/play/threevthree', style: 'Big body, always finds the open teammate.' },
  { id: 'lux', name: 'Lux', mode: 'dunkduel', castMode: 'dunkduel', place: 'com.blossom', href: '/play/dunkduel', style: 'High flyer with a new dunk every week.' },
  { id: 'quill', name: 'Quill', mode: 'threePoint', castMode: 'threepoint', place: 'com.blossom', href: '/play/threepoint', style: 'Calm shooter, never rushes a rack.' },
  { id: 'grit', name: 'Grit', mode: 'karateVersus', castMode: 'karate_vs', place: 'cs.ringhall', href: '/play/karate-vs', style: 'Patient, waits for the counter.' },
  { id: 'nyx', name: 'Nyx', mode: 'mixedcombat', castMode: 'mixedcombat', place: 'cs.ringhall', href: '/play/mixedcombat', style: 'Light on the feet, hard to pin down.' },
  { id: 'halo', name: 'Halo', mode: 'tennis', castMode: 'tennis', place: 'fh.clay', href: '/play/tennis', style: 'Long rallies and a sharp cross-court shot.' },
  { id: 'dash', name: 'Dash', mode: 'soccer', castMode: 'soccer', place: 'fh.stadium', href: '/play/soccer', style: 'Fast off the line, reads the keeper well.' },
];
export const RIVAL_IDS: readonly string[] = RIVAL_CAST.map((r) => r.id);
export const rivalById = (id: string | null | undefined): RivalDef | undefined => (id ? RIVAL_CAST.find((r) => r.id === id) : undefined);
export const rivalForMode = (mode: string | null | undefined): RivalDef | undefined => (mode ? RIVAL_CAST.find((r) => r.mode === mode) : undefined);
/** The name of the rival's home venue. */
export const venueOf = (r: RivalDef): string => placeById(r.place)?.name ?? '';

/** Heat runs 0..HEAT_MAX. */
export const HEAT_MAX = 5;
/** At most this many rivalries are live at once. */
export const RIVAL_LIVE_MAX = 3;
/** Games in a rival's mode before they become your rival. */
export const RIVAL_MEETS_TO_START = 3;
/** What a game adds to heat, by how close it was. */
export const HEAT_CLOSE = 1;
export const HEAT_CLEAR = 0.5;
export const HEAT_WIDE = 0.2;
/** A rematch within this many days adds this much more. */
export const REMATCH_DAYS = 3;
export const HEAT_REMATCH = 0.5;
/** Trading wins (each has beaten the other, and this game went the other way from the last) adds this much more. */
export const HEAT_TRADE = 0.5;
/** Meeting on a big stage (a tournament round: pass 15 reports these) adds a full step. */
export const HEAT_BIG_STAGE = 1;
/** The most heat one day can add. */
export const HEAT_DAY_CAP = 2;
/** Cooling: not faced for this many days, then one step every HEAT_COOL_EVERY_DAYS. */
export const HEAT_COOL_AFTER_DAYS = 14;
export const HEAT_COOL_EVERY_DAYS = 7;
/** A run of this many, either way, settles the rivalry (the player's run) or eases the rival off (the rival's run). */
export const ONE_SIDED_RUN = 5;
/** The heat a settled rivalry drops to. */
export const SETTLED_HEAT = 1;
/** A game is CLOSE when the gap is at most the larger of these (points, and a share of the higher score); WIDE (a blowout) from
 *  this share of the higher score up. */
export const CLOSE_MARGIN_POINTS = 2;
export const CLOSE_MARGIN_SHARE = 0.12;
export const WIDE_MARGIN_SHARE = 0.4;

export type Margin = 'close' | 'clear' | 'wide';
export type LastResult = 'won' | 'lost';

export interface RivalRecord {
  /** Head-to-head from the player's side, and games met in all. */
  wins: number;
  losses: number;
  met: number;
  /** 0..HEAT_MAX (kept to one decimal; the player sees the whole step). */
  heat: number;
  /** The run: +n = the player has won n in a row, -n = the rival has. */
  streak: number;
  /** The last game: its day, who won, how close. */
  lastDay: number;
  lastResult: LastResult | null;
  lastMargin: Margin | null;
  /** One of the at most RIVAL_LIVE_MAX rivalries in play. A rivalry that is not live is kept as it is. */
  live: boolean;
  /** Heat added on `day` (the daily cap), and cooling steps already taken since `lastDay`. */
  day: number;
  dayHeat: number;
  cooled: number;
  /** The player won ONE_SIDED_RUN in a row: the rivalry settled (it can heat up again once the rival wins one). */
  settled: boolean;
  /** The rival won ONE_SIDED_RUN in a row and is easing off. A flag only: nothing tunes a game from it today. */
  eased: boolean;
}
export interface RivalState { rivals: Record<string, RivalRecord> }
export const emptyRivalState = (): RivalState => ({ rivals: {} });
const emptyRecord = (today: number): RivalRecord => ({
  wins: 0, losses: 0, met: 0, heat: 0, streak: 0, lastDay: today, lastResult: null, lastMargin: null, live: false, day: today, dayHeat: 0, cooled: 0,
  settled: false, eased: false,
});

const r1 = (v: number): number => Math.round(v * 10) / 10;
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** How close a game was. With no opponent score to read it is `clear` (the middle). */
export function marginOf(score: number, opponentScore: number | null | undefined): Margin {
  if (typeof opponentScore !== 'number' || !Number.isFinite(opponentScore) || !Number.isFinite(score)) return 'clear';
  const gap = Math.abs(score - opponentScore);
  const top = Math.max(Math.abs(score), Math.abs(opponentScore), 1);
  if (gap <= Math.max(CLOSE_MARGIN_POINTS, top * CLOSE_MARGIN_SHARE)) return 'close';
  return gap >= top * WIDE_MARGIN_SHARE ? 'wide' : 'clear';
}

/** One rivalry with its cooling worked out to `today`. A second call on the same day changes nothing. */
function coolRecord(r: RivalRecord, today: number): RivalRecord {
  const quiet = today - r.lastDay;
  if (quiet < HEAT_COOL_AFTER_DAYS) return r;
  const steps = Math.floor((quiet - HEAT_COOL_AFTER_DAYS) / HEAT_COOL_EVERY_DAYS) + 1;
  const take = steps - r.cooled;
  if (take <= 0) return r;
  return { ...r, heat: r1(Math.max(0, r.heat - take)), cooled: steps };
}
/** Every rivalry cooled to `today`. Returns the same object when nothing moved. */
export function coolRivals(state: RivalState, today: number): RivalState {
  let changed = false;
  const rivals: Record<string, RivalRecord> = {};
  for (const [id, r] of Object.entries(state.rivals)) {
    const next = coolRecord(r, today);
    if (next !== r) changed = true;
    rivals[id] = next;
  }
  return changed ? { rivals } : state;
}

export interface RivalGame {
  rivalId: string;
  won: boolean;
  score: number;
  opponentScore?: number | null;
  /** A big stage (a tournament round). */
  stage?: boolean;
}
export interface RivalMeeting {
  state: RivalState;
  counted: boolean;
  /** It was a rematch within REMATCH_DAYS (the reputation ledger counts that as good sport). */
  rematch: boolean;
  margin: Margin;
  /** Heat before and after, as whole steps. */
  heatBefore: number;
  heatAfter: number;
  /** This game settled the rivalry / made the rival ease off / made them your rival. */
  justSettled: boolean;
  justEased: boolean;
  justLive: boolean;
}

/** The whole step a heat reads as. */
export const heatLevel = (heat: number): number => Math.min(HEAT_MAX, Math.max(0, Math.floor(num(heat))));

/** Count one game against a rival on `today`. Pure. An unknown rival counts nothing. */
export function meetRival(state: RivalState, g: RivalGame, today: number): RivalMeeting {
  const base = coolRivals(state, today);
  const margin = marginOf(g.score, g.opponentScore);
  if (!RIVAL_IDS.includes(g.rivalId)) return { state: base, counted: false, rematch: false, margin, heatBefore: 0, heatAfter: 0, justSettled: false, justEased: false, justLive: false };
  const was = base.rivals[g.rivalId] ?? emptyRecord(today);
  const r: RivalRecord = { ...was };
  const heatBefore = heatLevel(r.heat);
  const rematch = was.met > 0 && today - was.lastDay <= REMATCH_DAYS;
  r.met += 1;
  if (g.won) r.wins += 1; else r.losses += 1;
  r.streak = g.won ? (r.streak > 0 ? r.streak + 1 : 1) : (r.streak < 0 ? r.streak - 1 : -1);
  const result: LastResult = g.won ? 'won' : 'lost';

  // a settled rivalry wakes up again once the rival wins one; an eased rival stops easing once the player wins one
  if (!g.won) r.settled = false;
  if (g.won) r.eased = false;

  // heat only moves once they are your rival (met enough times)
  if (r.met >= RIVAL_MEETS_TO_START && !r.settled) {
    let rise = margin === 'close' ? HEAT_CLOSE : margin === 'wide' ? HEAT_WIDE : HEAT_CLEAR;
    if (rematch) rise += HEAT_REMATCH;
    if (r.wins > 0 && r.losses > 0 && was.lastResult !== null && was.lastResult !== result) rise += HEAT_TRADE;
    if (g.stage) rise += HEAT_BIG_STAGE;
    const dayHeat = r.day === today ? r.dayHeat : 0;
    const add = r1(Math.max(0, Math.min(rise, HEAT_DAY_CAP - dayHeat, HEAT_MAX - r.heat)));
    r.heat = r1(r.heat + add);
    r.day = today; r.dayHeat = r1(dayHeat + add);
  }

  // one-sided runs: the player's settles it with respect; the rival's makes them ease off, never rub it in
  let justSettled = false, justEased = false;
  if (r.streak >= ONE_SIDED_RUN && !r.settled) { r.settled = true; r.heat = Math.min(r.heat, SETTLED_HEAT); r.live = false; justSettled = true; }
  if (r.streak <= -ONE_SIDED_RUN && !r.eased) { r.eased = true; justEased = true; }

  r.lastDay = today; r.lastResult = result; r.lastMargin = margin; r.cooled = 0;

  const rivals: Record<string, RivalRecord> = { ...base.rivals, [g.rivalId]: r };
  // step up: met enough, not settled. If that makes too many, the coolest other one steps back (kept, not deleted).
  let justLive = false;
  if (!r.live && !r.settled && r.met >= RIVAL_MEETS_TO_START) {
    r.live = true; justLive = true;
    const live = Object.entries(rivals).filter(([id, x]) => x.live && id !== g.rivalId);
    if (live.length >= RIVAL_LIVE_MAX) {
      const [outId, out] = live.sort(([aId, a], [bId, b]) => a.heat - b.heat || a.lastDay - b.lastDay || (aId < bId ? -1 : 1))[0];
      rivals[outId] = { ...out, live: false };
    }
  }
  return { state: { rivals }, counted: true, rematch, margin, heatBefore, heatAfter: heatLevel(r.heat), justSettled, justEased, justLive };
}

/** The live rivalries as of `today`, hottest first (then the most recent, then by id). */
export function liveRivals(state: RivalState, today: number): Array<{ def: RivalDef; record: RivalRecord }> {
  const cooled = coolRivals(state, today);
  return RIVAL_CAST
    .map((def) => ({ def, record: cooled.rivals[def.id] }))
    .filter((x): x is { def: RivalDef; record: RivalRecord } => !!x.record && x.record.live)
    .sort((a, b) => b.record.heat - a.record.heat || b.record.lastDay - a.record.lastDay || (a.def.id < b.def.id ? -1 : 1));
}

export interface RematchProposal { rivalId: string; name: string; venue: string; href: string; heat: number }
/** The rematches on offer as of `today`: every live rival proposes the next game at their home venue, hottest first. */
export function rematchProposals(state: RivalState, today: number): RematchProposal[] {
  return liveRivals(state, today).map(({ def, record }) => ({ rivalId: def.id, name: def.name, venue: venueOf(def), href: def.href, heat: heatLevel(record.heat) }));
}
