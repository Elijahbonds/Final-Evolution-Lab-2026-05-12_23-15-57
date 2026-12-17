/**
 * LANTERNSIDE, PHASE 8 "LIFE I: PEOPLE" — who is where, and when (lane/city-c8; docs/WORLD-LOCATIONS-SPEC.md §4b items 1, 2 and 6:
 * pickup games at the courts and benches, NPCs with schedules, watching others play).
 *
 *   day parts   morning (5–11), midday (11–16), evening (16–21), night (21–5), on the player's own clock; `?daypart=` previews one.
 *   schedules   a small table per NPC (§4b item 2): where each is in each part. The named ones are the voice cast's ORIGINAL
 *               characters (lib/babylon/audio/mic/cast.ts: nobody is a real person unless their card is signed, SPEC-THE-MIC), plus
 *               the court regulars. "Away" means somewhere the city does not draw people yet (the card says where).
 *   spots       where people stand or sit in the city: the Commons Courts (the bleacher, the waiting line at court A's end, a
 *               shootaround on court A), Blossom Park's bench and sideline, and round the square's fountain. Each is a stand of the
 *               shipped crowd (visual/crowd: baked bodies, thin instances), laid seat by seat here.
 *   no new art  every body is the shipped crowd's or the shipped NPC hooper's (the Venice court life's shooter and rebounder);
 *               nothing is modelled, textured or recorded for the city.
 *
 * PHONES. People are the expensive part: a phone draws at most PHONE_PER_STAND people per stand, all one crowd body (one block a
 * stand), at most PHONE_MAX_PEOPLE in all, only within PHONE_NEAR_M, and never the shootaround (Venice's court life measured one NPC shooter over the phone row).
 * `city.lifePhonePeople` 0 takes them off a phone altogether.
 *
 * Pure: no Babylon. Every number is a first-cut layout size or count ([TUNE]), not a tuned feel number.
 */

import type { Seat } from '@/lib/babylon/visual/crowd/crowdLayout';
import { BLOSSOM_COURT, COMMONS_COURTS, COURT_HALF_L, COURT_HALF_W } from './cityDoors';
import { FOUNTAIN } from './cityLayout';

export type DayPart = 'morning' | 'midday' | 'evening' | 'night';
export const DAY_PARTS: readonly DayPart[] = ['morning', 'midday', 'evening', 'night'];

/** The day part of an hour (0–23, the player's own clock). */
export function dayPartAt(hour: number): DayPart {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  return h >= 5 && h < 11 ? 'morning' : h >= 11 && h < 16 ? 'midday' : h >= 16 && h < 21 ? 'evening' : 'night';
}
/** The day part now, or the one `?daypart=` previews (a look only: nothing is scarce, timed or paid by the hour). */
export function dayPartOf(search: string, now: Date): DayPart {
  try {
    const q = new URLSearchParams(search).get('daypart');
    if (q && (DAY_PARTS as readonly string[]).includes(q)) return q as DayPart;
  } catch { /* no preview */ }
  return dayPartAt(now.getHours());
}

// ── where people stand ─────────────────────────────────────────────────────────────────────────────────────────────────────

export interface LifeStand {
  id: string;
  /** The door whose card says who is here (C2's court doors). */
  door: string;
  /** Where along the stand people stand or sit: a row from `a` to `b` (x, y, z), each facing `yaw` (0 = +z, π/2 = +x). */
  a: readonly [number, number, number];
  b: readonly [number, number, number];
  yaw: number;
  posture: 'standing' | 'seated';
  /** Where they look (the play). */
  focus: readonly [number, number, number];
  /** The most people this stand holds (desktop). */
  max: number;
}

const C = COMMONS_COURTS, B = BLOSSOM_COURT, L = COURT_HALF_L, W = COURT_HALF_W;

