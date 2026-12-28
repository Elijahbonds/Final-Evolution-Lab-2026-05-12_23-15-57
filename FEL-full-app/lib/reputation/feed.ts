/**
 * lib/reputation/feed.ts — quality pass 14: THE FEEDS. The few places that already know something happened call one function
 * here, and it is counted on this device. Each is behind `rep.reputation` (and rivals behind `rep.rivalries`): with the switch at
 * 0 a call returns null BEFORE the store is looked at, so nothing is read, written or changed.
 *
 *   recordRun         a finished run, from the end card (components/reputation/run-feed.tsx, mounted by GameShell). Counted only
 *                     when the SERVER ACCEPTED the run (answered ok, paid it, not a NO PLAY, with a session id): the server
 *                     already refuses idle runs. One run counts once (its session id is remembered).
 *   recordCityErrand  an errand place's page opened from the city (app/play/city/lifeTwo.tsx). Once per errand per day.
 *   recordWorldEvent  a finished World Event. NOBODY CALLS THIS YET: it is the seam for pass 15 (Tournament Hype and World Events).
 *
 * NOTHING HERE PAYS, and nothing here is sent anywhere. What comes back is words for the end card.
 */
import { REP_TIERS, applyEvent, dayOf, type RepEvent, type RepGain } from './ledger';
import { REP_COPY, afterGameLine, specialLine } from './lines';
import { TRAINING_MODES, placeById, placeForDistrict, placeForMode, type RepPlace } from './places';
import { meetRival, rivalForMode, venueOf } from './rivals';
import { browserStore, readSaved, writeSaved, type RepSaved, type RepStorage } from './store';
import { reputationOn, rivalriesOn } from './switches';

/** Tests and the rig: the device store (default: this browser's localStorage) and the clock. */
export interface DeviceOpts { store?: RepStorage | null; now?: () => number }
export const storeOf = (o?: DeviceOpts): RepStorage | null => (o?.store === undefined ? browserStore() : o.store);
export const todayOf = (o?: DeviceOpts): number => dayOf((o?.now ?? Date.now)());

const listeners = new Set<() => void>();
/** Hear about every change counted on this device. Returns the way to stop. */
export function subscribeReputation(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
function changed(): void { for (const fn of Array.from(listeners)) { try { fn(); } catch { /* a listener's own trouble */ } } }

export interface RunReport {
  /** GameShell's mode id. */
  mode: string;
  /** The server accepted and paid the run (not a NO PLAY, not refused). */
  accepted: boolean;
  sessionId: string | null | undefined;
  won: boolean;
  score: number;
  opponentScore?: number | null;
  /** 0..1: how well it was played (the Performance Grade), when the mode has one. */
  quality?: number | null;
  /** The opponent was a real player (an Arena duel): a city rival is never another real player, so no rivalry moves. */
  versusPlayer?: boolean;
  /** A tournament round (pass 15 sets this). */
  stage?: boolean;
}
export interface RunOutcome {
  place: RepPlace;
  /** What the place gained (0 or more). */
  gained: number;
  /** The place's step after the run, and the line when it moved up one. */
  tier: number;
  stepUp: string | null;
  /** The rival's part, once they are your rival. */
  rival: { id: string; name: string; line: string; heat: number; rematch: { label: string; href: string } | null } | null;
}

function keep(saved: RepSaved, o?: DeviceOpts): void { writeSaved(saved, storeOf(o)); changed(); }
const stepUpLine = (place: RepPlace, g: RepGain): string | null => (g.tierAfter > g.tierBefore ? REP_COPY.stepUp(place.name, REP_TIERS[g.tierAfter].name) : null);

/** Count a finished run. Null when nothing was counted (switch off, not accepted, no home place, already counted). */
export function recordRun(run: RunReport, o?: DeviceOpts): RunOutcome | null {
  if (!reputationOn()) return null;
  const place = placeForMode(run.mode);
  const id = typeof run.sessionId === 'string' && run.sessionId.length > 0 ? `run:${run.sessionId}` : null;
  if (!place || !run.accepted || !id) return null;
  const saved = readSaved(storeOf(o));
  if (saved.rep.seen.includes(id)) return null;
  const today = todayOf(o);
  const training = TRAINING_MODES.includes(run.mode);

  let rivals = saved.rivals;
  let rival: RunOutcome['rival'] = null;
  let rematch = false;
  const def = !training && !run.versusPlayer && rivalriesOn() ? rivalForMode(run.mode) : undefined;
  if (def) {
    const m = meetRival(rivals, { rivalId: def.id, won: run.won, score: run.score, opponentScore: run.opponentScore, stage: run.stage }, today);
    rivals = m.state;
    const rec = rivals.rivals[def.id];
    const seed = `${def.id}:${today}:${rec?.met ?? 0}`;
    rematch = m.rematch && !!rec && (rec.live || m.justSettled);
    if (m.justSettled) rival = { id: def.id, name: def.name, line: specialLine('settled', seed), heat: m.heatAfter, rematch: null };
    else if (rec?.live) {
      rival = {
        id: def.id, name: def.name, heat: m.heatAfter,
        line: m.justEased ? specialLine('eased', seed) : afterGameLine(run.won, m.heatAfter, seed),
        rematch: { label: REP_COPY.rematch(venueOf(def)), href: def.href },
      };
    }
  }

  const event: RepEvent = training
    ? { kind: 'training', place: place.id, id }
    : { kind: 'game', place: place.id, id, won: run.won, quality: run.quality, rematch };
  const g = applyEvent(saved.rep, event, today);
  if (!g.counted) return null;
  keep({ rep: g.state, rivals }, o);
  return { place, gained: g.gained, tier: g.tierAfter, stepUp: stepUpLine(place, g), rival };
}

/** Count an errand run in the city (an errand place's page opened). Once per errand per day; its district's place gains. */
export function recordCityErrand(errandId: string, district: string, o?: DeviceOpts): number | null {
  if (!reputationOn()) return null;
  const place = placeForDistrict(district);
  if (!place || !errandId) return null;
  const today = todayOf(o);
  const saved = readSaved(storeOf(o));
  const g = applyEvent(saved.rep, { kind: 'errand', place: place.id, id: `errand:${errandId}:${today}` }, today);
  if (!g.counted) return null;
  keep({ rep: g.state, rivals: saved.rivals }, o);
  return g.gained;
}

/** THE SEAM FOR PASS 15: a finished World Event at a place (the most a place can gain from one thing). `eventId` makes it count
 *  once. Nobody calls this yet. */
export function recordWorldEvent(placeId: string, eventId: string, o?: DeviceOpts): number | null {
  if (!reputationOn()) return null;
  const place = placeById(placeId);
  if (!place || !eventId) return null;
  const today = todayOf(o);
  const saved = readSaved(storeOf(o));
  const g = applyEvent(saved.rep, { kind: 'worldEvent', place: place.id, id: `event:${eventId}` }, today);
  if (!g.counted) return null;
  keep({ rep: g.state, rivals: saved.rivals }, o);
  return g.gained;
}
