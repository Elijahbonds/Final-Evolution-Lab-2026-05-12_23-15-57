/**
 * LANTERNSIDE, PHASE 7 — drawn: Stormside's six (near only) and the square's light fountain (lane/city-c7; cityStormside.ts and
 * cityRestore.ts say what).
 *
 *   stormside  ONE small vertex-colour mesh (no texture, no file), built only from the places on the pieces the near rings hold
 *              (lane/city-c5's sports rule: the phone's 5 × 5, rebuilt when the stream centre moves), so it is one draw where
 *              Stormside's places are near and none elsewhere. The far mesh holds none of it (its shared cap is full). Each place
 *              is drawn in its state (drained or restored) as read once per load; your play relights a place for the next load.
 *   rings      instances of Venice's `venice_ring`, one at a time: the nearest within STORM_RING_SHOW_M (C4a's close-ring rule).
 *   fountain   once Chapter 1 is done (§2.6, under `city.restore` with `world.lifeOn` or the preview), the fountain runs as light:
 *              a glowing basin and a column of light, ONE emissive mesh, drawn only while the square's piece is near. Dry, it adds
 *              nothing (the far mesh's basin turns to dry stone: cityView, the same triangles).
 * Hidden in Venice's park on a phone (city.phoneParkQuiet: Venice's frame exactly there), as every city mesh.
 */
import { Color3, InstancedMesh, Mesh, StandardMaterial, type Scene, type TransformNode } from '@babylonjs/core';
import { FOUNTAIN, cellKey, cityTiersAround, pieceAt, ringsFor, streamCentre, type CityCell } from './cityLayout';
import { Geo } from './cityView';
import { STORM_RING_SHOW_M, stormNearOf, stormPieceOf, type StormDoor } from './cityStormside';
import type { FountainState } from './cityRestore';

/** The near mesh's geometry for these places (pure apart from Babylon's colour maths; the test counts it). */
export function stormNearGeometry(doors: readonly StormDoor[]): Geo {
  const g = new Geo();
  for (const d of doors) {
    const n = stormNearOf(d);
    for (const p of n.patches) g.ground(p);
    for (const b of n.boxes) g.box(b);
  }
  return g;
}

/** The light fountain: a glowing basin over the water and a column of light with four jets round it. */
export function fountainLightGeometry(): Geo {
  const g = new Geo(), F = FOUNTAIN, r = F.r - 0.8;
  g.ground({ minX: F.x - r, maxX: F.x + r, minZ: F.z - r, maxZ: F.z + r, color: '#FFF1C4', y: 0.76 });
  g.box({ minX: F.x - 0.7, maxX: F.x + 0.7, minZ: F.z - 0.7, maxZ: F.z + 0.7, y0: 0.7, h: 6.5, wall: '#FFE9A8', roof: '#FFF6D8' });
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const x = F.x + dx * 3.4, z = F.z + dz * 3.4;
    g.box({ minX: x - 0.25, maxX: x + 0.25, minZ: z - 0.25, maxZ: z + 0.25, y0: 0.7, h: 2.6, wall: '#FFE2A0', roof: '#FFF6D8' });
  }
  return g;
}

/** The places on near pieces for a player at (x, z) on a tier (the view's rule; the budget test reads it too). */
export function stormNearAt(doors: readonly StormDoor[], x: number, z: number, tier: string): StormDoor[] {
  const tiers = cityTiersAround(x, z, ringsFor(tier));
  return doors.filter((d) => { const [k, r] = stormPieceOf(d); return (tiers.get(cellKey(k, r)) ?? 'far') !== 'far'; });
}
/** Is the square's fountain on a near piece for a player at (x, z)? */
export function fountainNearAt(x: number, z: number, tier: string): boolean {
  const c = pieceAt(FOUNTAIN.x, FOUNTAIN.z);
  return !!c && (cityTiersAround(x, z, ringsFor(tier)).get(cellKey(c[0], c[1])) ?? 'far') !== 'far';
}

