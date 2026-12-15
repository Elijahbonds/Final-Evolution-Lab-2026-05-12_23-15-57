/**
 * VENICE'S LOCALS (lane/env-venice, 2026-12-05; art plan phase 7, "walkers, cyclists, players on far courts"; knob `art.veniceLocals`,
 * group "Art · Venice"; 0 = nobody added).
 *
 * The hub's life before this lane: gulls, watchers at the run, the shootaround and one jogger on the bike path (hubLife, courtLife).
 * This adds the beach's own traffic, DESKTOP AND TV ONLY (a phone's row has no draws for a body: courtLife measured one shooter over it):
 *   strollers   two people walking the wet sand at the water's edge, up the beach and back, at an easy 1.3 m/s;
 *   a cyclist   a beach cruiser on the bike path, the rider in the shipped bike-rider pose ('prop_bike_rider', the Dunk's prop rider),
 *               rolling at 5 m/s the other way from the jogger, the wheels turning;
 *   a skater    on the east boardwalk, in the shipped skate-rider pose ('prop_skate_rider') on a deck, gliding at 4 m/s.
 * Every one of them moves OUTSIDE the hub's walkable rectangle or along the bike path the jogger already uses (no collider anywhere,
 * as the jogger), on the shipped NPC path (CharacterPipeline.spawnNpc: the body merge, the shared animator), tinted apart. No clip is
 * new: 'walk' is a core clip, the two rider poses are core (clipScope: no sport prefix). The bike and the deck are code-built (no file).
 */

import { Color3, Mesh, MeshBuilder, PBRMaterial, TransformNode, Vector3, type Scene } from '@babylonjs/core';
import { CharacterPipeline } from '@/lib/babylon/core/characterPipeline';
import type { SpawnedCharacter } from '@/lib/babylon/core/CharacterLibrary';
import { neverBindPose } from '@/lib/babylon/anim/importSanitizer';
import { DUNK_CONFIG } from '@/lib/babylon/modes/modeConfigs';
import { v1Area } from './hubWorld';
import { joggerPath } from './courtLife';

/** Speeds (m/s) and where each one goes. [TUNE] new: look numbers, not feel. */
export const LOCALS = Object.freeze({ strollMps: 1.3, cycleMps: 5.0, skateMps: 4.0, strollX: -141.5, skateDx: 7 });

export interface Lane { x: number; z0: number; z1: number; mps: number }
/** Pure: each local's lane (x fixed, back and forth in z). */
export function localLanes(): { strollers: Lane[]; cyclist: Lane; skater: Lane } {
  const a = v1Area(), jog = joggerPath();
  return {
    strollers: [
      { x: LOCALS.strollX, z0: a.minZ - 30, z1: a.maxZ + 30, mps: LOCALS.strollMps },
      { x: LOCALS.strollX + 1.1, z0: a.minZ - 30, z1: a.maxZ + 30, mps: LOCALS.strollMps * 0.92 },
    ],
    cyclist: { x: jog.x + 1.6, z0: jog.z0, z1: jog.z1, mps: LOCALS.cycleMps },
    skater: { x: a.maxX + LOCALS.skateDx, z0: a.minZ + 4, z1: a.maxZ - 4, mps: LOCALS.skateMps },
  };
}

/** Pure: a back-and-forth walk along a lane at time t: the z and the heading (+1 toward z1, −1 back). `phase` in [0, 1). */
export function laneAt(l: Lane, t: number, phase: number): { z: number; dir: 1 | -1 } {
  const len = Math.abs(l.z1 - l.z0), period = (2 * len) / Math.max(0.1, l.mps);
  const u = ((t / period + phase) % 1 + 1) % 1, s = u * 2;
  return s < 1 ? { z: l.z0 + (l.z1 - l.z0) * s, dir: l.z1 >= l.z0 ? 1 : -1 } : { z: l.z1 - (l.z1 - l.z0) * (s - 1), dir: l.z1 >= l.z0 ? -1 : 1 };
}

const mat = (scene: Scene, name: string, hex: string): PBRMaterial => { const m = new PBRMaterial(name, scene); m.albedoColor = Color3.FromHexString(hex).toLinearSpace(); m.metallic = 0; m.roughness = 0.6; return m; };

