/**
 * lib/reputation/view.ts — quality pass 14: what the card and other systems READ, built from the saved state. Pure.
 *
 * The raw number never leaves here: a place is a step name and a few words about the way to the next one (the design doc: "never
 * the raw number", and never something another player can compare).
 */
import { REP_TIERS, cityPoints, placeAway, placePoints, progressToNext, tierIndex, type RepState } from './ledger';
import { HEAT_NAMES, REP_COPY, rematchLine, specialLine } from './lines';
import { REP_PLACES } from './places';
import { heatLevel, liveRivals, venueOf, type RivalState } from './rivals';

/** How many places the card lists. */
export const VIEW_PLACES_MAX = 5;

export interface PlaceView { id: string; name: string; district: string; tier: number; tierName: string; words: string; away: boolean }
export interface RivalView {
  id: string; name: string; style: string;
  /** The rival's home and the real route of the game. */
  venue: string; href: string;
  /** 0..5 and its name. */
  heat: number; heatName: string;
  wins: number; losses: number;
  /** "You 3, Ace 2", and who won the last one. */
  record: string; last: string;
  /** What the rival says now (the rematch offer, a tip when they are easing off, a welcome back after a long gap). */
  line: string;
  /** The rival won five in a row and is easing off (a flag for a later pass; nothing tunes a game from it). */
  eased: boolean;
}
export interface ReputationView {
  /** The city-wide step (0..4), its name and the way to the next one in words. */
  tier: number; tierName: string; words: string;
  /** The places that know you, best first. */
  places: PlaceView[];
  /** Your live rivals, hottest first (empty with rivalries off). */
  rivals: RivalView[];
}

/** The words for the way to the next step. */
export function wordsFor(pts: number): string {
  const p = progressToNext(pts);
  if (p.next === null || p.stage === 'top') return REP_COPY.toNext.top;
  return REP_COPY.toNext[p.stage](REP_TIERS[p.next].name);
}

export function rivalViews(rivals: RivalState, today: number): RivalView[] {
  return liveRivals(rivals, today).map(({ def, record }) => {
    const heat = heatLevel(record.heat);
    const venue = venueOf(def);
    const seed = `${def.id}:${record.lastDay}:${record.met}`;
    const line = record.eased ? specialLine('eased', seed) : record.cooled > 0 ? specialLine('welcomeBack', seed) : rematchLine(heat, venue, seed);
    return {
      id: def.id, name: def.name, style: def.style, venue, href: def.href, heat, heatName: HEAT_NAMES[heat], wins: record.wins, losses: record.losses,
      record: REP_COPY.record(record.wins, def.name, record.losses),
      last: record.lastResult === 'won' ? REP_COPY.lastWon : record.lastResult === 'lost' ? REP_COPY.lastLost(def.name) : '',
      line, eased: record.eased,
    };
  });
}

export function reputationView(rep: RepState, rivals: RivalState, today: number, rivalsOn: boolean): ReputationView {
  const city = cityPoints(rep, today);
  const tier = tierIndex(city);
  const places = REP_PLACES
    .filter((p) => !!rep.places[p.id])
    .map((p) => ({ p, pts: placePoints(rep, p.id, today) }))
    .sort((a, b) => b.pts - a.pts || (a.p.id < b.p.id ? -1 : 1))
    .slice(0, VIEW_PLACES_MAX)
    .map(({ p, pts }): PlaceView => {
      const t = tierIndex(pts);
      return { id: p.id, name: p.name, district: p.district, tier: t, tierName: REP_TIERS[t].name, words: wordsFor(pts), away: placeAway(rep, p.id, today) };
    });
  return { tier, tierName: REP_TIERS[tier].name, words: wordsFor(city), places, rivals: rivalsOn ? rivalViews(rivals, today) : [] };
}
