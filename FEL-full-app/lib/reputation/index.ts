/**
 * lib/reputation — quality pass 14 (audit Phase 12): Reputation and Rivalries, the clean stand-in for wanted levels. The city
 * notices you because you play well, show up and help; never through trouble.
 *
 *   ledger.ts    the per-place meter, its five steps, the daily caps and the gentle drift (pure)
 *   rivals.ts    the city rivals: head-to-head, streak, heat, the rematch offer (pure)
 *   lines.ts     every word shown and every line a rival says
 *   places.ts    the places and each mode's home place
 *   store.ts     this device's copy (localStorage, one versioned key)
 *   feed.ts      the calls that count a run, an errand, a World Event
 *   view.ts      what the card reads
 *   switches.ts  rep.reputation, rep.rivalries, rep.card (all 0)
 *
 * THIS FILE IS THE READ API for other systems (the city's people, pass 13; Tournament Hype and World Events, pass 15). Every
 * getter answers "nothing yet" with the switch at 0, WITHOUT looking at the store. What they return is a step and words: nothing
 * here is a stat, a score, a difficulty or a payout, and nothing that decides one may read it (isolation.test.ts).
 */
import { REP_TIERS, placeTier as ledgerPlaceTier } from './ledger';
import { REP_PLACES } from './places';
import { readSaved } from './store';
import { reputationOn, rivalriesOn } from './switches';
import { storeOf, subscribeReputation, todayOf, type DeviceOpts } from './feed';
import { reputationView, type ReputationView, type RivalView } from './view';

export { subscribeReputation, recordRun, recordCityErrand, recordWorldEvent, type DeviceOpts, type RunReport, type RunOutcome } from './feed';
export { REP_TIERS } from './ledger';
export { REP_PLACES, type RepPlace } from './places';
export { RIVAL_CAST, type RivalDef } from './rivals';
export type { ReputationView, RivalView, PlaceView } from './view';

export interface ReputationSnapshot {
  /** rep.reputation is on. With it off everything below is the empty read. */
  on: boolean;
  view: ReputationView;
  /** The step (0..4) of every place that knows you, by place id. */
  placeTiers: Readonly<Record<string, number>>;
}
const EMPTY_VIEW: ReputationView = { tier: 0, tierName: REP_TIERS[0].name, words: '', places: [], rivals: [] };
const OFF: ReputationSnapshot = { on: false, view: EMPTY_VIEW, placeTiers: {} };

let cache: { day: number; snap: ReputationSnapshot } | null = null;
subscribeReputation(() => { cache = null; });

function build(o?: DeviceOpts): ReputationSnapshot {
  const today = todayOf(o);
  const saved = readSaved(storeOf(o));
  const placeTiers: Record<string, number> = {};
  for (const id of Object.keys(saved.rep.places)) placeTiers[id] = ledgerPlaceTier(saved.rep, id, today);
  return { on: true, view: reputationView(saved.rep, saved.rivals, today, rivalriesOn()), placeTiers };
}

/** Everything in one read. The same object comes back until something changes or the day turns (safe for useSyncExternalStore).
 *  With `o` (tests, the rig) nothing is cached. */
export function reputationSnapshot(o?: DeviceOpts): ReputationSnapshot {
  if (!reputationOn()) return OFF;
  if (o) return build(o);
  const day = todayOf();
  if (!cache || cache.day !== day) cache = { day, snap: build() };
  return cache.snap;
}

/** The city-wide step: 0 New here, 1 Seen around, 2 Regular, 3 Known, 4 Local legend. 0 with the switch off. */
export const reputationTier = (o?: DeviceOpts): number => reputationSnapshot(o).view.tier;
/** Its name. */
export const reputationTierName = (o?: DeviceOpts): string => reputationSnapshot(o).view.tierName;
/** One place's step (a REP_PLACES id). 0 for a place that does not know you yet. */
export const placeReputationTier = (placeId: string, o?: DeviceOpts): number => reputationSnapshot(o).placeTiers[placeId] ?? 0;
/** A district's step: the best of its places. */
export function districtReputationTier(district: string, o?: DeviceOpts): number {
  const tiers = reputationSnapshot(o).placeTiers;
  return REP_PLACES.filter((p) => p.district === district).reduce((best, p) => Math.max(best, tiers[p.id] ?? 0), 0);
}
/** The live rivals, hottest first (empty with rep.rivalries off). */
export const currentRivals = (o?: DeviceOpts): RivalView[] => reputationSnapshot(o).view.rivals;
/** One rival's heat, 0..5 (0 when they are not your rival). */
export const rivalHeat = (rivalId: string, o?: DeviceOpts): number => currentRivals(o).find((r) => r.id === rivalId)?.heat ?? 0;
