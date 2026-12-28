// lib/group-sessions/rotation.ts — GROUP-SESSIONS (2026-12-26): who is at which station, every step of the circuit.
//
// The rule is the gym's: the group is spread over the stations, and on every move the whole group goes one station
// along. So each athlete has a SLOT (a number, theirs for the whole session), and on step s of a block with N stations
// they are at station (slot + s) mod N. Slots are handed out 0, 1, 2, … in the order people arrive, so the same seats
// work for a block of any size: the session's two blocks need not have the same number of stations.
//
// What that gives, and lib/group-sessions/rotation.test.ts holds for every group of 3 to 8 over 2 to 8 stations:
//   · everyone who is there from the start visits every station exactly once a round;
//   · any N steps in a row are N different stations, so a late joiner still sees each station once per N steps they are
//     there for, in the same order as the people beside them;
//   · the group is spread as evenly as it can be: station head-counts differ by at most one while people only join;
//   · NOBODY IS EVER MOVED. A late joiner takes the next slot; someone who drops keeps their seat, and comes back to
//     the station the rotation has reached for it. A dropout can leave a station one short until they are back.
//
// Pure: every function returns a new roster.
import { MAX_ATHLETES } from './template';

export interface Seat {
  athleteId: string;
  slot: number;
  /** The rotation step (numbered through the session) they first came in on. */
  joinedVisit: number;
  here: boolean;
  /** Steps they were there for at least part of (sorted). */
  seen: number[];
}

export interface Roster { seats: Seat[] }

export const emptyRoster = (): Roster => ({ seats: [] });

export const seatOf = (r: Roster, athleteId: string): Seat | null => r.seats.find((s) => s.athleteId === athleteId) ?? null;
export const present = (r: Roster): Seat[] => r.seats.filter((s) => s.here);

export type JoinResult = { ok: true; roster: Roster; seat: Seat; rejoined: boolean } | { ok: false; reason: 'full' };

const mark = (seen: readonly number[], visit: number): number[] => (seen.includes(visit) ? [...seen] : [...seen, visit].sort((a, b) => a - b));
const freeSlot = (r: Roster): number => { for (let s = 0; ; s++) if (!r.seats.some((x) => x.slot === s)) return s; };

/** Someone comes in on `visit`. A returning athlete gets their own seat back; a new one takes the next slot. */
export function join(r: Roster, athleteId: string, visit: number): JoinResult {
  return joinAt(r, athleteId, visit, -1);
}

/** The same, asking for a slot they already had (a coach's page that came back asks each phone for its slot). A slot
 *  that is taken or cannot be falls back to the next free one. */
export function joinAt(r: Roster, athleteId: string, visit: number, slot: number): JoinResult {
  const old = seatOf(r, athleteId);
  if (old) {
    const seat: Seat = { ...old, here: true, seen: mark(old.seen, visit) };
    return { ok: true, roster: { seats: r.seats.map((s) => (s === old ? seat : s)) }, seat, rejoined: true };
  }
  if (r.seats.length >= MAX_ATHLETES) return { ok: false, reason: 'full' };
  const ok = Number.isInteger(slot) && slot >= 0 && slot < MAX_ATHLETES && !r.seats.some((s) => s.slot === slot);
  const seat: Seat = { athleteId, slot: ok ? slot : freeSlot(r), joinedVisit: visit, here: true, seen: [visit] };
  return { ok: true, roster: { seats: [...r.seats, seat] }, seat, rejoined: false };
}

/** Someone drops. Their seat stays theirs. */
export function leave(r: Roster, athleteId: string): Roster {
  return { seats: r.seats.map((s) => (s.athleteId === athleteId ? { ...s, here: false } : s)) };
}

/** A new rotation step has begun: everyone who is here was there for it. */
export function markVisit(r: Roster, visit: number): Roster {
  return { seats: r.seats.map((s) => (s.here && !s.seen.includes(visit) ? { ...s, seen: mark(s.seen, visit) } : s)) };
}

/** The station (0 to stations − 1) a slot is at on a step of a block with that many stations. */
export const stationFor = (slot: number, step: number, stations: number): number => (((slot + step) % stations) + stations) % stations;

/** The station an athlete is at on a step, or null for someone with no seat. */
export function stationOf(r: Roster, athleteId: string, step: number, stations: number): number | null {
  const s = seatOf(r, athleteId);
  return s ? stationFor(s.slot, step, stations) : null;
}

/** Head-count at each station on a step (people who are here). */
export function occupancy(r: Roster, step: number, stations: number): number[] {
  const c = new Array<number>(stations).fill(0);
  for (const s of r.seats) if (s.here) c[stationFor(s.slot, step, stations)]++;
  return c;
}

/** Who is at the same station on a step (people who are here), the athlete included. */
export function stationMates(r: Roster, athleteId: string, step: number, stations: number): string[] {
  const at = stationOf(r, athleteId, step, stations);
  if (at === null) return [];
  return r.seats.filter((s) => s.here && stationFor(s.slot, step, stations) === at).map((s) => s.athleteId);
}
