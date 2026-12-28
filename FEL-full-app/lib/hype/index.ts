/**
 * lib/hype — quality pass 15 (audit Phase 12, last third): Tournament Hype.
 *
 *   hype.ts      the calendar, the meter and its stages (pure)
 *   lines.ts     every word shown and every line a city person says about it
 *   switches.ts  rep.hype (0)
 *
 * THIS FILE IS THE DEVICE READ: it gathers the facts the model needs from lib/reputation's read API (the venue's step, the rivals
 * there) and hands back words and flags. Behind `rep.hype` AND `rep.reputation`: with either at 0 every getter answers "nothing"
 * WITHOUT looking at the device store. Nothing here writes anything, pays anything or is read by a stat, a score or a payout.
 */
import { RIVAL_CAST, currentRivals, placeReputationTier, type DeviceOpts } from '@/lib/reputation';
import { reputationOn } from '@/lib/reputation/switches';
import { HYPE_EVENTS, hypeBoard, type HypeFacts, type HypeRead } from './hype';
import { HYPE_COPY, STAGE_WORDS, cardLine, peopleLine, posterLine } from './lines';
import { hypeSwitchOn } from './switches';

export { HYPE_EVENTS, HYPE_STAGES, hypeFor, type HypeEventDef, type HypeFacts, type HypeRead, type HypeStage } from './hype';
export { HYPE_COPY, STAGE_WORDS } from './lines';

/** Hype is on: rep.hype and rep.reputation both. */
export const hypeOn = (): boolean => reputationOn() && hypeSwitchOn();

/** The ledger's day (days since 1970-01-01 UTC) on this device's clock, or the one handed in. */
export const hypeToday = (o?: DeviceOpts): number => Math.floor((o?.now ?? Date.now)() / 86_400_000);

/** What this device knows about one venue: its step and the rivals whose home it is. */
export function hypeFactsAt(place: string, o?: DeviceOpts): HypeFacts {
  const rivals = currentRivals(o).filter((r) => RIVAL_CAST.find((c) => c.id === r.id)?.place === place);
  return {
    placeTier: placeReputationTier(place, o),
    rivalWins: rivals.reduce((a, r) => a + r.wins, 0),
    rivalHeat: rivals.reduce((a, r) => Math.max(a, r.heat), 0),
  };
}

/** Every event on the calendar now, the liveliest first. Empty with hype off (the store is not looked at). */
export function hypeReads(o?: DeviceOpts): HypeRead[] {
  if (!hypeOn()) return [];
  return hypeBoard(hypeToday(o), (place) => hypeFactsAt(place, o));
}
/** The event at a venue (a reputation place id, which is also the city's door id), or null. */
export const hypeAt = (place: string | null | undefined, o?: DeviceOpts): HypeRead | null => (place ? hypeReads(o).find((r) => r.place === place) ?? null : null);

export interface HypeCardRow { id: string; stage: string; stageWords: string; line: string; href: string; play: string }
/** The reputation card's rows: every event with something to say, the liveliest first (at most two). */
export function hypeCardRows(o?: DeviceOpts): HypeCardRow[] {
  const rows: HypeCardRow[] = [];
  for (const r of hypeReads(o)) {
    const line = cardLine(r);
    if (line && rows.length < 2) rows.push({ id: r.id, stage: r.stage, stageWords: STAGE_WORDS[r.stage], line, href: r.href, play: HYPE_COPY.playThere(r.venue) });
  }
  return rows;
}

export interface HypeFlag { id: string; place: string; stage: string; poster: boolean; countdown: number | null; banner: boolean; line: string }
/** THE FLAGS THE CITY READS: per venue, whether a poster, a countdown sign and banners are up, and the poster's words. Only venues
 *  with something up are listed. */
export function hypeFlags(o?: DeviceOpts): HypeFlag[] {
  const out: HypeFlag[] = [];
  for (const r of hypeReads(o)) {
    const line = posterLine(r);
    if (line) out.push({ id: r.id, place: r.place, stage: r.stage, poster: r.poster, countdown: r.countdown, banner: r.banner, line });
  }
  return out;
}

/** What a person at a venue says about its big game now, or null (nothing coming up there, or hype off). `roll` is 0..1. */
export function hypePeopleLine(place: string | null | undefined, roll: number, o?: DeviceOpts): string | null {
  const r = hypeAt(place, o);
  return r ? peopleLine(r, roll) : null;
}

/** A run in this mode today is on the big stage: the venue's own game, played on the day of its event. False with hype off. */
export function bigStageToday(mode: string | null | undefined, o?: DeviceOpts): boolean {
  if (!mode || !hypeOn()) return false;
  const today = hypeToday(o);
  return HYPE_EVENTS.some((e) => (today - e.firstDay) % e.everyDays === 0 && RIVAL_CAST.some((c) => c.place === e.place && c.mode === mode));
}
