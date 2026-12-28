// Body results kept on this phone only: the tests a person types with their names, and what they said about themselves
// (docs/PRQ-REAL-PLAN.md section 8; the owner's words of 2026-12-27, docs/OWNER-DECISIONS.md).
//
// NOTHING HERE LEAVES THE DEVICE, and this file has no way to send: no fetch, no event bus, no log, and nothing it throws or returns
// as text carries a value (components/prq-real/stays-here.test.ts, and scripts/probes/prq-screen-probe.mts in a real browser).
// The account's id is not kept either: `owner` is the hash the profile page makes (lib/profile-v2/athletePoster.ts ownerKey).
//
// Two keys, so that clearing the comparison group and the body weight takes away the whole key, not a field in it.
import type { Draft } from './entry';
import { MOVEMENT_CHECKS, type Grade, type MovementResult } from './movement';
import type { Sex } from './norms';
import type { BodyResult } from './score';
import { inTestUnit, isTestId } from './tests';

export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export type PhoneResult = BodyResult & { id: string; phone: true; sides?: [number, number] };
export type PhoneMovement = MovementResult & { id: string; phone: true; sides?: [number, number] };
export interface PhoneBody {
  results: PhoneResult[];
  movement: PhoneMovement[];
  /** Old typed numbers the person has dealt with: named, or left alone. */
  settled: string[];
}
export type Group = 'women' | 'men' | 'both';
export interface Me { group: Group | null; bodyKg: number | null }

export const NOTHING: PhoneBody = { results: [], movement: [], settled: [] };
export const UNSAID: Me = { group: null, bodyKg: null };
export const bodyKey = (owner: string): string => `fel.body.v1.${owner}`;
export const meKey = (owner: string): string => `fel.body.me.v1.${owner}`;
/** Far more than a person types; a full phone never stops the newest being kept. */
export const KEEP = 400;
export const BODY_KG: readonly [number, number] = [30, 300];

export const sexOf = (g: Group | null): Sex | null => (g === 'women' ? 'female' : g === 'men' ? 'male' : null);

/** This browser's storage, or null when it is blocked (a private window). */
export function phoneStorage(): Store | null {
  try { return typeof window === 'undefined' ? null : window.localStorage; } catch { return null; }
}

const GRADES: readonly unknown[] = ['meets', 'borderline', 'notYet'];
const obj = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {});
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const pair = (x: unknown): { sides?: [number, number] } => (Array.isArray(x) && x.length === 2 && x.every(num) ? { sides: [x[0], x[1]] } : {});
const isDay = (x: unknown): x is string => typeof x === 'string' && x.length <= 40 && Number.isFinite(Date.parse(x));

function resultOf(x: unknown): PhoneResult[] {
  const r = obj(x);
  if (typeof r.id !== 'string' || !isTestId(r.test) || !num(r.value) || typeof r.unit !== 'string' || !isDay(r.at) || inTestUnit(r.test, r.value, r.unit) === null) return [];
  return [{ id: r.id, phone: true, test: r.test, value: r.value, unit: r.unit, how: 'self', at: r.at, ...(num(r.avg) ? { avg: r.avg } : {}), ...pair(r.sides) }];
}
function movementOf(x: unknown): PhoneMovement[] {
  const m = obj(x);
  if (typeof m.id !== 'string' || typeof m.check !== 'string' || !Object.prototype.hasOwnProperty.call(MOVEMENT_CHECKS, m.check) || !isDay(m.at)) return [];
  const g = (k: 'both' | 'left' | 'right') => (GRADES.includes(m[k]) ? { [k]: m[k] as Grade } : {});
  return [{ id: m.id, phone: true, check: m.check as PhoneMovement['check'], how: 'self', at: m.at, ...g('both'), ...g('left'), ...g('right'), ...pair(m.sides) }];
}
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x.slice(-KEEP) : []);

const read = (store: Store | null, key: string): unknown => { try { return JSON.parse(store?.getItem(key) ?? 'null'); } catch { return null; } };
const write = (store: Store | null, key: string, v: unknown): boolean => { try { if (!store) return false; store.setItem(key, JSON.stringify(v)); return true; } catch { return false; } };
const drop = (store: Store | null, key: string): void => { try { store?.removeItem(key); } catch { /* blocked: there is nothing there to remove */ } };

/** What is kept, checked on the way in: a row that is not one of ours is dropped. */
export function readBody(store: Store | null, owner: string): PhoneBody {
  const b = obj(read(store, bodyKey(owner)));
  return { results: list(b.results).flatMap(resultOf), movement: list(b.movement).flatMap(movementOf), settled: list(b.settled).filter((s): s is string => typeof s === 'string') };
}
/** False: the phone would not keep it (storage blocked or full). The screen says so. */
export const writeBody = (store: Store | null, owner: string, b: PhoneBody): boolean =>
  write(store, bodyKey(owner), { results: b.results.slice(-KEEP), movement: b.movement.slice(-KEEP), settled: b.settled.slice(-KEEP) });
export const forgetBody = (store: Store | null, owner: string): void => { drop(store, bodyKey(owner)); };

export function readMe(store: Store | null, owner: string): Me {
  const m = obj(read(store, meKey(owner)));
  return {
    group: m.group === 'women' || m.group === 'men' || m.group === 'both' ? m.group : null,
    bodyKg: num(m.bodyKg) && m.bodyKg >= BODY_KG[0] && m.bodyKg <= BODY_KG[1] ? m.bodyKg : null,
  };
}
/** Nothing said is nothing kept: with both cleared the key itself goes. */
export function writeMe(store: Store | null, owner: string, me: Me): boolean {
  if (me.group === null && me.bodyKg === null) { drop(store, meKey(owner)); return true; }
  return write(store, meKey(owner), me);
}

/** `day` is "2026-12-20" from the form, or null for now. A past day is kept as its noon, so no time zone moves it to another day. */
export const atOf = (day: string | null, now: Date): string => {
  if (!day) return now.toISOString();
  const [y, m, d] = day.split('-').map(Number), noon = new Date(y, m - 1, d, 12);
  return (noon > now ? now : noon).toISOString();
};

/** The body with one more result in it, and that result's id, for the undo. */
export function addDraft(b: PhoneBody, draft: Draft, day: string | null, now: Date): { body: PhoneBody; id: string } {
  const at = atOf(day, now), had = new Set([...b.results, ...b.movement].map((r) => r.id));
  let id = now.getTime().toString(36);
  while (had.has(id)) id += 'x';
  if (draft.kind === 'result') {
    const { kind: _k, ...r } = draft;
    return { id, body: { ...b, results: [...b.results, { ...r, id, phone: true, how: 'self', at }] } };
  }
  const { kind: _k, ...m } = draft;
  return { id, body: { ...b, movement: [...b.movement, { ...m, id, phone: true, how: 'self', at }] } };
}
export const without = (b: PhoneBody, id: string): PhoneBody =>
  ({ ...b, results: b.results.filter((r) => r.id !== id), movement: b.movement.filter((r) => r.id !== id) });
