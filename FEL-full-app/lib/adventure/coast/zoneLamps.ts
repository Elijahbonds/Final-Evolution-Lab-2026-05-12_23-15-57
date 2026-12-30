/**
 * THE OLD LAMPS OF PALM KEY (lane/world-change, slice 4's "dark machines", knob world.changeReact; needs world.change). Five lamps stand dark
 * round the island. Light wakes one, by a bolt on it or beside it (so does lightning, by itself or through a puddle that touches it). A woken lamp
 * gives back energy at once and goes on giving it to whoever stands by. They stay lit until you leave and come back, as broken things do.
 *
 * Nothing is locked behind them and nothing is saved. Pure. The places come from scripts/probes/world-change/lamp-spots.ts. [TUNE]
 */
import type { Source } from '@/lib/adventure/change/table';
import { terrainY } from './zoneLayout';

export interface Lamp { id: string; x: number; y: number; z: number }
export const LAMP = { h: 2.7, half: 0.2, wakeM: 2.2, nearM: 5, perSec: 8, atOnce: 25, hintM: 7 } as const;
const AT: readonly (readonly [number, number])[] = [[-13, -46], [-26, -62], [-57, -63], [-65, -34], [-43, -15]];
export const coastLamps = (): Lamp[] => AT.map(([x, z], i) => ({ id: `lamp${i}`, x, z, y: terrainY(x, z) }));

export class OldLamps {
  readonly lamps = coastLamps();
  /** When each was woken (s), by id. */
  readonly lit = new Map<string, number>();
  constructor(private readonly on: (l: Lamp, lit: number, of: number) => void = () => {}) {}

  /** A blow lands at (x, z); `r` widens it (a charged puddle). */
  touch(src: Source, x: number, z: number, now: number, r = 0): Lamp[] {
    if (src !== 'light' && src !== 'lightning') return [];
    const out = this.lamps.filter((l) => !this.lit.has(l.id) && Math.hypot(l.x - x, l.z - z) <= LAMP.wakeM + r);
    for (const l of out) { this.lit.set(l.id, now); this.on(l, this.lit.size, this.lamps.length); }
    return out;
  }
  /** Energy a second for a body here. */
  gives(x: number, z: number): number { return this.lamps.some((l) => this.lit.has(l.id) && Math.hypot(l.x - x, l.z - z) <= LAMP.nearM) ? LAMP.perSec : 0; }
  darkBy(x: number, z: number): Lamp | null { return this.lamps.find((l) => !this.lit.has(l.id) && Math.hypot(l.x - x, l.z - z) <= LAMP.hintM) ?? null; }

  topAt(x: number, z: number, pad = 0): number | null { const l = this.lamps.find((q) => Math.abs(q.x - x) <= LAMP.half + pad && Math.abs(q.z - z) <= LAMP.half + pad); return l ? l.y + LAMP.h : null; }
  stops(x: number, y: number, z: number): boolean { return this.lamps.some((l) => y >= l.y - 0.2 && y <= l.y + LAMP.h && Math.hypot(l.x - x, l.z - z) <= 0.45); }
  distTo(x: number, z: number): number { return Math.min(...this.lamps.map((l) => Math.hypot(l.x - x, l.z - z))); }
}
