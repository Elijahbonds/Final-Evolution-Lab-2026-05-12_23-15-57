/**
 * LANTERNSIDE, PHASE 9 "LIFE II" — the racks, the ride and the three errand places, drawn (lane/city-c9; the rules are
 * cityVehicles.ts, the places cityErrands.ts).
 *
 *   near mesh  ONE small mesh (vertex colour, no texture, no file) of the bike racks and the errand places on the pieces the near
 *              rings hold (C3's near-only rule): one draw where any is near, none elsewhere. Nothing goes in the far mesh (its cap).
 *   rings      instances of Venice's `venice_ring` (no draw of their own), one at a time: the nearest within RING_SHOW_M.
 *   the ride   the bike or the board under the player: ONE small mesh (whichever is ridden; none when walking), the rider's pose
 *              (the clip library's seated bike pose `prop_bike_rider`, the board's `board_ride_idle`), and the pace for movement's
 *              `rideTopOf` (cityVehicles.rideTop). Getting off hands the pose back to the movement view's own clip.
 */

import { Color3, Mesh, StandardMaterial, type InstancedMesh, type Scene, type TransformNode } from '@babylonjs/core';
import { cellKey, cityTiersAround, ringsFor, streamCentre, type CityCell } from './cityLayout';
import { Geo } from './cityView';
import { rackPieceOf, rideTop, rideUi, mayRide, RACK_RING_R, type BikeRack, type Ride, type RideHere } from './cityVehicles';
import { errandBoxes, errandPieceOf, ERRAND_RING_R, type ErrandPlace } from './cityErrands';
import type { Building } from './cityBlocks';
import { rampRun, type TravelPiece } from '@/lib/adventure/travel/templates';   // lane/travel: the kickers, in the racks' own near mesh

/** A ring shows while it is the nearest within this many metres. [TUNE] */
export const RING_SHOW_M = 10;

/** A rack's near boxes: a low rail and three parked bikes (vertex colour). */
export function rackBoxes(r: BikeRack): Building[] {
  const out: Building[] = [];
  const b = (id: string, x0: number, x1: number, z0: number, z1: number, y0: number, h: number, c: string): Building =>
    ({ id, minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1), y0, h, wall: c, roof: c, windows: false, open: true });
  const L = 1.8;
  if (r.alongX) {
    out.push(b(`${r.id}.rail`, r.x - L, r.x + L, r.z - 0.04, r.z + 0.04, 0.55, 0.62, '#9AA0A8'));
    for (const s of [-L, L]) out.push(b(`${r.id}.leg${s}`, r.x + s - 0.04, r.x + s + 0.04, r.z - 0.04, r.z + 0.04, 0, 0.62, '#9AA0A8'));
    for (const [i, dx] of [-1.1, 0, 1.1].entries()) {
      const c = ['#2E7D9A', '#E0B24A', '#C8453A'][i];
      out.push(b(`${r.id}.bike${i}.w`, r.x + dx - 0.03, r.x + dx + 0.03, r.z - 0.9, r.z + 0.9, 0, 0.62, '#1E1F22'));
      out.push(b(`${r.id}.bike${i}.f`, r.x + dx - 0.05, r.x + dx + 0.05, r.z - 0.55, r.z + 0.55, 0.6, 0.72, c));
      out.push(b(`${r.id}.bike${i}.s`, r.x + dx - 0.1, r.x + dx + 0.1, r.z - 0.4, r.z - 0.18, 0.86, 0.92, '#1E1F22'));
    }
  } else {
    out.push(b(`${r.id}.rail`, r.x - 0.04, r.x + 0.04, r.z - L, r.z + L, 0.55, 0.62, '#9AA0A8'));
    for (const s of [-L, L]) out.push(b(`${r.id}.leg${s}`, r.x - 0.04, r.x + 0.04, r.z + s - 0.04, r.z + s + 0.04, 0, 0.62, '#9AA0A8'));
    for (const [i, dz] of [-1.1, 0, 1.1].entries()) {
      const c = ['#2E7D9A', '#E0B24A', '#C8453A'][i];
      out.push(b(`${r.id}.bike${i}.w`, r.x - 0.9, r.x + 0.9, r.z + dz - 0.03, r.z + dz + 0.03, 0, 0.62, '#1E1F22'));
      out.push(b(`${r.id}.bike${i}.f`, r.x - 0.55, r.x + 0.55, r.z + dz - 0.05, r.z + dz + 0.05, 0.6, 0.72, c));
      out.push(b(`${r.id}.bike${i}.s`, r.x - 0.4, r.x - 0.18, r.z + dz - 0.1, r.z + dz + 0.1, 0.86, 0.92, '#1E1F22'));
    }
  }
  // a small sign post with the line's lantern colour
  const sx = r.alongX ? r.x + L + 0.5 : r.x, sz = r.alongX ? r.z : r.z + L + 0.5;
  out.push(b(`${r.id}.signpost`, sx - 0.05, sx + 0.05, sz - 0.05, sz + 0.05, 0, 1.9, '#3A3A40'));
  out.push(b(`${r.id}.sign`, sx - 0.3, sx + 0.3, sz - 0.06, sz + 0.06, 1.9, 2.3, '#FACC15'));
  return out;
}