/** The stands (cityDoors.ts draws the courts, their bleacher and bench; nothing here is solid). [TUNE] */
export const LIFE_STANDS: readonly LifeStand[] = [
  // on the Commons Courts' bleacher (a 1.2 m block behind court B's far sideline), watching court B
  { id: 'courts.bleacher', door: 'com.courts', a: [C.cx - 10, 1.2, C.zB + W + 1.8], b: [C.cx + 10, 1.2, C.zB + W + 1.8], yaw: Math.PI, posture: 'standing', focus: [C.cx, 1.2, C.zB], max: 10 },
  // waiting for next at court A's west end, past the baseline and its apron
  { id: 'courts.side', door: 'com.courts', a: [C.cx - L - 3.5, 0, C.zA - 4], b: [C.cx - L - 3.5, 0, C.zA + 4], yaw: Math.PI / 2, posture: 'standing', focus: [C.cx, 1.2, C.zA], max: 6 },
  // Blossom Park's bench, behind the court's north sideline, facing the court
  { id: 'blossom.bench', door: 'com.blossom', a: [B.cx - 1.1, 0, B.cz + W + 1.75], b: [B.cx + 1.1, 0, B.cz + W + 1.75], yaw: Math.PI, posture: 'seated', focus: [B.cx, 1, B.cz], max: 3 },
  // Blossom's sideline at its west end
  { id: 'blossom.side', door: 'com.blossom', a: [B.cx - L - 3.5, 0, B.cz - 3], b: [B.cx - L - 3.5, 0, B.cz + 3], yaw: Math.PI / 2, posture: 'standing', focus: [B.cx, 1.2, B.cz], max: 5 },
  // the square: two small groups at the fountain's east and west, facing it (clear of the gate ring's and the Map Stone's rings)
  { id: 'square.east', door: '', a: [FOUNTAIN.x + FOUNTAIN.r + 4, 0, FOUNTAIN.z - 2], b: [FOUNTAIN.x + FOUNTAIN.r + 4, 0, FOUNTAIN.z + 2], yaw: -Math.PI / 2, posture: 'standing', focus: [FOUNTAIN.x, 1, FOUNTAIN.z], max: 4 },
  { id: 'square.west', door: '', a: [FOUNTAIN.x - FOUNTAIN.r - 4, 0, FOUNTAIN.z - 2], b: [FOUNTAIN.x - FOUNTAIN.r - 4, 0, FOUNTAIN.z + 2], yaw: Math.PI / 2, posture: 'standing', focus: [FOUNTAIN.x, 1, FOUNTAIN.z], max: 4 },
];
export const lifeStandById = (id: string): LifeStand | undefined => LIFE_STANDS.find((s) => s.id === id);

/** The shootaround (a pickup run): court A's east hoop at the Commons Courts — the hoop (x), the court's middle line (z). */
export const PICKUP_COURT = { x: C.cx + L - 1.45, z: C.zA, door: 'com.courts' } as const;

// ── who is where ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A place in a schedule: a stand, the shootaround ('courts.run'), the square, or somewhere the city draws nobody yet. */
export type Where = string;
export interface NpcSchedule { id: string; name: string; where: Readonly<Record<DayPart, Where>> }
const S = (morning: Where, midday: Where, evening: Where, night: Where): Readonly<Record<DayPart, Where>> => ({ morning, midday, evening, night });
const N = (morning: number, midday: number, evening: number, night: number): Readonly<Record<DayPart, number>> => ({ morning, midday, evening, night });

/** The named NPCs (the cast's original characters) and their day (§4b item 2's examples). `away:<place>` draws nobody. [TUNE] */
export const NPC_SCHEDULES: readonly NpcSchedule[] = [
  { id: 'unclejune', name: 'Uncle June', where: S('blossom.bench', 'blossom.bench', 'blossom.bench', 'away:the Late Bowl') },
  { id: 'velvet', name: 'Velvet', where: S('away:home', 'away:Soundcheck Row', 'square.west', 'away:the Radio Tower') },
  { id: 'boardwalk', name: 'Boardwalk', where: S('away:Venice Beach', 'away:Venice Beach', 'away:Venice Beach', 'away:the Radio Tower') },
  { id: 'scoop', name: 'Scoop', where: S('square.east', 'courts.bleacher', 'courts.bleacher', 'away:the Radio Tower') },
  { id: 'cass', name: 'Cass', where: S('away:home', 'away:the gym', 'courts.side', 'away:home') },
  { id: 'ty', name: 'Ty', where: S('away:home', 'away:the gym', 'courts.side', 'away:home') },
  { id: 'pilot', name: 'Pilot', where: S('away:home', 'away:the gym', 'courts.side', 'away:home') },
  { id: 'zo', name: 'Zo', where: S('away:home', 'away:the gym', 'courts.side', 'away:home') },
  { id: 'stack', name: 'Stack', where: S('away:home', 'away:the gym', 'courts.side', 'away:home') },
  { id: 'hooper_a', name: 'a court regular', where: S('blossom.side', 'courts.run', 'courts.run', 'away:home') },
  { id: 'hooper_b', name: 'a court regular', where: S('blossom.side', 'courts.side', 'courts.run', 'away:home') },
  { id: 'hooper_c', name: 'a court regular', where: S('courts.run', 'courts.run', 'courts.bleacher', 'away:home') },
];

/** Unnamed regulars per stand and day part, on top of the named NPCs there. [TUNE] */
export const REGULARS: Readonly<Record<string, Readonly<Record<DayPart, number>>>> = {
  'courts.bleacher': N(1, 3, 6, 1),
  'courts.side': N(0, 2, 0, 0),
  'blossom.bench': N(1, 2, 1, 0),
  'blossom.side': N(0, 2, 3, 0),
  'square.east': N(2, 3, 3, 1),
  'square.west': N(1, 3, 3, 2),
};

