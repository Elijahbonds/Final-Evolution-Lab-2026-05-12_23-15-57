/**
 * THINGS THAT BREAK, BURN AND GROW BACK (lane/world-change, slice 4, knob world.breaks). A thing is one prop of a place: a rock, a palm, a
 * bush, a crate, a block of an old ruin. The table (table.ts) says what a blow does to its stuff; this keeps what became of each.
 *
 *   plants burn away and grow back (BURNT_SEC); fire takes a moment, then passes to the next bush close by
 *   wood and stone break and stay so until you leave the place and come back
 *
 * Never a home, a townsperson, an animal or a thing a player placed: those are not in the list. Pure; the caller gives the time.
 */
import { resultOf, type Material, type Source } from './table';

export type ThingKind = 'rock' | 'palm' | 'bush' | 'crate' | 'ruin';
export interface Thing { id: string; kind: ThingKind; x: number; y: number; z: number; /** how near a blow must come to its middle (m) */ r: number; /** its height (m) */ h: number; /** a box to walk round: half its side (m); 0 = you walk through it, as today */ half: number; /** things that stand or fall together */ group?: string }
export interface Fate { at: number; /** the way it was pushed (rad) */ yaw: number; src: Source }

export const STUFF: Readonly<Record<ThingKind, Material>> = { rock: 'rock', palm: 'wood', bush: 'plants', crate: 'wood', ruin: 'rock' };
/** [TUNE] all */
export const BURNT_SEC = 300, REGROW_SEC = 60, BURN_SEC = 1.6, SPREAD_M = 7, FALL_SEC = 0.9;
/** How far a blow reaches: a bolt, a slam or burst (m). */
export const REACH = { bolt: 0.7, heavy: 2.6 } as const;

const CELL = 8, key = (x: number, z: number): string => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;

export class Breaks {
  readonly fates = new Map<string, Fate>();
  private readonly cells = new Map<string, Thing[]>();
  private readonly solids = new Map<string, Thing[]>();
  private readonly alight: { t: Thing; at: number }[] = [];
  /** Things that are not there now (a bush in the grey, world.restore): no blow or bolt meets them. */
  asleep: ((t: Thing) => boolean) | null = null;
  /** Bumped when a thing breaks, catches or is whole again. */
  rev = 0;

  constructor(readonly things: readonly Thing[], private readonly on: (what: 'broke' | 'caught' | 'grown', t: Thing, src: Source) => void = () => {}) {
    for (const t of things) { const k = key(t.x, t.z), l = this.cells.get(k); if (l) l.push(t); else this.cells.set(k, [t]); }
    // a wide thing (the ring's roof) is asked about in every cell it covers
    for (const t of things) if (t.half > 0) for (let i = Math.floor((t.x - t.half - 1) / CELL); i <= Math.floor((t.x + t.half + 1) / CELL); i++) for (let j = Math.floor((t.z - t.half - 1) / CELL); j <= Math.floor((t.z + t.half + 1) / CELL); j++) { const k = `${i},${j}`, l = this.solids.get(k); if (l) l.push(t); else this.solids.set(k, [t]); }
  }