/** A code-built beach cruiser (its wheels as their own meshes, so they turn). Rolls along +z. */
function buildCruiser(scene: Scene, root: TransformNode): Mesh[] {
  const frame = mat(scene, 'venice_local_bike', '#2BB3A6'), rubber = mat(scene, 'venice_local_tyre', '#23262B');
  const wheels: Mesh[] = [];
  for (const z of [-0.52, 0.52]) {
    const w = MeshBuilder.CreateTorus('venice_local_wheel', { diameter: 0.68, thickness: 0.06, tessellation: 18 }, scene);
    w.material = rubber; w.parent = root; w.position.set(0, 0.34, z); w.rotation.z = Math.PI / 2; w.isPickable = false;
    const spoke = MeshBuilder.CreateBox('venice_local_spoke', { width: 0.02, height: 0.6, depth: 0.02 }, scene);
    spoke.material = rubber; spoke.parent = w; spoke.isPickable = false;
    wheels.push(w);
  }
  const bar = (len: number, y: number, z: number, tilt: number) => { const b = MeshBuilder.CreateBox('venice_local_tube', { width: 0.05, height: 0.05, depth: len }, scene); b.material = frame; b.parent = root; b.position.set(0, y, z); b.rotation.x = tilt; b.isPickable = false; };
  bar(0.86, 0.52, 0.1, 0.5); bar(0.62, 0.8, -0.06, 0.16); bar(0.46, 0.72, -0.34, -0.22); bar(0.6, 0.62, 0.42, -0.22);
  const bars = MeshBuilder.CreateBox('venice_local_bars', { width: 0.62, height: 0.04, depth: 0.04 }, scene); bars.material = frame; bars.parent = root; bars.position.set(0, 1.02, 0.3); bars.isPickable = false;
  const seat = MeshBuilder.CreateBox('venice_local_seat', { width: 0.16, height: 0.06, depth: 0.28 }, scene); seat.material = rubber; seat.parent = root; seat.position.set(0, 0.92, -0.46); seat.isPickable = false;
  return wheels;
}

function buildDeck(scene: Scene, root: TransformNode): void {
  const deck = MeshBuilder.CreateBox('venice_local_deck', { width: 0.22, height: 0.03, depth: 0.82 }, scene);
  deck.material = mat(scene, 'venice_local_deckmat', '#C9573C'); deck.parent = root; deck.position.set(0, 0.075, 0); deck.isPickable = false;
  for (const z of [-0.28, 0.28]) for (const x of [-0.08, 0.08]) {
    const w = MeshBuilder.CreateCylinder('venice_local_skwheel', { diameter: 0.06, height: 0.04, tessellation: 8 }, scene);
    w.material = deck.material; w.parent = root; w.position.set(x, 0.03, z); w.rotation.z = Math.PI / 2; w.isPickable = false;
  }
}

export interface VeniceLocals { root: TransformNode; ready: Promise<number>; update(dt: number): void; setEnabled(on: boolean): void; dispose(): void }

export function mountVeniceLocals(scene: Scene, parent: TransformNode | null): VeniceLocals {
  const root = new TransformNode('venice_art_locals', scene);
  root.parent = parent;
  const lanes = localLanes();
  const bodies: SpawnedCharacter[] = [];
  type Mover = { node: TransformNode; lane: Lane; phase: number; wheels?: Mesh[] };
  const movers: Mover[] = [];
  let disposed = false;
  const spawn = async (tint: string, clip: string, at: Vector3): Promise<SpawnedCharacter | null> => {
    const b = await CharacterPipeline.spawnNpc(scene, DUNK_CONFIG.heroUrl, { position: at, yawRad: 0, tint, startClip: clip, modeId: 'venice_hub' });
    if (disposed || scene.isDisposed) { b.dispose(); return null; }
    if (clip !== 'walk') neverBindPose(b.animator, clip);
    b.animator.play(clip, { loop: true, fadeSec: 0 });
    bodies.push(b);
    return b;
  };
  const jobs: Promise<unknown>[] = [];
  lanes.strollers.forEach((l, i) => {
    const node = new TransformNode(`venice_local_stroll_${i}`, scene); node.parent = root;
    movers.push({ node, lane: l, phase: 0.18 + i * 0.03 });
    jobs.push(spawn(i ? '#E07A9A' : '#F2B134', 'walk', Vector3.Zero()).then((b) => { if (b) { b.root.parent = node; b.root.position.set(0, 0, 0); } }));
  });
  {
    const node = new TransformNode('venice_local_cyclist', scene); node.parent = root;
    const bike = new TransformNode('venice_local_bike', scene); bike.parent = node;
    const wheels = buildCruiser(scene, bike);
    movers.push({ node, lane: lanes.cyclist, phase: 0.62, wheels });
    jobs.push(spawn('#457B9D', 'prop_bike_rider', Vector3.Zero()).then((b) => { if (b) { b.root.parent = node; b.root.position.set(0, 0.26, 0); } }));
  }
  {
    const node = new TransformNode('venice_local_skater', scene); node.parent = root;
    buildDeck(scene, node);
    movers.push({ node, lane: lanes.skater, phase: 0.35 });
    jobs.push(spawn('#3FB59A', 'prop_skate_rider', Vector3.Zero()).then((b) => { if (b) { b.root.parent = node; b.root.position.set(0, 0.08, 0); } }));
  }
  let t = 0;
  const place = (): void => {
    for (const m of movers) {
      const s = laneAt(m.lane, t, m.phase);
      m.node.position.set(m.lane.x, 0, s.z);
      m.node.rotation.y = s.dir > 0 ? 0 : Math.PI;
    }
  };
  place();
  return {
    root,
    ready: Promise.allSettled(jobs).then(() => bodies.length),
    update(dt) {
      t += Math.max(0, Math.min(0.1, dt));
      place();
      for (const m of movers) if (m.wheels) for (const w of m.wheels) w.rotation.x += (m.lane.mps / 0.34) * Math.min(0.1, dt);
    },
    setEnabled(on) { root.setEnabled(on); },
    dispose() { disposed = true; for (const b of bodies) b.dispose(); root.dispose(false, true); },
  };
}
