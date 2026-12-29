/**
 * HOMES AND BUILDINGS: things that answer when you use them (lane/homes-cities). A lamp goes out, the stove's ring lights, the fridge
 * opens, a seat takes you. What you touched is remembered for the visit only: a home's document holds what stands where, never its state.
 * Pure.
 */
import { THINGS, type ThingKind } from './catalog';
import type { BuildItem } from './doc';
import { turnXZ } from './plan';

/** Where a body goes: its hips over (x, z) of the thing's own metres, `h` the cushion's top, facing the thing's front (+z). */
export interface Seat { x: number; z: number; h: number; pose: 'sit' | 'lie' }
/** Every seat of the kit, measured from its pieces (scripts/homes-kit/build_kit.py). */
export const SEATS: Readonly<Partial<Record<ThingKind, readonly Seat[]>>> = {
  sofa: [{ x: -0.43, z: 0.06, h: 0.5, pose: 'sit' }, { x: 0.43, z: 0.06, h: 0.5, pose: 'sit' }],
  armchair: [{ x: 0, z: 0.06, h: 0.5, pose: 'sit' }],
  chair: [{ x: 0, z: -0.04, h: 0.51, pose: 'sit' }],
  yard_bench: [{ x: -0.4, z: 0, h: 0.47, pose: 'sit' }, { x: 0.4, z: 0, h: 0.47, pose: 'sit' }],
  stool: [{ x: 0, z: -0.02, h: 0.73, pose: 'sit' }],
  bed: [{ x: 0.38, z: -0.08, h: 0.63, pose: 'lie' }],
};
/** The things you switch (its own state: false as built). */
export const SWITCHED: ReadonlySet<ThingKind> = new Set<ThingKind>(['lamp_floor', 'lamp_table', 'stove', 'fridge']);
/** The button on its card. */
export function liveLabel(k: ThingKind, on: boolean): string {
  if (k === 'stove') return on ? 'Turn the stove off' : 'Turn the stove on';
  if (k === 'fridge') return on ? 'Close the fridge' : 'Open the fridge';
  if (k === 'bed') return on ? 'Get up' : 'Lie down';
  if (SEATS[k]) return on ? 'Get up' : 'Sit down';
  return on ? 'Light the lamp' : 'Put the lamp out';   // `on` is "touched": a lamp is lit as built
}
/** The seat of a thing nearest to a point (the document's metres), in the document's metres. */
export function seatAt(i: Pick<BuildItem, 'k' | 'at' | 't'>, x: number, z: number): { x: number; y: number; z: number; t: number; pose: Seat['pose'] } | null {
  let best: { x: number; y: number; z: number; t: number; pose: Seat['pose'] } | null = null, bd = Infinity;
  for (const s of SEATS[i.k] ?? []) {
    const [sx, sz] = turnXZ(s.x, s.z, i.t), at = { x: i.at[0] + sx, y: i.at[1] + s.h, z: i.at[2] + sz, t: i.t, pose: s.pose }, d = Math.hypot(at.x - x, at.z - z);
    if (d < bd) { bd = d; best = at; }
  }
  return best;
}
export const hasSeat = (k: ThingKind): boolean => !!SEATS[k];
export const nameOf = (k: ThingKind): string => THINGS[k].name;