/** lane/travel: a kicker as faces: the slope with a light band at the lip, the back and the two sides (vertex colour). */
function kickerFaces(g: Geo, p: TravelPiece): void {
  const { axis, up } = rampRun(p), L = p.length / 2, W = p.width / 2, H = p.rise ?? 0;
  const at = (s: number, w: number, y: number): number[] => (axis === 'z' ? [p.at[0] - w * up, p.at[1] + y, p.at[2] + s * up] : [p.at[0] + s * up, p.at[1] + y, p.at[2] + w * up]);
  const dir = (s: number, w: number, y: number): [number, number, number] => (axis === 'z' ? [-w * up, y, s * up] : [s * up, y, w * up]);
  const k = Math.hypot(H, p.length), slope = dir(-H / k, 0, p.length / k), M = L - 0.5, HM = H * (M + L) / p.length;
  const wood = '#B98B5A', lip = '#FACC15', side = '#5B4A3A', e = 0.01;
  g.quad([at(-L, -W, e), at(M, -W, HM), at(M, W, HM), at(-L, W, e)], slope, wood);
  g.quad([at(M, -W, HM), at(L, -W, H), at(L, W, H), at(M, W, HM)], slope, lip);
  g.quad([at(L, W, 0), at(L, W, H), at(L, -W, H), at(L, -W, 0)], dir(1, 0, 0), side);
  g.quad([at(-L, W, 0), at(-L, W, 0), at(L, W, H), at(L, W, 0)], dir(0, 1, 0), side);
  g.quad([at(L, -W, 0), at(L, -W, H), at(-L, -W, 0), at(-L, -W, 0)], dir(0, -1, 0), side);
}
export const rampPieceOf = (p: Pick<TravelPiece, 'at'>): [number, number] => rackPieceOf({ x: p.at[0], z: p.at[2] });

/** The near mesh's geometry for these racks and places (pure; the budget test counts it). */
export function rideNearGeometry(racks: readonly BikeRack[], places: readonly ErrandPlace[], ramps: readonly TravelPiece[] = []): Geo {
  const g = new Geo();
  for (const b of [...racks.flatMap(rackBoxes), ...places.flatMap(errandBoxes)]) g.box(b);
  for (const p of ramps) kickerFaces(g, p);   // lane/travel
  return g;
}
/** The racks and places on near pieces for a player at (x, z) on a tier (the view's rule; the budget test reads it too). */
export function rideNearAt(racks: readonly BikeRack[], places: readonly ErrandPlace[], x: number, z: number, tier: string, ramps: readonly TravelPiece[] = []): { racks: BikeRack[]; places: ErrandPlace[]; ramps: TravelPiece[] } {
  const tiers = cityTiersAround(x, z, ringsFor(tier));
  const near = ([k, r]: [number, number]) => (tiers.get(cellKey(k, r)) ?? 'far') !== 'far';
  return { racks: racks.filter((q) => near(rackPieceOf(q))), places: places.filter((p) => near(errandPieceOf(p))), ramps: ramps.filter((p) => near(rampPieceOf(p))) };
}

/** The ridden vehicle's geometry, in the rider's local frame (+z forward, the ground at y 0). Pure. */
export function vehicleGeometry(kind: Exclude<Ride, 'none'>): Geo {
  const g = new Geo();
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: string) => g.box({ minX: x0, maxX: x1, minZ: z0, maxZ: z1, y0, h: y1, wall: c, roof: c });
  if (kind === 'board') {
    box(-0.11, 0.11, 0.07, 0.1, -0.42, 0.42, '#2B2B30');                       // the deck
    for (const z of [-0.28, 0.28]) for (const x of [-0.1, 0.1]) box(x - 0.025, x + 0.025, 0, 0.07, z - 0.03, z + 0.03, '#F4F1E6');
    return g;
  }
  // the bike: two wheels (octagon tyres, both faces), the frame, the seat, the bars
  const R = 0.34, r = 0.27, seg = 10;
  for (const wz of [-0.55, 0.55]) {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      const p = (rad: number, a: number, x: number) => [x, R + Math.sin(a) * rad, wz + Math.cos(a) * rad];
      for (const [x, n] of [[0.03, 1], [-0.03, -1]] as const) {
        const q = [p(R, a0, x), p(R, a1, x), p(r, a1, x), p(r, a0, x)];
        g.quad(n > 0 ? q : [q[3], q[2], q[1], q[0]], [n, 0, 0], '#1E1F22');
      }
    }
  }
  box(-0.03, 0.03, 0.5, 0.58, -0.55, 0.45, '#2E7D9A');      // the top tube
  box(-0.03, 0.03, 0.3, 0.9, -0.3, -0.22, '#2E7D9A');       // the seat tube
  box(-0.03, 0.03, 0.34, 0.95, 0.42, 0.5, '#2E7D9A');       // the fork
  box(-0.1, 0.1, 0.9, 0.95, -0.36, -0.16, '#1E1F22');       // the seat
  box(-0.28, 0.28, 0.95, 1.0, 0.44, 0.5, '#9AA0A8');        // the bars
  return g;
}

