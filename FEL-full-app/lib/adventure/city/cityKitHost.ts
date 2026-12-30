/**
 * WAVE 8 (docs/PASS-LEDGER.md, loose ends of passes 10 and 15) — THE KIT'S HOST SEAM. A file of its own with no import from the
 * kit, so the kit (cityDressKit.ts) can say "I am mounted" without importing what rides on it.
 *
 *   offerKitHost   called by mountDressKit when the dressing kit mounts (so: only with a dressing switch on), withdrawn when it
 *                  is disposed. It hands over the scene, the parent, the tier, the door mix, where the player is, and how many
 *                  triangles the kit is drawing now.
 *   rideKitHost    something that wants to draw WITH the kit (the hype posters, cityHypeDress.ts) leaves a function here. It is
 *                  called when a host is there (now, or later when one is offered) and its answer is called when the host goes
 *                  or the rider lets go. With no host nothing is called: no kit, no rider.
 *   kitTrisLive    the triangles the mounted kit draws now (0 with no kit): the kit's cap is shared with whatever rides on it.
 *
 * With no rider (as shipped: `rep.hype` is 0) an offer sets one variable and nothing else happens.
 */
import type { Scene, TransformNode } from '@babylonjs/core';
import type { DoorsOn } from './cityDoors';

export interface KitHost {
  scene: Scene;
  parent: TransformNode | null;
  tier: string;
  doors: DoorsOn;
  /** Where the player is (absent: the kit's caller streams it by hand, and a rider that needs the player draws nothing). */
  at?: () => { x: number; z: number };
  /** The triangles the kit draws now (all three of its meshes). */
  tris: () => number;
}
export type KitRider = (host: KitHost) => (() => void) | void;

let host: KitHost | null = null;
const riders = new Map<KitRider, (() => void) | null>();

const mount = (r: KitRider): void => {
  if (!host) return;
  let off: (() => void) | void;
  try { off = r(host); } catch { off = undefined; }
  riders.set(r, off ?? null);
};
const unmount = (r: KitRider): void => {
  const off = riders.get(r);
  if (off) { try { off(); } catch { /* a rider's own trouble */ } }
  if (riders.has(r)) riders.set(r, null);
};

/** The kit is mounted. Returns the call that withdraws it (the kit's dispose). A second kit replaces the first. */
export function offerKitHost(h: KitHost): () => void {
  if (host) for (const r of riders.keys()) unmount(r);
  host = h;
  for (const r of riders.keys()) mount(r);
  return () => {
    if (host !== h) return;
    for (const r of riders.keys()) unmount(r);
    host = null;
  };
}

/** Ride the kit: `fn` runs while a kit is mounted. Returns the call that lets go. */
export function rideKitHost(fn: KitRider): () => void {
  riders.set(fn, null);
  mount(fn);
  return () => { unmount(fn); riders.delete(fn); };
}

export const kitHostNow = (): KitHost | null => host;
export function kitTrisLive(): number {
  if (!host) return 0;
  try { const n = host.tris(); return Number.isFinite(n) ? Math.max(0, n) : 0; } catch { return 0; }
}
/** For the tests: how many riders are waiting or riding. */
export const kitRiders = (): number => riders.size;
