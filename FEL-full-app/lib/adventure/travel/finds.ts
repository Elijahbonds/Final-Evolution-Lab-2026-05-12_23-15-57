/**
 * REASONS TO GO UP THERE (lane/travel, slice 8): 25 sky rings in five lines, a lantern on one roof of every district, and a ring over the landing
 * of every kicker. Behind `travel.finds`, 0 until the owner has seen it. Pure: no Babylon, no DOM.
 *
 * Each counts once, for good, on this device (`fel.travel.finds.v1`): beside the city's own small memories and never in the Adventure save, so the
 * story's save and its copies are not touched. Nothing is paid, priced or timed.
 *
 * The places are literals: finds.test.ts holds every ring and the way to the next clear of every building whatever doors are open, and lands on
 * every roof. Append only: the ids are what is remembered. assumption: places, sizes and counts are first cuts nobody has flown by hand. [TUNE]
 */
import type { TravelPiece } from './templates';

export type FindKind = 'sky' | 'roof' | 'ramp';
export interface TravelFind { id: string; kind: FindKind; x: number; y: number; z: number; /** the way through a ring (radians, 0 = +z) */ yaw: number; /** a ring's radius, a lantern's reach (m) */ r: number; /** where, in words */ where: string }

export const FIND = { skyR: 6, rampR: 2.2, roofReach: 2.8, /** a lantern's middle over its roof */ roofUp: 1.7, /** a ramp ring: past the lip, over the ground */ rampOut: 4, rampUp: 4, /** further than this in a frame you were moved, not flying */ hopM: 6 } as const;

type Pt = readonly [x: number, y: number, z: number];
/** Fly them in this order and each shows you the next. */
export const SKY_LINES: ReadonlyArray<{ id: string; where: string; at: readonly Pt[] }> = [
  { id: 'skyfield', where: 'Skyfield', at: [[860, 15, -224], [960, 20, -236], [1050, 40, -190], [1010, 44, -110], [900, 32, -90]] },
  { id: 'floodlight', where: 'Floodlight Hill', at: [[606, 18, -150], [600, 24, -210], [560, 28, -270], [490, 32, -310], [420, 24, -300]] },
  { id: 'market', where: 'Hearth Market', at: [[540, 54, 60], [600, 56, 120], [670, 54, 150], [740, 50, 110], [760, 34, 30]] },
  { id: 'harbor', where: 'Harborline', at: [[430, 17, 470], [500, 15, 540], [590, 22, 560], [680, 18, 530], [740, 24, 460]] },
  { id: 'soundcheck', where: 'Soundcheck Row', at: [[240, 14, 60], [310, 18, 80], [390, 22, 30], [400, 30, -60], [350, 32, -140]] },
];

/** One roof a district (x, z): its height is read from the ground of the day. */
export const ROOFS: ReadonlyArray<readonly [id: string, where: string, x: number, z: number]> = [
  ['cedar', 'Cedar Steps', 384, -288], ['floodlight', 'Floodlight Hill', 512, -288], ['skyfield', 'Skyfield', 1001, -96], ['highpine', 'Highpine Lift', 64, -294],
  ['soundcheck', 'Soundcheck Row', 256, -145], ['crossroads', 'Crossroads Court', 528, -17], ['tall', 'Crossroads Court', 695, -32], ['commons', 'The Commons', 256, -32],
  ['dawnline', 'Dawnline Campus', 822, 350], ['market', 'Hearth Market', 576, 224], ['stormside', 'Stormside', 207, 209], ['yard', 'Lantern Line Yard', 640, 371],
];

/** Everything there is to find, over the ground as it is and the kickers that stand. */
export function travelFinds(groundY: (x: number, z: number) => number | null, ramps: readonly TravelPiece[], whereAt: (x: number, z: number) => string): TravelFind[] {
  const out: TravelFind[] = [];
  for (const l of SKY_LINES) l.at.forEach(([x, y, z], i) => {
    const a = l.at[Math.max(0, i - 1)], b = l.at[Math.min(l.at.length - 1, i + 1)];   // it faces along the line through it
    out.push({ id: `sky.${l.id}.${i + 1}`, kind: 'sky', x, y, z, yaw: Math.atan2(b[0] - a[0], b[2] - a[2]), r: FIND.skyR, where: l.where });
  });
  for (const [id, where, x, z] of ROOFS) { const g = groundY(x, z); if (g !== null && g > 3) out.push({ id: `roof.${id}`, kind: 'roof', x, y: g + FIND.roofUp, z, yaw: 0, r: FIND.roofReach, where }); }
  for (const p of ramps) {
    const d = p.length / 2 + FIND.rampOut, x = p.at[0] + Math.sin(p.yaw) * d, z = p.at[2] + Math.cos(p.yaw) * d;
    out.push({ id: `ramp.${p.id.replace(/^travel\.kicker\./, '')}`, kind: 'ramp', x, y: p.at[1] + FIND.rampUp, z, yaw: p.yaw, r: FIND.rampR, where: whereAt(x, z) });
  }
  return out;
}

