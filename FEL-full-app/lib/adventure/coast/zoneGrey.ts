/**
 * GREY HOLLOWS ON THE COAST (lane/world-change, slice 5, world.restore): three places the colour has gone from, and light brings it back.
 *
 * The story's own act, out in the open world. In a hollow the land has no colour and no brush grows. Touch it with light (a bolt, your
 * partner's cone or burst) and the colour runs out from that spot, the bushes spring up and flowers open. It stays for good: one number
 * in the Adventure save (a bit a hollow), the way the sea glass is kept. No new table.
 *
 * Pure. `assumption:` where the hollows lie, and that the Coast has any: the owner's pick of drained places never named the Coast.
 */
import type { AdventureSave } from '@/lib/babylon/adventure/contracts';
import { GULL_KEY, ISLANDS, mainlandShoreX, zoneGrown } from './zoneLayout';

/** world.restore: 1 = the grey hollows are there (needs world.change); 0 = the Coast is all in colour, as before. */
export const WORLD_RESTORE = 1;
export const GREY_FLAG = 'coast.colour';
export interface Hollow { id: string; bit: number; x: number; z: number; r: number }
const reef = ISLANDS[1];
export const hollows = (): Hollow[] => [
  { id: 'dunes', bit: 0, x: mainlandShoreX(118) + 24, z: 118, r: 17 },
  { id: 'reef', bit: 1, x: reef.at[0], z: reef.at[1], r: 18 },
  ...(zoneGrown() ? [{ id: 'gull', bit: 2, x: GULL_KEY.at[0], z: GULL_KEY.at[1], r: 13 }] : []),
];
/** How long the colour takes to run through a hollow (s), and the soft edge of the grey (m). [TUNE] */
export const SPREAD_SEC = 3.2, EDGE_M = 5;

export function readColour(save: Pick<AdventureSave, 'story'>): number {
  const v = save.story.flags[GREY_FLAG];
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 8 ? v : 0;
}
/** The save with this hollow in colour; null when it was already. */
export function withColour(save: AdventureSave, bit: number): AdventureSave | null {
  const m = readColour(save);
  return m & (1 << bit) ? null : { ...save, story: { ...save.story, flags: { ...save.story.flags, [GREY_FLAG]: m | (1 << bit) } } };
}

const smooth = (u: number): number => { const t = u < 0 ? 0 : u > 1 ? 1 : u; return t * t * (3 - 2 * t); };

export class GreyLand {
  readonly list = hollows();
  /** Where the colour is running out from, by hollow. */
  private readonly waves = new Map<number, { x: number; z: number; at: number }>();
  now = 0;
  constructor(public mask: number) {}

  /** 0 = in colour, 1 = grey. */
  at(x: number, z: number): number {
    for (const h of this.list) {
      const d = Math.hypot(x - h.x, z - h.z);
      if (d >= h.r + EDGE_M) continue;
      const w = this.waves.get(h.bit);
      if (!w && this.mask & (1 << h.bit)) return 0;
      let g = 1 - smooth((d - h.r) / EDGE_M);
      if (w) { const front = smooth((this.now - w.at) / SPREAD_SEC) * (h.r * 2 + EDGE_M + 4); g *= smooth((Math.hypot(x - w.x, z - w.z) - front + 3) / 3); }
      return g;
    }
    return 0;
  }

  /** Light touches the land. The hollow that wakes, or null. */
  touch(x: number, z: number, now: number): Hollow | null {
    if (this.at(x, z) < 0.35) return null;
    const h = this.list.find((q) => Math.hypot(x - q.x, z - q.z) < q.r + EDGE_M)!;
    if (this.mask & (1 << h.bit)) return null;
    this.mask |= 1 << h.bit; this.waves.set(h.bit, { x, z, at: now });
    return h;
  }

  /** The hollows whose colour is still on its way. */
  step(now: number): Hollow[] {
    this.now = now;
    const out = this.list.filter((h) => this.waves.has(h.bit));
    for (const h of out) if (now - this.waves.get(h.bit)!.at > SPREAD_SEC + 0.2) this.waves.delete(h.bit);   // reported once more, settled
    return out;
  }
  /** Has its colour stopped moving? */
  settled(h: Hollow): boolean { return !this.waves.has(h.bit); }
  /** The hollow still grey under (x, z), or null. */
  under(x: number, z: number): Hollow | null { return this.at(x, z) > 0.5 ? this.list.find((h) => !(this.mask & (1 << h.bit)) && Math.hypot(x - h.x, z - h.z) < h.r + EDGE_M) ?? null : null; }
  get done(): number { return this.list.filter((h) => this.mask & (1 << h.bit)).length; }
}

/** A colour with the life gone out of it: its own grey, a little darker and cooler. */
export function drain(c: { r: number; g: number; b: number }, g: number): void {
  if (g <= 0) return;
  const y = (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) * 0.72;
  c.r += (y * 0.94 - c.r) * g; c.g += (y * 1.0 - c.g) * g; c.b += (y * 1.28 - c.b) * g;
}
