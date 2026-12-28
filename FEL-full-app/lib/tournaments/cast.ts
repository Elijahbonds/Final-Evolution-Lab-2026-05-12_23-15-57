/**
 * lib/tournaments/cast.ts — quality pass 21: THE ONE DOOR to Reputation (pass 14) and Tournament Hype (pass 15). The only file of
 * the pass that imports lib/reputation (named in lib/reputation/isolation.test.ts) or lib/hype. Read API only, plus the one
 * existing entry that counts a finished World Event.
 *
 *   soloVenue      a city rival's game, route, place and venue name (RIVAL_CAST and REP_PLACES: constants, no store read)
 *   eventToday     the big game being played at a place today, by its calendar id, or null. Null whenever hype is off.
 *   eventName      a calendar event's own name
 *   creditTitle    a tournament won: counted once at its venue through `recordWorldEvent` (the ledger's own caps apply; it
 *                  answers null with rep.reputation off). Called only behind tourney.reputation.
 *
 * Nothing here decides a stat, a score, a difficulty or a payout.
 */
import { REP_PLACES, RIVAL_CAST, recordWorldEvent, type DeviceOpts } from '@/lib/reputation';
import { HYPE_EVENTS, hypeAt } from '@/lib/hype';

export type RepDeviceOpts = DeviceOpts;

export interface SoloVenue {
  host: string;
  hostName: string;
  /** GameShell's mode id and the real route of the game. */
  mode: string;
  href: string;
  /** The place id and its name. */
  place: string;
  venue: string;
  /** The roster cast the mode draws its opponents from (a MODE_CAST key). */
  castMode: string;
}

/** Where a city rival plays, or null for an id that is not a city rival. */
export function soloVenue(host: string | null | undefined): SoloVenue | null {
  const r = host ? RIVAL_CAST.find((c) => c.id === host) : undefined;
  if (!r) return null;
  return { host: r.id, hostName: r.name, mode: r.mode, href: r.href, place: r.place, venue: REP_PLACES.find((p) => p.id === r.place)?.name ?? '', castMode: r.castMode };
}

/** The calendar event played at this place today (its id), or null. Null with hype off: the device store is not looked at. */
export function eventToday(place: string, o?: RepDeviceOpts): string | null {
  const r = hypeAt(place, o);
  return r && r.stage === 'today' ? r.id : null;
}
/** A calendar event's name and place, or null. Constants only. */
export function eventInfo(id: string | null | undefined): { name: string; place: string; href: string } | null {
  const e = id ? HYPE_EVENTS.find((x) => x.id === id) : undefined;
  return e ? { name: e.name, place: e.place, href: e.href } : null;
}

/** A tournament won at a place: counted once (by the tournament's id) through the existing World Event entry. Returns what the
 *  place gained, or null when nothing was counted (reputation off, an unknown place, already counted, the day's cap reached). */
export function creditTitle(place: string, tournamentId: string, o?: RepDeviceOpts): number | null {
  return recordWorldEvent(place, `tournament:${tournamentId}`, o);
}