/** The one ring shown for a player at (x, z): the nearest within STORM_RING_SHOW_M, else none. */
export function stormRingShown(doors: readonly StormDoor[], x: number, z: number): string | null {
  let best: string | null = null, bd = STORM_RING_SHOW_M;
  for (const d of doors) { const r = Math.hypot(d.ring[0] - x, d.ring[1] - z); if (r <= bd) { bd = r; best = d.id; } }
  return best;
}

export interface RestoreView {
  stream(x: number, z: number): void;
  /** The phone's quiet rule (Venice's park): false hides the meshes and the ring. */
  setOn(on: boolean): void;
  stats(): { places: number; tris: number; ring: string | null; fountain: boolean };
  dispose(): void;
}

export function mountRestoreView(scene: Scene, parent: TransformNode, o: { tier: string; streamOn: boolean; doors: readonly StormDoor[]; fountain: FountainState }): RestoreView {
  const mat = new StandardMaterial('city_restore_mat', scene);
  mat.specularColor = new Color3(0.04, 0.04, 0.04);
  let mesh: Mesh | null = null, near = '', tris = 0, count = 0, centre: CityCell | null = null, on = true, shown: string | null = null;
  const rings = new Map<string, InstancedMesh>();
  const master = scene.getMeshByName('venice_ring');
  if (master instanceof Mesh) for (const d of o.doors) {
    const i = master.createInstance(`venice_ring_${d.id}`); i.parent = parent; i.position.set(d.ring[0], 0.08, d.ring[1]); i.isPickable = false; i.setEnabled(false); rings.set(d.id, i);
  }
  // the light fountain: one emissive mesh, built once (it is small), shown only while the square's piece is near
  let lightMat: StandardMaterial | null = null, light: Mesh | null = null, lightNear = false;
  if (o.fountain === 'light') {
    lightMat = new StandardMaterial('city_fountain_light_mat', scene);
    lightMat.disableLighting = true; lightMat.emissiveColor = new Color3(1, 0.94, 0.74); lightMat.specularColor = Color3.Black();
    light = fountainLightGeometry().mesh('city_fountain_light', scene);
    light.parent = parent; light.isPickable = false; light.material = lightMat; light.freezeWorldMatrix(); light.doNotSyncBoundingInfo = true; light.setEnabled(false);
  }
  const build = (list: readonly StormDoor[]): void => {
    const key = list.map((d) => d.id).join(',');
    if (key === near) return;
    near = key;
    mesh?.dispose(); mesh = null; tris = 0; count = list.length;
    const g = stormNearGeometry(list);
    if (g.empty) return;
    const m = g.mesh('city_restore_near', scene);
    m.parent = parent; m.isPickable = false; m.material = mat; m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true; m.setEnabled(on);
    mesh = m; tris = g.idx.length / 3;
  };
  const showLight = (): void => { light?.setEnabled(on && lightNear); };
  return {
    stream(x, z) {
      const r = on ? stormRingShown(o.doors, x, z) : null;
      if (r !== shown) { if (shown) rings.get(shown)?.setEnabled(false); shown = r; if (r) rings.get(r)?.setEnabled(true); }
      if (!o.streamOn) { if (!centre) { centre = [0, 0]; build(o.doors); lightNear = true; showLight(); } return; }
      const c = streamCentre(centre, x, z);
      if (centre && c[0] === centre[0] && c[1] === centre[1]) return;
      centre = c;
      build(stormNearAt(o.doors, x, z, o.tier));
      lightNear = fountainNearAt(x, z, o.tier); showLight();
    },
    setOn(v) {
      if (v === on) return;
      on = v; mesh?.setEnabled(v); showLight();
      if (!v && shown) { rings.get(shown)?.setEnabled(false); shown = null; }
    },
    stats: () => ({ places: count, tris, ring: shown, fountain: !!light?.isEnabled() }),
    dispose() { for (const r of rings.values()) r.dispose(); mesh?.dispose(); light?.dispose(); mat.dispose(); lightMat?.dispose(); },
  };
}
