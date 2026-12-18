/**
 * THE SANCTUARY'S GATE SIGN ON THE COAST (lane/sanctuary-finish; coastGate.ts says where and why). The sign is a label over the page,
 * pinned to the gate's spot by the Landing: each frame this projects the spot through the Coast's camera and tells the label where to
 * stand (CoastGateCard moves its element; no React render). Nothing is drawn on the Coast's canvas — no mesh, no texture: the Landing's
 * pieces already sit at the Coast's PLACE_DRAWS limit (coastGate.ts). Registered only when sanctuary.coastDoorOn and sanctuary.doorsOn
 * are on (0 registers nothing: no label, no card). CoastZoneMode calls mountCoastGate in load, coastGateFrame with its spot check and
 * disposeCoastGates in dispose: one line each.
 */

import { Matrix, Vector3, type Scene } from '@babylonjs/core';
import { terrainY } from '@/lib/adventure/coast/zoneLayout';
import { sanctuaryCoastDoorOn } from './door';
import { COAST_GATE_AT, COAST_GATE_SIGN_M, COAST_GATE_SIGN_Y, coastGateUi, nearCoastGate } from './coastGate';

const gates = new Map<Scene, Vector3>();
const out = new Vector3();
const HIDDEN = { show: false, x: 0, y: 0 } as const;

/** Register the gate in the Coast's scene (nothing with the switch off). Builds no mesh. */
export function mountCoastGate(scene: Scene): void {
  if (!sanctuaryCoastDoorOn() || gates.has(scene)) return;
  const [x, z] = COAST_GATE_AT;
  gates.set(scene, new Vector3(x, terrainY(x, z) + COAST_GATE_SIGN_Y, z));
}

/** With the Coast's spot check: is the player at the gate, and where the label stands (only where a gate was registered). */
export function coastGateFrame(scene: Scene, x: number, z: number): void {
  const at = gates.get(scene);
  coastGateUi.set(!!at && nearCoastGate(x, z));
  if (!at) return;
  const cam = scene.activeCamera, engine = scene.getEngine(), canvas = engine.getRenderingCanvas?.();
  if (Math.hypot(x - at.x, z - at.z) > COAST_GATE_SIGN_M || !cam || !canvas || !canvas.clientWidth) { coastGateUi.place(HIDDEN); return; }
  const w = engine.getRenderWidth(), h = engine.getRenderHeight();
  Vector3.ProjectToRef(at, Matrix.IdentityReadOnly, scene.getTransformMatrix(), cam.viewport.toGlobal(w, h), out);
  const cx = (out.x * canvas.clientWidth) / w, cy = (out.y * canvas.clientHeight) / h;
  const inView = out.z > 0 && out.z < 1 && cx > -40 && cx < canvas.clientWidth + 40 && cy > 0 && cy < canvas.clientHeight;
  coastGateUi.place(inView ? { show: true, x: cx, y: cy } : HIDDEN);
}

export function disposeCoastGates(): void {
  gates.clear();
  coastGateUi.set(false);
  coastGateUi.place(HIDDEN);
}

/** One Coast scene's zone closing (CoastZoneMode closes each scene with its own zone): drop that scene's gate; the label is
 *  hidden only when that zone was the page's current one, so an older scene closing late leaves a newer gate's label alone. */
export function closeCoastGate(scene: object, wasCurrent: boolean): void {
  gates.delete(scene as Scene);
  if (wasCurrent) { coastGateUi.set(false); coastGateUi.place(HIDDEN); }
}