export interface Rider {
  animator: { play(name: string, o?: { loop?: boolean; fadeSec?: number }): unknown; readonly currentGroup: unknown };
  /** The body's root (placed and yawed from the actor every frame) and the model under it. */
  body: TransformNode;
  model: TransformNode;
  /** The movement view's own clip (handed back on getting off). */
  clip: () => string | null;
  /** lane/travel (travel.moves): the hop as the board comes out, and the board's way under you. Absent = it is there at once. */
  boardOut?: { clip: string; sec: number; path(k: number): { x: number; y: number; roll: number; size: number } } | null;
}

export interface RideView {
  stream(x: number, z: number): void;
  /** Each frame: the page's ask, the pace, the pose. `here` says where the player is for the pace. */
  frame(dt: number, x: number, z: number, here: RideHere): void;
  /** The ride's pace for movement (undefined: the run). */
  top(): number | undefined;
  ride(): Ride;
  setOn(on: boolean): void;
  stats(): { racks: number; places: number; tris: number; ring: string | null; ride: Ride; top: number | null };
  dispose(): void;
}

export interface RideViewOpts { tier: string; streamOn: boolean; racks: readonly BikeRack[]; places: readonly ErrandPlace[]; rider: Rider | null; vehicles: boolean; /** lane/travel */ ramps?: readonly TravelPiece[] }

const CLIP: Readonly<Record<Exclude<Ride, 'none'>, string>> = { bike: 'prop_bike_rider', board: 'board_ride_idle' };
/** On the board the rider stands on the deck. [TUNE] */
const BOARD_LIFT = 0.1;

