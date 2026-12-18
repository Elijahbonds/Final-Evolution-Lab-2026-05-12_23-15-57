/**
 * THE COAST'S AMBIENT LIFE — open-world pass, phase 6 (lane/open-world-2): gulls over the water.
 *
 * The zone has four creatures and four townsfolk in half a kilometre: most of it is empty sky. A dozen gulls wheel over the
 * places you walk to (the Landing, Palm Key, Reef Rock, Gull Key, the surf), each on its own slow circle. They are scenery:
 * not in the log, never on the ground, nothing to bump into.
 *
 * Pure: a gull's place is a function of the time alone (no state, no Math.random), so it replays and it can be drawn at any
 * frame rate. zoneLife's GullFlock draws them: ONE mesh, thin instances, 2 triangles a bird.
 */

import { DOCK_Z, GULL_KEY, ISLANDS, mainlandShoreX, zoneGrown } from './zoneLayout';
import { hash01 } from './zoneLayout';

/** coast.gulls: how many gulls wheel over the zone (0 = none, as shipped). */
export const COAST_GULLS = 0;
/** The most the knob may ask for (the buffer's size). */
export const MAX_GULLS = 16;

/** [TUNE], unseen: the lowest a gull flies (m above the sea), how much its height wanders (m), its wing span (m). */
export const GULL = { minY: 11, bobM: 1.6, spanM: 1.5 } as const;

export interface GullOrbit { cx: number; cz: number; /** circle radius, m */ r: number; /** mean height, m */ y: number; /** rad/s; the sign is the way round */ w: number; phase: number }

/** Where the flock gathers: the places, in the order gulls are handed out. */
export function gullPlaces(): Array<readonly [x: number, z: number]> {
  const out: Array<readonly [number, number]> = [
    [mainlandShoreX(DOCK_Z) - 20, DOCK_Z],                 // over the Landing's seaward end
    [ISLANDS[1].at[0], ISLANDS[1].at[1]],                  // Reef Rock
    [ISLANDS[0].at[0], ISLANDS[0].at[1]],                  // Palm Key
    [mainlandShoreX(60) - 14, 60],                         // the surf
  ];
  if (zoneGrown()) out.splice(1, 0, [GULL_KEY.at[0], GULL_KEY.at[1]]);   // Gull Key gets its gulls second
  return out;
}

/** The first `n` gulls' circles: dealt round the places, each its own radius, height, speed and way round. */
export function gullOrbits(n: number): GullOrbit[] {
  const places = gullPlaces(), out: GullOrbit[] = [];
  const count = Math.max(0, Math.min(MAX_GULLS, Math.round(n)));
  for (let i = 0; i < count; i++) {
    const [cx, cz] = places[i % places.length];
    const r = 9 + hash01(i, 1, 700) * 14;
    const speed = 5.5 + hash01(i, 2, 700) * 2.5;   // m/s along the circle
    out.push({ cx, cz, r, y: GULL.minY + GULL.bobM + 2 + hash01(i, 3, 700) * 9, w: (speed / r) * (hash01(i, 4, 700) < 0.5 ? 1 : -1), phase: hash01(i, 5, 700) * Math.PI * 2 });
  }
  return out;
}

export interface GullPose { x: number; y: number; z: number; /** heading, rad; 0 faces +z */ yaw: number; /** lean into the turn, rad */ bank: number; /** wing beat, −1..1 */ flap: number }

/** Where a gull is at time `t` (s), and how it is flying: mostly a glide, with a few beats now and then. */
export function gullAt(o: GullOrbit, t: number, out: GullPose = { x: 0, y: 0, z: 0, yaw: 0, bank: 0, flap: 0 }): GullPose {
  const a = o.phase + o.w * t;
  out.x = o.cx + Math.cos(a) * o.r;
  out.z = o.cz + Math.sin(a) * o.r;
  out.y = o.y + Math.sin(a * 0.37 + o.phase) * GULL.bobM;
  // the tangent of the circle, the way it is going round
  const s = Math.sign(o.w) || 1;
  out.yaw = Math.atan2(-Math.sin(a) * s, Math.cos(a) * s);
  out.bank = -s * 0.32;
  // a burst of beats for a third of each 6 s, a glide for the rest
  const cycle = ((t + o.phase * 3) % 6 + 6) % 6;
  out.flap = cycle < 2 ? Math.sin(cycle * Math.PI * 5) : 0.15;
  return out;
}
