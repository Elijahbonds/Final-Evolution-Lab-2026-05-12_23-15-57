/**
 * VENICE FROM THE CITY, PIECE BY PIECE (lane/city-cull, 2026-12-16; city-c4a's and city-c4b's finding: the `city` phone row read over
 * on Soundcheck Row and beside the Nexus campus, on the frames facing west). Knob `city.veniceCull` (group "City · shell"); 0 = today.
 *
 * WHY. Venice streams as one scene (CityMode: its hub's root is hidden past VENICE_HIDE_M = 360 m from its park and shown again inside
 * VENICE_SHOW_M = 320 m, city-shell's tuned numbers, unchanged here). Soundcheck Row's west end is ~285–306 m from the park, so the whole
 * of Venice was drawn there: the four hoops (78 k vertices each), the court paint, the rings, the pier, the kit, the watchers — about
 * 30 draws and 34–40 active meshes on a sideways phone frame facing west, which took the frame over the row (77 / 56 at the stop,
 * 68–69 / 57–58 beside Groove Academy, 72 / 60 beside the campus, against 76 / 56).
 *
 * WHAT. City-shell chose 360 m because through Venice's haze a thing that far is ~98 % haze colour (EXP2 at the shipped density
 * 0.0055: exp(−(0.0055 × 360)²) = 2 % of its own colour left). This applies that same distance PER PIECE, from the camera, instead
 * of to the whole of Venice from the player: from the city, a piece of Venice whose nearest point is past VENICE_HIDE_M from the camera
 * is moved to a layer no camera draws (the thin-LOD batches' hidden layer, as lane/adv-phone's far hub does: no setEnabled, so the
 * phone's cached shadow map is not re-baked, and nothing Venice's own code toggles is touched); it is drawn again once its nearest point
 * is VENICE_CULL_HYST_M inside that distance. What stays at Soundcheck is what is nearer than that: the sand, the park slab, the bike
 * path, the sea, the planter islands, the fences, posts and benches (merged meshes that reach toward you), the story gate.
 *
 * NEVER IN THE PARK. While the player is inside Venice's park nothing is hidden (Venice inside the city is Venice's frame exactly,
 * city.phoneParkQuiet's rule), and `/play/venice` never runs this (CityMode only). Venice's palms are left alone: their thin-LOD batches
 * own their layer (scene/thinLodBatch).
 */

import type { AbstractMesh, Mesh, Scene, TransformNode } from '@babylonjs/core';
import { THIN_HIDE_MASK } from '@/lib/babylon/scene/thinLodBatch';
import { feel } from '@/lib/feel-panel/feel';

/** city.veniceCull: 1 = from the city, Venice's pieces past the hide distance from the camera are not drawn; 0 = the whole of Venice
 *  while its root is shown (today). Measured inside the `city` row at every place with it on (docs/FEEL-PANEL.md "city-cull"). */
export const CITY_VENICE_CULL = 1;
export const cityVeniceCullOn = (): boolean => feel('city.veniceCull', CITY_VENICE_CULL) >= 0.5;
/** A hidden piece is drawn again once its nearest point is this far inside the hide distance (m). New number, this lane: at 352 m the
 *  haze leaves 2.4 % of its colour, so the swap is never seen; it keeps a piece on the line from swapping every step. */
export const VENICE_CULL_HYST_M = 8;
/** The cull re-reads the camera this often (frames) when the camera has not moved VENICE_CULL_MOVE_M; a fast travel re-reads at once. */
export const VENICE_CULL_EVERY = 10;
export const VENICE_CULL_MOVE_M = 4;

/** Pure: the piece is hidden after this look (hysteresis: a hidden one waits until it is `hyst` inside). */
export function veniceCulled(nearM: number, hideM: number, wasHidden: boolean, hyst = VENICE_CULL_HYST_M): boolean {
  return wasHidden ? nearM > hideM - hyst : nearM > hideM;
}

/** Pure: the cull may touch this mesh — Venice's own (under its hub's root) or its watchers (the crowd is not parented to the root),
 *  never a palm or a thin-LOD batch (those own their layer). */
export function veniceCullable(name: string, underRoot: boolean): boolean {
  if (/palm|^__felThin_/i.test(name)) return false;
  return underRoot || /^__crowd_venice/.test(name);
}