export function mountRideView(scene: Scene, parent: TransformNode, o: RideViewOpts): RideView {
  const mat = new StandardMaterial('city_ride_mat', scene);
  mat.specularColor = new Color3(0.04, 0.04, 0.04);
  let mesh: Mesh | null = null, nearKey = '', tris = 0, centre: CityCell | null = null, on = true, shown: string | null = null;
  const allRamps = o.ramps ?? [];
  let near: { racks: BikeRack[]; places: ErrandPlace[]; ramps: TravelPiece[] } = { racks: [], places: [], ramps: [] };

  // the rings (one at a time)
  const rings = new Map<string, InstancedMesh>();
  const ringAt = new Map<string, readonly [number, number]>();
  const master = scene.getMeshByName('venice_ring');
  const addRing = (id: string, at: readonly [number, number], r: number) => {
    ringAt.set(id, at);
    if (!(master instanceof Mesh)) return;
    const i = master.createInstance(`venice_ring_${id}`); i.parent = parent; i.position.set(at[0], 0.08, at[1]); i.scaling.set(r / 4, 1, r / 4);
    i.isPickable = false; i.setEnabled(false); rings.set(id, i);
  };
  for (const r of o.racks) addRing(r.id, r.ring, RACK_RING_R);
  for (const p of o.places) addRing(p.id, p.ring, ERRAND_RING_R);

  const build = (): void => {
    const key = [...near.racks.map((r) => r.id), ...near.places.map((p) => p.id), ...near.ramps.map((p) => p.id)].join(',');
    if (key === nearKey) return;
    nearKey = key;
    mesh?.dispose(); mesh = null; tris = 0;
    const g = rideNearGeometry(near.racks, near.places, near.ramps);
    if (g.empty) return;
    const m = g.mesh('city_ride_near', scene);
    m.parent = parent; m.isPickable = false; m.material = mat; m.freezeWorldMatrix(); m.doNotSyncBoundingInfo = true; m.setEnabled(on);
    mesh = m; tris = g.idx.length / 3;
  };

  // the ride
  let ride: Ride = 'none', top: number | undefined, played: unknown = null, outSec = Infinity;
  const placeBoard = (k: number): void => { const m = vehicles.get('board'), w = o.rider?.boardOut?.path(k); if (m && w) { m.position.set(w.x, w.y, 0); m.rotation.z = w.roll; m.scaling.setAll(w.size); } };
  const vehicles = new Map<Exclude<Ride, 'none'>, Mesh>();
  const vehicleMesh = (k: Exclude<Ride, 'none'>): Mesh | null => {
    if (!o.rider) return null;
    let m = vehicles.get(k);
    if (!m) { m = vehicleGeometry(k).mesh(`city_ride_${k}`, scene); m.material = mat; m.isPickable = false; m.parent = o.rider.body; m.setEnabled(false); vehicles.set(k, m); }
    return m;
  };
  const setRide = (r: Ride): void => {
    if (r === ride) return;
    const was = ride;
    ride = r;
    for (const [k, m] of vehicles) m.setEnabled(k === r);
    if (r !== 'none') vehicleMesh(r)?.setEnabled(true);
    if (o.rider?.boardOut) { outSec = r === 'board' ? 0 : Infinity; if (r === 'board') placeBoard(0); }
    if (o.rider) {
      o.rider.model.position.y = r === 'board' ? BOARD_LIFT : 0;
      if (r === 'none' && was !== 'none') { o.rider.animator.play(o.rider.clip() ?? 'idle_stand', { loop: true, fadeSec: 0.2 }); played = null; }
    }
    if (r === 'none') top = undefined;
  };

  let last = { x: 0, z: 0 };
  const nearestRing = (x: number, z: number): string | null => {
    let best: string | null = null, bd = RING_SHOW_M;
    for (const [id, [a, b]] of ringAt) { const d = Math.hypot(a - x, b - z); if (d <= bd) { bd = d; best = id; } }
    return best;
  };
  const atRack = (x: number, z: number): string | null => o.racks.find((r) => Math.hypot(r.ring[0] - x, r.ring[1] - z) <= RACK_RING_R + 1)?.id ?? null;

  return {
    stream(x, z) {
      last = { x, z };
      const r = on ? nearestRing(x, z) : null;
      if (r !== shown) { if (shown) rings.get(shown)?.setEnabled(false); shown = r; if (r) rings.get(r)?.setEnabled(true); }
      if (!o.streamOn) { if (!centre) { centre = [0, 0]; near = { racks: [...o.racks], places: [...o.places], ramps: [...allRamps] }; build(); } return; }
      const c = streamCentre(centre, x, z);
      if (!centre || c[0] !== centre[0] || c[1] !== centre[1]) { centre = c; near = rideNearAt(o.racks, o.places, x, z, o.tier, allRamps); build(); }
    },
    frame(dt, x, z, here) {
      if (!o.vehicles) return;
      const rack = atRack(x, z);
      const boardTop = rideTop('board', x, z, here);
      const boardOk = ride !== 'board' && typeof boardTop === 'number' && boardTop > 3.3;
      const ask = rideUi.take();
      if (ask !== null && (ask === 'none' || mayRide(ask, rack, boardOk || ride === 'board'))) setRide(ask);
      if (ride !== 'none') {
        const t = rideTop(ride, x, z, here);
        if (t === 'off') setRide('none');
        else top = t;
      }
      if (ride !== 'none' && o.rider) {
        const want = CLIP[ride as Exclude<Ride, 'none'>], hop = o.rider.boardOut;
        if (hop && outSec < hop.sec) {   // lane/travel: the hop first, the board rolling over under you
          if (outSec === 0) played = o.rider.animator.play(hop.clip, { loop: false, fadeSec: 0.06 }) ?? null;
          outSec += Math.max(dt, 1e-4); placeBoard(outSec / hop.sec);
          if (outSec >= hop.sec) played = null;
        } else if (o.rider.animator.currentGroup !== played || played === null) played = o.rider.animator.play(want, { loop: true, fadeSec: 0.15 }) ?? null;
      }
      rideUi.set({ ride, boardOk, atRack: rack });
    },
    top: () => (ride === 'none' ? undefined : top),
    ride: () => ride,
    setOn(v) {
      if (v === on) return;
      on = v; mesh?.setEnabled(v);
      if (!v && shown) { rings.get(shown)?.setEnabled(false); shown = null; }
      this.stream(last.x, last.z);
    },
    stats: () => ({ racks: near.racks.length, places: near.places.length, tris, ring: shown, ride, top: top ?? null }),
    dispose() {
      setRide('none');
      for (const m of vehicles.values()) m.dispose();
      for (const r of rings.values()) r.dispose();
      mesh?.dispose(); mat.dispose();
      rideUi.reset();
    },
  };
}
