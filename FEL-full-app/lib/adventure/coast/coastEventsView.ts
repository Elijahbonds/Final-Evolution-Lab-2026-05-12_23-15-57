/**
 * QUALITY PASS 25 — the Coast's activities in the scene (coastEvents.ts is the data and the machine; this is the Babylon side).
 *
 * With `coast.events` 0 (as shipped) `mountCoastEvents` registers nothing: no mesh, no storage read, no prompt, and the two
 * other calls find nothing to do. With it on: ONE marker (a thin flat unlit ring, 20 segments, no texture: one draw, built the first
 * time something is on offer) that stands on the ground at the offer or at the step to do, and one prompt written to
 * coastEventsUi for the page. The machine is asked ten times a second, not every frame.
 *
 * PHONE COST, counted not measured: +1 draw and +1 mesh while a marker is in range (the place guard's count is 83 of 87 draws,
 * scripts/coast-zone-budget-tests.ts; the measured row is 136 of 164). The marker is a stand-in shape, not final art.
 * Wave 8: the place guard counts it (COAST_EVENTS_ADDS below): with the switch on the worst piece is 84 of 87 draws.
 *
 * CoastZoneMode calls mountCoastEvents in load, coastEventsFrame in update and closeCoastEvents when a scene's zone closes:
 * one line each (the Sanctuary gate sign's pattern, lib/sanctuary/coastGateView.ts).
 */

import { Color3, Mesh, StandardMaterial, VertexData, type Scene } from '@babylonjs/core';
import { coastDayOf, coastPartOf } from './coastGround';
import { surfaceY } from './zoneLayout';
import {
  COAST_EVENT_MARKER_M, CoastEvents, coastEventsOn, coastEventsUi, coastPromptFor, openCoastEventsDevice, type CoastEventsDevice,
} from './coastEvents';

/** assumption: the marker's size, height over the ground, turn speed and colours (unseen). */
export const COAST_MARKER = { diameter: 2.4, thickness: 0.18, upM: 0.35, spin: 1.2, helping: '#FACC15', showing: '#7DD3FC' } as const;
export const COAST_EVENTS_ASK_EVERY_S = 0.1;
/** Wave 8: what the marker costs a frame while it is up, as code the place guard reads (scripts/coast-zone-budget-tests.ts
 *  `eventsCost`): one mesh, one draw, one unlit material, no texture, and the ring's own segments (its triangles are counted
 *  from the same builder with this number). Nothing else of the activities is drawn. */
export const COAST_MARKER_TESSELLATION = 20;
export const COAST_EVENTS_ADDS = { draws: 1, meshes: 1, materials: 1, textures: 0 } as const;

/** The marker's geometry: a flat annulus on the XZ plane, facing up, with the old torus's inner and outer radii.
 *  One shared builder for the view and the place guard (scripts/coast-zone-budget-tests.ts eventsCost()). */
export function coastEventMarkerVertexData(): VertexData {
  const positions: number[] = [], normals: number[] = [], indices: number[] = [];
  const inner = (COAST_MARKER.diameter - COAST_MARKER.thickness) / 2;
  const outer = (COAST_MARKER.diameter + COAST_MARKER.thickness) / 2;
  for (let i = 0; i < COAST_MARKER_TESSELLATION; i++) {
    const a = (i / COAST_MARKER_TESSELLATION) * Math.PI * 2;
    for (const r of [inner, outer]) {
      positions.push(Math.cos(a) * r, 0, Math.sin(a) * r);
      normals.push(0, 1, 0);
    }
    const i0 = i * 2, o0 = i0 + 1;
    const i1 = ((i + 1) % COAST_MARKER_TESSELLATION) * 2, o1 = i1 + 1;
    // Babylon's winding for an upward face (as CreateGround): clockwise seen from above
    indices.push(i0, o0, i1, o0, o1, i1);
  }
  const data = new VertexData();
  data.positions = positions; data.normals = normals; data.indices = indices;
  return data;
}

export interface CoastEventsPlayer { pos: { x: number; z: number }; grounded?: boolean }
interface Mounted {
  machine: CoastEvents; device: CoastEventsDevice; player: () => CoastEventsPlayer | null | undefined;
  mesh: Mesh | null; mat: StandardMaterial | null; sec: number; spin: number;
}
const mounts = new Map<Scene, Mounted>();

/** Register the activities in the Coast's scene (nothing with the switch off). Reads this device's copy once. */
export function mountCoastEvents(scene: Scene, player: () => CoastEventsPlayer | null | undefined): void {
  if (!coastEventsOn() || mounts.has(scene)) return;
  const device = openCoastEventsDevice();
  mounts.set(scene, { machine: new CoastEvents(device.read()), device, player, mesh: null, mat: null, sec: COAST_EVENTS_ASK_EVERY_S, spin: 0 });
}

/** Each frame (only where the activities were registered). `current` false = an older scene: it draws but leaves the page alone. */
export function coastEventsFrame(scene: Scene, dt: number, current = true): void {
  const m = mounts.get(scene);
  if (!m) return;
  m.spin += dt * COAST_MARKER.spin;
  if (m.mesh?.isEnabled()) m.mesh.rotation.y = m.spin;
  m.sec += dt;
  if (m.sec < COAST_EVENTS_ASK_EVERY_S) return;
  const step = m.sec; m.sec = 0;
  const me = m.player();
  if (!me) return;
  const now = new Date();
  const world = { day: coastDayOf(now), part: coastPartOf(typeof window !== 'undefined' ? window.location.search : '', now) };
  m.machine.step({ ...world, dt: step, x: me.pos.x, z: me.pos.z, grounded: me.grounded ?? true });
  if (m.machine.takeDirty()) m.device.write(m.machine.state());
  const v = m.machine.view(world);
  if (current) coastEventsUi.set(coastPromptFor(v, me.pos.x, me.pos.z));
  const show = !!v.target && !!v.def && Math.hypot(me.pos.x - v.target.x, me.pos.z - v.target.z) <= COAST_EVENT_MARKER_M;
  if (!show || !v.target || !v.def) { m.mesh?.setEnabled(false); return; }
  if (!m.mesh) {
    m.mesh = new Mesh('coast_event_marker', scene);
    coastEventMarkerVertexData().applyToMesh(m.mesh);
    m.mat = new StandardMaterial('coast_event_marker_mat', scene);
    m.mat.disableLighting = true;
    m.mesh.material = m.mat; m.mesh.isPickable = false; m.mesh.receiveShadows = false;
  }
  if (m.mat) m.mat.emissiveColor = Color3.FromHexString(v.def.kind === 'showing' ? COAST_MARKER.showing : COAST_MARKER.helping);
  // on the ground, or on the water's surface over the shallows (a ring under water would not be seen)
  m.mesh.position.set(v.target.x, Math.max(0, surfaceY(v.target.x, v.target.z)) + COAST_MARKER.upM, v.target.z);
  m.mesh.setEnabled(true);
}

/** One Coast scene's zone closing: its marker goes with it; the prompt is cleared only when that zone was the page's current one. */
export function closeCoastEvents(scene: object, wasCurrent: boolean): void {
  const m = mounts.get(scene as Scene);
  if (m) { m.mesh?.dispose(); m.mat?.dispose(); mounts.delete(scene as Scene); }
  if (wasCurrent) coastEventsUi.set(null);
}

/** For the tests: how many scenes have the activities registered. */
export const coastEventsMounted = (): number => mounts.size;