  /** The whole things near (x, z), one cell round. */
  private *around(x: number, z: number): Iterable<Thing> {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const t of this.cells.get(key(x + i * CELL, z + j * CELL)) ?? []) if (!this.fates.has(t.id) && !this.asleep?.(t)) yield t;
  }

  /** A blow lands. Returns what broke or caught fire. */
  hit(src: Source, x: number, z: number, force: number, now: number): Thing[] {
    const out: Thing[] = [], reach = force >= 0.8 ? REACH.heavy : REACH.bolt;
    for (const t of [...this.around(x, z)]) {
      if (Math.hypot(t.x - x, t.z - z) > reach + t.r) continue;
      const ops = resultOf(src, STUFF[t.kind], 'wild', force);
      const yaw = Math.atan2(t.x - x, t.z - z);
      if (ops.includes('break')) this.end(t, { at: now, yaw, src }, 'broke');
      else if (ops.includes('bare') && !this.alight.some((a) => a.t === t)) { this.alight.push({ t, at: now }); this.rev++; this.on('caught', t, src); }
      else continue;
      out.push(t);
    }
    return out;
  }
  private end(t: Thing, f: Fate, what: 'broke'): void { this.fates.set(t.id, f); this.rev++; this.on(what, t, f.src); if (t.group) for (const o of this.things) if (o.group === t.group && !this.fates.has(o.id)) this.end(o, { ...f, yaw: Math.atan2(o.x - t.x, o.z - t.z) }, what); }

  step(now: number): void {
    for (let k = this.alight.length - 1; k >= 0; k--) {
      const a = this.alight[k];
      if (now - a.at < BURN_SEC) continue;
      this.alight.splice(k, 1);
      this.end(a.t, { at: now, yaw: 0, src: 'fire' }, 'broke');
      for (const n of [...this.around(a.t.x, a.t.z)]) if (n.kind === 'bush' && Math.hypot(n.x - a.t.x, n.z - a.t.z) < SPREAD_M && !this.alight.some((q) => q.t === n)) { this.alight.push({ t: n, at: now }); this.rev++; this.on('caught', n, 'fire'); }
    }
    for (const t of this.things) if (t.kind === 'bush') { const f = this.fates.get(t.id); if (f && now - f.at >= BURNT_SEC) { this.fates.delete(t.id); this.rev++; this.on('grown', t, f.src); } }
  }

  /** Water on a burning bush: it is saved, and passes nothing on. */
  douse(x: number, z: number, m: number): number {
    const n = this.alight.length;
    for (let k = n - 1; k >= 0; k--) if (Math.hypot(this.alight[k].t.x - x, this.alight[k].t.z - z) <= m + this.alight[k].t.r) this.alight.splice(k, 1);
    if (this.alight.length !== n) this.rev++;
    return n - this.alight.length;
  }

  whole(id: string): boolean { return !this.fates.has(id); }
  burning(id: string): boolean { return this.alight.some((a) => a.t.id === id); }
  get fires(): readonly { t: Thing; at: number }[] { return this.alight; }
  /** 0 gone .. 1 whole: how much of a bush there is; a palm's way down is `fallOf`. */
  grownOf(id: string, now: number): number { const f = this.fates.get(id); return f ? Math.max(0, Math.min(1, (now - f.at - (BURNT_SEC - REGROW_SEC)) / REGROW_SEC)) : 1; }
  /** Is anything still moving (a palm on its way down, a bush growing)? */
  moving(now: number): boolean {
    if (this.alight.length) return true;
    for (const [id, f] of this.fates) { const a = now - f.at; if (a < FALL_SEC + 0.1 || (a > BURNT_SEC - REGROW_SEC && this.kindOf(id) === 'bush')) return true; }
    return false;
  }
  private kinds: Map<string, ThingKind> | null = null;
  private kindOf(id: string): ThingKind | undefined { this.kinds ??= new Map(this.things.map((t) => [t.id, t.kind])); return this.kinds.get(id); }

  /** The top of a whole solid thing at (x, z), or null. */
  topAt(x: number, z: number, pad = 0): number | null {
    let best: number | null = null;
    for (const t of this.solids.get(key(x, z)) ?? []) if (!this.fates.has(t.id) && Math.abs(x - t.x) <= t.half + pad && Math.abs(z - t.z) <= t.half + pad) best = Math.max(best ?? -Infinity, t.y + t.h);
    return best;
  }
  /** Would a bolt at this point run into a whole thing? */
  stops(x: number, y: number, z: number): boolean {
    for (const t of this.around(x, z)) if (y >= t.y - 0.2 && y <= t.y + t.h && Math.hypot(x - t.x, z - t.z) <= t.r * 0.8) return true;
    return false;
  }
}

/** How far over a palm is at `age` seconds (rad): slow, then fast, then a small bounce. */
export function fallOf(age: number): number {
  const u = Math.min(1, age / FALL_SEC), down = Math.PI / 2 - 0.06;
  return u < 1 ? down * u * u * u : down - 0.05 * Math.exp(-(age - FALL_SEC) * 8) * Math.abs(Math.sin((age - FALL_SEC) * 14));
}
