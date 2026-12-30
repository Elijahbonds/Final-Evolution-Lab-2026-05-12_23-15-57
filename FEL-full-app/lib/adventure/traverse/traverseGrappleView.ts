/**
 * THE GRAPPLE'S LINE, DRAWN (quality wave 17; the grapple is traverseGrapple.ts, wave 14, which shipped with "NO LINE IS DRAWN:
 * the body is pulled by nothing the eye can see"). This is the Babylon side: ONE thin unlit box from the player's chest to the lip
 * it is being pulled to, shown only for the pull, hidden the rest of the time. One mesh, one material, no texture; one draw while a
 * grapple is on and none otherwise. A stand-in line, not art: no hook, no hand pose, no sag.
 *
 * The hub's mode calls mountGrappleLine after it has bound the kit's view, grappleLineFrame once a frame and closeGrappleLine when
 * the hub closes: one line each (the Coast activities' pattern, coastEventsView.ts). With traverse.grapple 0 (as shipped) the mount
 * registers nothing: no mesh, no material.
 */

import { Color3, MeshBuilder, Quaternion, StandardMaterial, Vector3, type Mesh, type Scene } from '@babylonjs/core';
import type { GrappleState } from './traverseGrapple';

/** assumption (unseen): the line's thickness (m), its colour, and where on the body it leaves from (m above the feet). */
export const GRAPPLE_LINE = { thicknessM: 0.035, color: '#E5E7EB', chestM: 1.25 } as const;

/** What the view reads: the kit's grapple state and the player's feet. */
export interface GrappleLineSource {
  grapple: () => Readonly<GrappleState> | null | undefined;
  feet: () => { x: number; y: number; z: number };
}

interface Mounted { scene: Scene; src: GrappleLineSource; mesh: Mesh | null; mat: StandardMaterial | null }
const mounts = new WeakMap<object, Mounted>();
let count = 0;

/** The line's two ends for a grapple in its pull, or null when no line is drawn (not on one, or stepping over the edge). Pure. */
export function grappleLineEnds(s: Readonly<GrappleState> | null | undefined, feet: { x: number; y: number; z: number }): { from: [number, number, number]; to: [number, number, number]; length: number } | null {
  if (!s || !s.on || s.t >= s.pullSec) return null;
  const from: [number, number, number] = [feet.x, feet.y + GRAPPLE_LINE.chestM, feet.z], to: [number, number, number] = [s.lipX, s.lipY, s.lipZ];
  const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  return length > 0.05 ? { from, to, length } : null;
}

/** Register the line for a host (the key the mode already holds). Nothing when `on` is false (traverse.grapple 0). */
export function mountGrappleLine(key: object, scene: Scene, src: GrappleLineSource, on: boolean): void {
  if (!on || mounts.has(key)) return;
  mounts.set(key, { scene, src, mesh: null, mat: null });
  count++;
}

const Z = new Vector3(0, 0, 1), dir = new Vector3(), q = new Quaternion();

/** Once a frame, after the body is placed. Builds the mesh the first time a line is wanted. */
export function grappleLineFrame(key: object): void {
  const m = mounts.get(key);
  if (!m) return;
  const ends = grappleLineEnds(m.src.grapple(), m.src.feet());
  if (!ends) { m.mesh?.setEnabled(false); return; }
  if (!m.mesh) {
    m.mesh = MeshBuilder.CreateBox('traverse_grapple_line', { size: 1 }, m.scene);
    m.mat = new StandardMaterial('traverse_grapple_line_mat', m.scene);
    m.mat.disableLighting = true; m.mat.emissiveColor = Color3.FromHexString(GRAPPLE_LINE.color);
    m.mesh.material = m.mat; m.mesh.isPickable = false; m.mesh.receiveShadows = false;
    m.mesh.rotationQuaternion = new Quaternion();
  }
  const { from, to, length } = ends;
  m.mesh.position.set((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
  m.mesh.scaling.set(GRAPPLE_LINE.thicknessM, GRAPPLE_LINE.thicknessM, length);
  dir.set((to[0] - from[0]) / length, (to[1] - from[1]) / length, (to[2] - from[2]) / length);
  Quaternion.FromUnitVectorsToRef(Z, dir, q);
  m.mesh.rotationQuaternion!.copyFrom(q);
  m.mesh.setEnabled(true);
}

/** The hub closing: the line goes with it. Safe when none was mounted. */
export function closeGrappleLine(key: object): void {
  const m = mounts.get(key);
  if (!m) return;
  m.mesh?.dispose(); m.mat?.dispose();
  mounts.delete(key);
  count--;
}

/** For the tests: how many hosts have a line registered. */
export const grappleLinesMounted = (): number => count;
