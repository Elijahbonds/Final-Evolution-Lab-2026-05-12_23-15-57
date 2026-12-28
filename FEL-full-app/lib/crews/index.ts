/**
 * lib/crews — quality pass 20 (audit Phase 14, "Crews and the social layer"): a crew is a squad or a team seen as a crew.
 *
 *   model.ts     the pure crew model: the closed colour and emblem lists, the home place, the standing, the card
 *   lines.ts     every word the card shows
 *   prefs.ts     this device's crew looks (localStorage, one versioned key)
 *   rivalry.ts   the seam to lib/reputation's read API (place steps, city rivals)
 *   switches.ts  crew.card, crew.identity, crew.rivalry (all 0)
 *
 * THIS FILE builds the card for a group on this device. With crew.card at 0 it answers null BEFORE any store is looked at.
 * Nothing under lib/crews or components/crews talks to a server, and nothing here is a way to reach another person
 * (docs/DESIGN-CREWS-SOCIAL.md; lib/crews/crews.test.ts scans the source).
 */
import { crewCard, type CrewCardModel, type CrewPrefs, type CrewSource } from './model';
import { browserCrewStore, isCrewId, readCrewPrefs, writeCrewPrefs, type CrewStorage } from './prefs';
import { crewPlaces, crewRepRead, type CrewRepOpts } from './rivalry';
import { crewCardOn, crewIdentityOn, crewRivalryOn } from './switches';

/** Tests and the rig: the crew look store, and reputation's own store and clock. Default: this browser. */
export interface CrewDeviceOpts { prefs?: CrewStorage | null; rep?: CrewRepOpts }

const prefsStore = (o?: CrewDeviceOpts): CrewStorage | null => (o?.prefs === undefined ? browserCrewStore() : o.prefs);

/** The crew card of one group, as this device knows it. null with crew.card off (no store read). */
export function buildCrewCard(src: CrewSource, o?: CrewDeviceOpts): CrewCardModel | null {
  if (!crewCardOn()) return null;
  const identityOn = crewIdentityOn();
  const prefs: CrewPrefs = identityOn && isCrewId(src.id) ? readCrewPrefs(prefsStore(o))[src.id] ?? {} : {};
  return crewCard(src, prefs, crewPlaces(), crewRepRead(o?.rep), { identityOn, rivalryOn: crewRivalryOn() });
}

/** Keep one pick for a crew on this device (a colour, an emblem or a home place; null clears that pick). false = not kept. */
export function pickCrewLook(crewId: string, pick: { [K in keyof CrewPrefs]?: CrewPrefs[K] | null }, o?: CrewDeviceOpts): boolean {
  if (!crewIdentityOn() || !isCrewId(crewId)) return false;
  const st = prefsStore(o);
  const next: CrewPrefs = { ...(readCrewPrefs(st)[crewId] ?? {}) };
  for (const k of ['colour', 'emblem', 'homePlace'] as const) {
    if (!(k in pick)) continue;
    const v = pick[k];
    if (v === null || v === undefined) delete next[k];
    else if (k === 'homePlace') { if (crewPlaces().some((p) => p.id === v)) next.homePlace = v as string; }
    else (next as Record<string, unknown>)[k] = v;
  }
  return writeCrewPrefs(crewId, next, st);
}

/** Forget a crew's look on this device (the group's own colour comes back). */
export const resetCrewLook = (crewId: string, o?: CrewDeviceOpts): boolean => (crewIdentityOn() && isCrewId(crewId) ? writeCrewPrefs(crewId, {}, prefsStore(o)) : false);

export { crewPlaces } from './rivalry';
export { subscribeCrewPrefs } from './prefs';
export { CREW_COLOURS, CREW_EMBLEMS, type CrewCardModel, type CrewSource, type CrewEmblemId } from './model';
