/**
 * LANTERNSIDE, PHASE 5 — the sports places' near mesh and rings (lane/city-c5; citySports.ts says what is drawn).
 *
 * The far city's ONE mesh is at its shared cap (4,492 of 4,500 triangles over C1 with every phase-4 switch on), so phase 5 adds
 * nothing to it but its doors on the arches' own boxes. Everything else is drawn here, into ONE small mesh of its own (vertex
 * colour, no texture, no file), built only from the places on the pieces the near rings hold (C3's near-only rule, per piece: the
 * phone's 5 × 5, rebuilt when the stream centre moves) — so it is one draw where sports places are near and none elsewhere — and
 * hidden in Venice's park on a phone (city.phoneParkQuiet: Venice's frame exactly there). Its gold rings are instances of Venice's
 * `venice_ring` and show one at a time: the nearest within SPORTS_RING_SHOW_M.
 */
import { Color3, InstancedMesh, Mesh, StandardMaterial, type Scene, type TransformNode } from '@babylonjs/core';
import { cellKey, cityTiersAround, ringsFor, streamCentre, type CityCell } from './cityLayout';
import { Geo } from './cityView';
import { SPORTS_RING_SHOW_M, sportsNearOf, sportsPieceOf, type SportsDoor } from './citySports';

/** The near mesh's geometry for these places (pure apart from Babylon's colour maths; the test counts it). */
export function sportsNearGeometry(doors: readonly SportsDoor[]): Geo {
  const g = new Geo();
  for (const d of doors) {
    const n = sportsNearOf(d);
    for (const p of n.patches) g.ground(p);
    for (const b of n.boxes) g.box(b);
  }
  return g;
}

/** The places on near pieces for a player at (x, z) on a tier (the view's rule; the budget test reads it too). */
export function sportsNearAt(doors: readonly SportsDoor[], x: number, z: number, tier: string): SportsDoor[] {
  const tiers = cityTiersAround(x, z, ringsFor(tier));
  return doors.filter((d) => { const [k, r] = sportsPieceOf(d); return (tiers.get(cellKey(k, r)) ?? 'far') !== 'far'; });
}

/** The one ring shown for a player at (x, z): the nearest within SPORTS_RING_SHOW_M, else none. */
export function sportsRingShown(doors: readonly SportsDoor[], x: number, z: number): string | null {
  let best: string | null = null, bd = SPORTS_RING_SHOW_M;
  for (const d of doors) { const r = Math.hypot(d.ring[0] - x, d.ring[1] - z); if (r <= bd) { bd = r; best = d.id; } }
  return best;
}

export interface SportsView {
  stream(x: number, z: number): void;
  /** The phone's quiet rule (Venice's park): false hides the mesh and the ring. */
  setOn(on: boolean): void;
  stats(): { places: number; tris: number; ring: string | null };
  dispose(): void;
}

export function mountSportsView(scene: Scene, parent: TransformNode, o: { tier: string; streamOn: boolean; doors: readonly SportsDoor[] }): SportsView {
  const mat = new StandardMaterial('city_sports_mat', scene);
  mat.specularColor = new Color3(0.04, 0.04, 0.04);
  let mesh: Mesh | null = null, near = '', tris = 0, count = 0, centre: CityCell | null = null, on = true, shown: string | null = null;
  const rings = new Map<string, InstancedMesh>();
  const master = scene.getMeshByName('venice_ring');
  if (master instanceof Mesh) for (const d of o.doors) {
    const i = master.createInstance(`venice_ring_${d.id}`); i.parent = parent; i.position.set(d.ring[0], 0.08, d.ring[1]); i.isPickable = false; i.setEnabled(false); rings.set(d.id, i);
  }
  const build = (list: readonly SportsDoor[]): void => {
    const key = list.map((d) => d.id).join(',');
    if (key === near) return;
    near = key;
    mesh?.dispose(); mesh = null; tris = 0; count = list.length;
    const g = sportsNearGeometry(list);
    if (g.empty) return;
    const m = g.mesh('city_sports_near', scene);
    m.parent = parent; m.isPickable = false; m.material = mat; m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true; m.setEnabled(on);
    mesh = m; tris = g.idx.length / 3;
  };
  return {
    stream(x, z) {
      const r = on ? sportsRingShown(o.doors, x, z) : null;
      if (r !== shown) { if (shown) rings.get(shown)?.setEnabled(false); shown = r; if (r) rings.get(r)?.setEnabled(true); }
      if (!o.streamOn) { if (!centre) { centre = [0, 0]; build(o.doors); } return; }
      const c = streamCentre(centre, x, z);
      if (centre && c[0] === centre[0] && c[1] === centre[1]) return;
      centre = c;
      build(sportsNearAt(o.doors, x, z, o.tier));
    },
    setOn(v) {
      if (v === on) return;
      on = v; mesh?.setEnabled(v);
      if (!v && shown) { rings.get(shown)?.setEnabled(false); shown = null; }
    },
    stats: () => ({ places: count, tris, ring: shown }),
    dispose() { for (const r of rings.values()) r.dispose(); mesh?.dispose(); mat.dispose(); },
  };
}