interface P3 { x: number; y: number; z: number }
/** Did going from `a` to `b` in one frame take it? A ring: through it, either way. A lantern: within reach. */
export function takes(f: TravelFind, a: P3, b: P3): boolean {
  if (f.kind === 'roof') return Math.hypot(b.x - f.x, b.y + 1 - f.y, b.z - f.z) <= f.r;
  const nx = Math.sin(f.yaw), nz = Math.cos(f.yaw), d0 = (a.x - f.x) * nx + (a.z - f.z) * nz, d1 = (b.x - f.x) * nx + (b.z - f.z) * nz;
  if ((d0 < 0) === (d1 < 0) || Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > FIND.hopM) return false;
  const k = d0 / (d0 - d1), x = a.x + (b.x - a.x) * k - f.x, y = a.y + (b.y - a.y) * k + 0.9 - f.y, z = a.z + (b.z - a.z) * k - f.z;   // your middle, not your feet
  return Math.hypot(x, y, z) <= f.r;
}

// ── what you have found: this device only ────────────────────────────────────

export const FINDS_KEY = 'fel.travel.finds.v1';
const MOST = 200, MOST_CHARS = 8192;
export interface FindStore { getItem(k: string): string | null; setItem(k: string, v: string): void }
export const deviceStore = (): FindStore | null => { try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; } };
/** Anything that does not read cleanly is a fresh start; never throws. */
export function readFinds(store: FindStore | null): Set<string> {
  try {
    const raw = store?.getItem(FINDS_KEY);
    if (!raw || raw.length > MOST_CHARS) return new Set();
    const v = JSON.parse(raw) as { v?: unknown; got?: unknown };
    return v?.v === 1 && Array.isArray(v.got) ? new Set(v.got.filter((q): q is string => typeof q === 'string' && q.length < 60).slice(0, MOST)) : new Set();
  } catch { return new Set(); }
}
export function writeFinds(store: FindStore | null, got: ReadonlySet<string>): void { try { store?.setItem(FINDS_KEY, JSON.stringify({ v: 1, got: [...got].slice(0, MOST) })); } catch { /* full or refused: found for this visit */ } }

// ── what the page shows ──────────────────────────────────────────────────────

export interface FindCount { kind: FindKind; got: number; of: number }
export interface FindsState { counts: readonly FindCount[]; /** the places with something left */ left: readonly string[]; last: { kind: FindKind; got: number; of: number; where: string; line: boolean; at: number } | null }
export const NAMES: Record<FindKind, { one: string; many: string }> = { sky: { one: 'Sky ring', many: 'Sky rings' }, roof: { one: 'Roof lantern', many: 'Roof lanterns' }, ramp: { one: 'Ramp ring', many: 'Ramp rings' } };
/** The line for the one just found. */
export function findNote(l: NonNullable<FindsState['last']>): string {
  if (l.got >= l.of) return `You found all ${l.of} ${NAMES[l.kind].many.toLowerCase()}!`;
  return `${l.line ? `${l.where}, the whole line! ` : ''}${NAMES[l.kind].one} ${l.got} of ${l.of}`;
}
class FindsUi {
  private state: FindsState | null = null;
  private readonly on = new Set<() => void>();
  getSnapshot = (): FindsState | null => this.state;
  subscribe = (fn: () => void): (() => void) => { this.on.add(fn); return () => { this.on.delete(fn); }; };
  set(s: FindsState | null): void { this.state = s; this.on.forEach((f) => f()); }
}
export const findsUi = new FindsUi();

/** The finder: asked every frame where you are. */
export class Finds {
  readonly got: Set<string>;
  private last: P3 | null = null;
  constructor(readonly all: readonly TravelFind[], private readonly store: FindStore | null, private readonly ui: Pick<FindsUi, 'set'> = findsUi, private readonly now: () => number = Date.now) { this.got = readFinds(store); this.publish(null); }
  open(): TravelFind[] { return this.all.filter((f) => !this.got.has(f.id)); }
  /** Where you are now; `riding`: in the plane or on a partner's back (a ramp's ring is for a jump). Returns what you took. */
  frame(p: P3, flying: boolean): TravelFind | null {
    const a = this.last ?? p;
    const hit = this.all.find((f) => !this.got.has(f.id) && !(f.kind === 'ramp' && flying) && Math.abs(f.x - p.x) < 12 && Math.abs(f.z - p.z) < 12 && takes(f, a, p)) ?? null;
    this.last = { x: p.x, y: p.y, z: p.z };
    if (hit) { this.got.add(hit.id); writeFinds(this.store, this.got); this.publish(hit); }
    return hit;
  }
  /** You are somewhere else for a while: the next frame starts afresh. */
  rest(): void { this.last = null; }
  private publish(f: TravelFind | null): void {
    const count = (kind: FindKind): FindCount => { const of = this.all.filter((q) => q.kind === kind); return { kind, got: of.filter((q) => this.got.has(q.id)).length, of: of.length }; };
    const counts = (['sky', 'roof', 'ramp'] as const).map(count).filter((c) => c.of > 0);
    const c = f && counts.find((q) => q.kind === f.kind)!, line = !!f && f.kind === 'sky' && this.all.every((q) => q.kind !== 'sky' || q.where !== f.where || this.got.has(q.id));
    this.ui.set({ counts, left: [...new Set(this.open().map((q) => q.where))], last: f && c ? { kind: f.kind, got: c.got, of: c.of, where: f.where, line, at: this.now() } : null });
  }
  dispose(): void { this.ui.set(null); }
}
