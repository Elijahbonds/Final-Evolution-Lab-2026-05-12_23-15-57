// fel-netd — "one ground" (lane/world-change, docs/WORLD-CHANGE-PLAN.md §8, world.changeShared): a party's magic changes the SAME ground on
// every member's page. ADDITIVE and OFF: only a netd started with NETD_GROUND_ON=1 speaks `ground1`; every other one answers p_ground
// `unknown_message`, as every build before it, and the page plays alone, quietly.
//
// IMPORT-FREE ON PURPOSE (as togetherRules.ts): the app builds and reads its frames with this file. The kinds are pinned to the game's own
// table by a test (lib/adventure/change/shared/sharedGround.test.ts).
//
// What a frame may say, and nothing else: which place (`at`), up to GROUND_MAX changes (kind, where, how big, how long it has been there and
// has left), up to GROUND_GONE_MAX that a blow took away, and `hi` ("tell me what is there"). No name, no look, no text. Relayed to the party
// members who said they are in the same place and have not blocked the sender; NOTHING IS KEPT but the place's name.

export const GROUND_FEATURE = 'ground1';
export const GROUND_PLACES = ['coast', 'city', 'venice'] as const;
export type GroundPlace = (typeof GROUND_PLACES)[number];
export const GROUND_KINDS = ['crater', 'wall', 'ramp', 'pillar', 'floe', 'scorch', 'bare', 'glaze', 'puddle', 'bloom', 'sway', 'charge', 'dim', 'chalk'] as const;
export const GROUND_SOURCES = ['fire', 'water', 'earth', 'wind', 'lightning', 'ice', 'light', 'shadow', 'slam'] as const;
export const GROUND_MAX = 8;
export const GROUND_GONE_MAX = 16;

/** One change on the wire. `n`: the sender's own count (their peer and `n` name it everywhere); `ord`: when it was made, for one order on every page. */
export interface GroundStamp { n: number; k: string; x: number; y: number; z: number; r: number; len: number; yaw: number; h: number; src: string; age: number; left: number; ord: number }
/** A change someone's blow took away: whose, and which. */
export interface GroundGone { p: string; n: number }
export interface GroundFrame { at: GroundPlace; s: GroundStamp[]; gone: GroundGone[]; hi: boolean }

/** The most each may be; the longest life is a wild flower patch's or burnt grass's (table LIFE), pinned by the test. */
export const GROUND_CLAMP = { xz: 2000, y: 60, r: 4, len: 12, h: 3, secs: 300 } as const;
const num = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.max(lo, Math.min(hi, v)) * 100) / 100 : null);
const count = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1e9 ? v : null);

export function cleanStamp(raw: unknown): GroundStamp | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>, C = GROUND_CLAMP;
  if (!(GROUND_KINDS as readonly unknown[]).includes(o.k) || !(GROUND_SOURCES as readonly unknown[]).includes(o.src)) return null;
  const n = count(o.n), x = num(o.x, -C.xz, C.xz), y = num(o.y, -C.y, C.y), z = num(o.z, -C.xz, C.xz), r = num(o.r, 0.1, C.r), len = num(o.len, 0, C.len);
  const yaw = num(o.yaw, -7, 7), h = num(o.h, 0, C.h), age = num(o.age, 0, C.secs), left = num(o.left, 0, C.secs);
  const ord = typeof o.ord === 'number' && Number.isFinite(o.ord) && o.ord > 0 && o.ord < 1e14 ? Math.round(o.ord) : null;
  if (n === null || x === null || y === null || z === null || r === null || len === null || yaw === null || h === null || age === null || left === null || ord === null) return null;
  return { n, k: o.k as string, x, y, z, r, len, yaw, h, src: o.src as string, age, left, ord };
}

/** A p_ground frame, cleaned (null: no place we know). What is malformed in it is dropped, the rest kept. */
export function cleanGround(msg: Record<string, unknown>): GroundFrame | null {
  if (!(GROUND_PLACES as readonly unknown[]).includes(msg.at)) return null;
  const s = Array.isArray(msg.s) ? msg.s.slice(0, GROUND_MAX).map(cleanStamp).filter((q): q is GroundStamp => !!q) : [];
  const gone = Array.isArray(msg.gone) ? msg.gone.slice(0, GROUND_GONE_MAX).flatMap((g) => { const q = g as { p?: unknown; n?: unknown } | null, n = count(q?.n); return q && typeof q.p === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(q.p) && n !== null ? [{ p: q.p, n }] : []; }) : [];
  return { at: msg.at as GroundPlace, s, gone, hi: msg.hi === true };
}