/** Pure: the nearest distance on the ground from (cx, cz) to any of the spheres (centres as x, z pairs, one radius). */
export function nearestXZ(cx: number, cz: number, centres: ArrayLike<number>, r: number): number {
  let best = Infinity;
  for (let i = 0; i + 1 < centres.length; i += 2) best = Math.min(best, Math.hypot(centres[i] - cx, centres[i + 1] - cz) - r);
  return best;
}

export interface VeniceCull {
  /** Every frame from the city: the camera on the ground, and whether the cull applies (false = the player is in Venice's park). */
  frame(camX: number, camZ: number, on: boolean): void;
  /** The probe's readout: Venice's pieces seen, and how many are hidden now. */
  stats(): { pieces: number; hidden: number; looks: number };
  dispose(): void;
}

/** Mount the cull for Venice's hub root. Restores every piece it hid when off or disposed. */
export function mountVeniceCull(scene: Scene, root: TransformNode, hideM: number): VeniceCull {
  const mine = new Map<AbstractMesh, number>();   // hidden by this cull → the layer it had
  let list: AbstractMesh[] = [], seen = -1, frames = 0, looks = 0, lastX = NaN, lastZ = NaN;
  const under = (m: AbstractMesh): boolean => { for (let p = m.parent; p; p = p.parent) if (p === root) return true; return false; };
  const rescan = (): void => { list = scene.meshes.filter((m) => veniceCullable(m.name, under(m))); seen = scene.meshes.length; };
  const hide = (m: AbstractMesh): void => {
    if (mine.has(m) || m.layerMask === THIN_HIDE_MASK) return;   // already off (a thin-LOD batch's copy): not this cull's
    mine.set(m, m.layerMask); m.layerMask = THIN_HIDE_MASK;
  };
  const show = (m: AbstractMesh): void => {
    const k = mine.get(m);
    if (k === undefined) return;
    mine.delete(m);
    if (!m.isDisposed() && m.layerMask === THIN_HIDE_MASK) m.layerMask = k;
  };
  const xz: number[] = [];
  const near = (m: AbstractMesh, cx: number, cz: number): number => {
    const s = m.getBoundingInfo().boundingSphere;
    const thin = (m as Mesh).thinInstanceCount ?? 0;
    if (!(thin > 0)) return Math.hypot(s.centerWorld.x - cx, s.centerWorld.z - cz) - s.radiusWorld;
    // thin instances: each copy's place (a batch's bounds may be its one shape at the origin), with the bounds' radius (conservative).
    // The copies' matrices as drawn (the instance buffer's data; Babylon's own list of them is cached once and needs the GPU buffer)
    const store = (m as unknown as { _thinInstanceDataStorage?: { matrixData?: Float32Array | null; instancesCount?: number } })._thinInstanceDataStorage;
    const data = store?.matrixData, w = m.getWorldMatrix().m;
    if (!data || !(store!.instancesCount! > 0)) return Math.hypot(s.centerWorld.x - cx, s.centerWorld.z - cz) - s.radiusWorld;
    xz.length = 0;
    for (let i = 0; i < store!.instancesCount!; i++) {
      const lx = data[i * 16 + 12], ly = data[i * 16 + 13], lz = data[i * 16 + 14];
      xz.push(lx * w[0] + ly * w[4] + lz * w[8] + w[12], lx * w[2] + ly * w[6] + lz * w[10] + w[14]);
    }
    return nearestXZ(cx, cz, xz, s.radiusWorld);
  };
  return {
    frame(camX, camZ, on) {
      if (!on) { if (mine.size) for (const m of [...mine.keys()]) show(m); lastX = NaN; return; }
      const moved = !(Math.hypot(camX - lastX, camZ - lastZ) < VENICE_CULL_MOVE_M);
      if (!moved && ++frames % VENICE_CULL_EVERY !== 0) return;
      lastX = camX; lastZ = camZ; looks++;
      if (scene.meshes.length !== seen || looks % 30 === 0) rescan();   // the deferred dressing, the life and the watchers land later
      for (const m of list) {
        if (m.isDisposed()) { mine.delete(m); continue; }
        if (veniceCulled(near(m, camX, camZ), hideM, mine.has(m))) hide(m); else show(m);
      }
    },
    stats: () => ({ pieces: list.length, hidden: mine.size, looks }),
    dispose() { for (const m of [...mine.keys()]) show(m); list = []; },
  };
}