/** Phones: at most this many people a stand, all one body, only within PHONE_NEAR_M of the player; no shootaround. [TUNE] */
export const PHONE_PER_STAND = 3;
/** Phones: at most this many people in all, the nearest stands first (whole stands: a stand never thins as you walk). [TUNE] */
export const PHONE_MAX_PEOPLE = 6;
export const PHONE_NEAR_M = 60;
/** Desktop and TV: a stand is drawn within DESKTOP_NEAR_M; the shootaround's two bodies within PICKUP_NEAR_M (spawned and let go). */
export const DESKTOP_NEAR_M = 150;
export const PICKUP_NEAR_M = 90;

/** lane/city-c9 (city.lifeTime): the daily routines' extra stands and their regulars per day part (cityTime.routineStands). Absent
 *  or empty = city-c8's stands exactly. The phone caps below apply to them as to every stand. */
export interface ExtraStands { stands: readonly LifeStand[]; counts: Readonly<Record<string, Readonly<Record<DayPart, number>>>> }

/** How many people a stand holds in a day part on a tier (the named NPCs there and the regulars, capped). */
export function standCount(standId: string, part: DayPart, phone: boolean, extra?: ExtraStands): number {
  const st = lifeStandById(standId) ?? extra?.stands.find((s) => s.id === standId);   // lane/city-c9: a routine's stand
  if (!st) return 0;
  const named = NPC_SCHEDULES.filter((n) => n.where[part] === standId).length;
  const n = Math.min(st.max, named + (REGULARS[standId]?.[part] ?? extra?.counts[standId]?.[part] ?? 0));
  return phone ? Math.min(PHONE_PER_STAND, n) : n;
}
/** Is the shootaround on in this day part (someone is scheduled on the court)? Never on a phone. */
export const pickupOn = (part: DayPart, phone: boolean): boolean => !phone && NPC_SCHEDULES.some((n) => n.where[part] === 'courts.run');

/** The seats a stand lays for `n` people: evenly along it, nearest the middle first; `body` the crowd body each wears (a phone: all
 *  the same, so the stand is one block), a little turn toward the play. Deterministic. */
export function standSeats(st: LifeStand, n: number, oneBody: boolean, seed = 7): Seat[] {
  const out: Seat[] = [];
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0.5 : i / (n - 1);
    const pos: [number, number, number] = [st.a[0] + (st.b[0] - st.a[0]) * u, st.a[1] + (st.b[1] - st.a[1]) * u, st.a[2] + (st.b[2] - st.a[2]) * u];
    const toFocus = Math.atan2(st.focus[0] - pos[0], st.focus[2] - pos[2]);
    const yaw = st.yaw + wrap(toFocus - st.yaw) * 0.6;
    const k = seed * 31 + i * 7;
    out.push({ stand: `city_life_${st.id}`, pos, yaw, posture: st.posture, row: 0, along: u, body: oneBody ? 0 : (k % 5), phase: ((k * 0.618) % 1), dist: 0 });
  }
  return out;
}
const wrap = (a: number): number => { let d = a % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

// ── what the court cards say ───────────────────────────────────────────────────────────────────────────────────────────────

const list = (names: string[]): string => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/** The lines a court door's card shows: who is here now (the named NPCs and the regulars), in plain words. */
export function whoIsHere(door: string, part: DayPart, phone = false): string[] {
  const stands = LIFE_STANDS.filter((s) => s.door === door).map((s) => s.id);
  const here = (w: Where) => stands.includes(w) || (door === PICKUP_COURT.door && w === 'courts.run');
  const named = NPC_SCHEDULES.filter((n) => here(n.where[part]) && n.name !== 'a court regular');
  const out: string[] = [];
  const rivals = named.filter((n) => ['cass', 'ty', 'pilot', 'zo', 'stack'].includes(n.id)).map((n) => n.name);
  if (rivals.length) out.push(`${list(rivals)} ${rivals.length > 1 ? 'are' : 'is'} warming up, waiting for next.`);
  for (const n of named) {
    if (rivals.includes(n.name)) continue;
    const w = n.where[part];
    out.push(`${n.name} is ${w.endsWith('.bench') ? 'on the bench' : w.endsWith('.bleacher') ? 'in the bleachers' : 'by the court'}.`);
  }
  const shoot = door === PICKUP_COURT.door && pickupOn(part, phone);   // a phone draws no pickup run, so its card claims none
  if (shoot) out.push('A pickup run is going on court A. Step in through the door to play your own.');
  const regulars = stands.reduce((a, s) => a + (REGULARS[s]?.[part] ?? 0), 0) + NPC_SCHEDULES.filter((n) => n.name === 'a court regular' && stands.includes(n.where[part])).length;
  if (regulars) out.push(`${regulars} regular${regulars > 1 ? 's' : ''} watching.`);
  if (!out.length) out.push(part === 'night' ? 'Quiet tonight: the regulars are home.' : 'Nobody is here right now.');
  return out;
}

/** Where a named NPC is now, in words (the Radio Tower's card names who is on rotation there). */
export function npcsAway(place: string, part: DayPart): string[] {
  return NPC_SCHEDULES.filter((n) => n.where[part] === `away:${place}`).map((n) => n.name);
}
