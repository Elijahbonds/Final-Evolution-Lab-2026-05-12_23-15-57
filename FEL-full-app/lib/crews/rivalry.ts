/**
 * lib/crews/rivalry.ts — quality pass 20: THE CREW RIVALRY SEAM, and the one file under lib/crews that reads lib/reputation
 * (named, with its reason, in lib/reputation/isolation.test.ts).
 *
 * It reads the reputation READ API only (lib/reputation/index.ts): the place steps and the live city rivals of THE PLAYER ON
 * THIS DEVICE. What it hands back is steps, names and links: no points, no stat, no score, and nothing that decides one may
 * read it. A crew rival is a city rival (a roster character with a home place), never a real player and never another crew:
 * crew against crew needs every member's standing on a server (docs/DESIGN-CREWS-SOCIAL.md §5 and §6).
 *
 * With crew.card at 0 nothing here calls reputation at all. Reputation's own switches still decide what it answers: with
 * rep.reputation at 0 the read is "not counted", with rep.rivalries at 0 there are no rivals.
 */
import { REP_PLACES, REP_TIERS, RIVAL_CAST, reputationSnapshot, type DeviceOpts } from '@/lib/reputation';
import { NO_REP, type CrewPlace, type CrewRepRead } from './model';
import { crewCardOn, crewRivalryOn } from './switches';

/** The city's places, as data for the model (static: no store is read). */
export const crewPlaces = (): readonly CrewPlace[] => REP_PLACES.map((p) => ({ id: p.id, name: p.name, district: p.district }));

const RIVAL_HOMES: Readonly<Record<string, string>> = Object.freeze(Object.fromEntries(RIVAL_CAST.map((r) => [r.id, r.place])));

/** What this device knows, for the crew card. The empty read with crew.card off (reputation is not asked). */
export function crewRepRead(o?: DeviceOpts): CrewRepRead {
  if (!crewCardOn()) return NO_REP;
  const snap = reputationSnapshot(o);
  if (!snap.on) return NO_REP;
  const rivals = crewRivalryOn()
    ? snap.view.rivals.map((r) => ({ id: r.id, name: r.name, venue: r.venue, href: r.href, heat: r.heat, heatName: r.heatName }))
    : [];
  return { on: true, placeTiers: snap.placeTiers, tierNames: REP_TIERS.map((t) => t.name), rivals, rivalHomes: RIVAL_HOMES };
}

export type { DeviceOpts as CrewRepOpts };
