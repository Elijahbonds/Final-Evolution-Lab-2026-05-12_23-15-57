// RUN GEARS (2026-12-17, owner: "responsive movement, not just 1 speed 1 animation but different intensities") — which stride a body
// is in at a speed, and how fast it plays. One table for every on-foot body that has the runner's clips (authored/moveAir.ts).
//
// Pure. A gear is held through a band round its edge, so a speed riding the edge never flickers between two strides; and every gear
// keys the same leg at the same point of its cycle, so a change of gear carries on at `phase01` instead of starting a new step.

export type RunGear = 'idle' | 'walk' | 'jog' | 'run' | 'sprint';
export interface GearClip { clip: string; /** The ground speed its planted foot covers at rate 1 (m/s; measured: moveAir.test.ts). */ mps: number; /** One full cycle (s). */ sec: number }

export const GEAR_CLIPS: Record<Exclude<RunGear, 'idle'>, GearClip> = {
  walk: { clip: 'walk', mps: 1.75, sec: 1.0 },           // LocoBus's walkRef (its foot-slide sweep)
  jog: { clip: 'freerun_jog', mps: 3.7, sec: 0.7 },
  run: { clip: 'freerun_run', mps: 5.8, sec: 0.6 },
  sprint: { clip: 'freerun_sprint', mps: 8.6, sec: 0.5 },
};
/** The speed (m/s) a gear starts at, and how far under it the body must drop to leave it. [TUNE] */
export const GEAR_FROM: Record<RunGear, number> = { idle: 0, walk: 0.3, jog: 2.5, run: 4.7, sprint: 7.2 };
export const GEAR_HOLD = 0.12;
/** Rate limits: slower reads as slow motion, faster blurs the legs. [TUNE] */
export const GEAR_RATE_MIN = 0.65, GEAR_RATE_MAX = 1.7;

const ORDER: readonly RunGear[] = ['idle', 'walk', 'jog', 'run', 'sprint'];

/** The gear at `mps`; `prev` is the one playing (its hold band). */
export function gearFor(mps: number, prev?: RunGear | null): RunGear {
  const v = Math.max(0, mps), at = prev ? ORDER.indexOf(prev) : 0;
  let g: RunGear = 'idle';
  for (let i = 1; i < ORDER.length; i++) if (v >= GEAR_FROM[ORDER[i]] * (i <= at ? 1 - GEAR_HOLD : 1)) g = ORDER[i];
  return g;
}
/** How fast the gear's clip plays to cover the ground. */
export function gearRate(g: Exclude<RunGear, 'idle'>, mps: number): number {
  return Math.max(GEAR_RATE_MIN, Math.min(GEAR_RATE_MAX, Math.max(0, mps) / GEAR_CLIPS[g].mps));
}
/** The gear a clip belongs to, or null for anything that is not a stride. */
export function gearOfClip(clip: string | null): Exclude<RunGear, 'idle'> | null {
  for (const g of ['walk', 'jog', 'run', 'sprint'] as const) if (GEAR_CLIPS[g].clip === clip) return g;
  return null;
}

/** Where in its stride a body is, carried from gear to gear (one per body). */
export class StridePhase {
  private p = 0;
  get value(): number { return this.p; }
  step(clip: string | null, rate: number, dt: number): void {
    const g = gearOfClip(clip);
    if (g) this.p = (this.p + (Math.max(0, dt) * rate) / GEAR_CLIPS[g].sec) % 1; else this.p = 0;
  }
}
