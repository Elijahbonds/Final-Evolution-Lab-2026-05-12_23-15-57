/**
 * ONE MEMORY BUDGET OVER THE WHOLE WORLD (lane/world-integrate, world.one). The places share one engine, so they share one ceiling. This says what may
 * be built, and which standing place is let go when there is no room, from the textures the engine really holds. Pure.
 *
 *   build    allowed while what is held and the newcomer's phone row fit under the ceiling; else the place you were in longest ago goes first
 *   let go   never the place you are in, never the city (it is the scene itself), and never one being flown to
 */
export interface Weight { /** textures at most, by its phone row (MB) */ textureMb: number }
export type GuestId = 'coast' | 'sanctuary';
/** mobileBudget.json's rows (oneWorld.test.ts holds them together). */
export const WEIGHT: Readonly<Record<'city' | GuestId, Weight>> = { city: { textureMb: 88 }, coast: { textureMb: 76 }, sanctuary: { textureMb: 60 } };
/** The ceilings (MB): a phone's is docs/WORLD-SEAMS.md's 256, less a tenth for what is made while you play. [TUNE] */
export const CEILING = { mobile: 230, desktop: 900 } as const;
/** A place nobody has stood in for this long is let go on a phone even with room (s). [TUNE] */
export const IDLE_SEC = 180;

export class WorldBudget {
  /** When each standing guest was last stood in or flown to (s). */
  private readonly seen = new Map<GuestId, number>();
  /** The most ever held (MB), for the test drive. */
  peakMb = 0;
  constructor(readonly tier: 'mobile' | 'desktop') {}
  get ceiling(): number { return CEILING[this.tier]; }
  touch(id: GuestId, now: number): void { this.seen.set(id, now); }
  gone(id: GuestId): void { this.seen.delete(id); }

  /** You are flying to `to`: who must go first so that it fits (null = nobody). */
  before(to: GuestId, heldMb: number, now: number, at: 'city' | GuestId): GuestId | null {
    this.touch(to, now); this.peakMb = Math.max(this.peakMb, heldMb);
    return heldMb + WEIGHT[to].textureMb <= this.ceiling ? null : this.oldest(at, to);
  }
  /** Now and then, wherever you are: who is let go (null = nobody). */
  tend(heldMb: number, now: number, at: 'city' | GuestId, going: GuestId | null = null): GuestId | null {
    this.peakMb = Math.max(this.peakMb, heldMb);
    if (at !== 'city') this.touch(at, now);
    const old = this.oldest(at, going);
    if (!old) return null;
    return heldMb > this.ceiling || (this.tier === 'mobile' && now - this.seen.get(old)! > IDLE_SEC) ? old : null;
  }
  private oldest(at: 'city' | GuestId, keep: GuestId | null): GuestId | null {
    let best: GuestId | null = null;
    for (const [id, t] of this.seen) if (id !== at && id !== keep && (best === null || t < this.seen.get(best)!)) best = id;
    return best;
  }
}
