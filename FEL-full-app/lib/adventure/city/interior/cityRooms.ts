/**
 * LANTERNSIDE, PHASE C4 — going in and coming out (lane/city-c4a; docs/WORLD-LOCATIONS-SPEC.md §5.3: "An interior is its own small
 * scene. You enter through a door with a short fade; the city scene stops rendering but stays loaded if the interior's textures fit
 * beside it (≤ 32 MB)". A kit room has no texture at all, so the city always stays loaded).
 *
 *   the bay     every room is built at ROOM_BAY, a corner of the city's grid that no one can walk to (the east hills' edge), so a room
 *               never stands inside a street. While you are in a room the city's view and Venice are not drawn (their roots are
 *               switched off, nothing is disposed) and the walkable world is the room's alone (withRoomWorld): its floor, its walls,
 *               its standing pieces.
 *   in / out    the page asks (roomUi.enter / roomUi.exit, after its fade to black); the mode does it on its next frame: the room is
 *               built, the player is put inside the door facing the desk (the movement sim's own warp, as fast travel), the camera
 *               snaps. Out is the reverse, to the door's own way-back spot outside (the place you went in by).
 *   walk-ups    a room has two rings (roomKit.roomSpots): the desk (the place's card, every page one tap) and the way out.
 *   fast travel from inside (the map is still there): the player lands outside the bay, and the room closes itself.
 *   saved       while inside, the last position saved is the door's way back, never the bay (cityReturn's `fel.city.pos`).
 *
 * The rooms are DATA handed in (RoomDoor): lane/city-c4a's arts rooms and lane/city-c4b's halls use the same controller and kit.
 * Pure but for the scene objects it is handed (their roots, the camera's snap).
 */

import type { Scene, TransformNode } from '@babylonjs/core';
import type { Spot } from '@/lib/adventure/venice/layout';
import type { HubWorld } from '@/lib/adventure/venice/hubWorld';
import type { WorldSource } from '@/lib/babylon/adventure/host/hostWorld';
import { pieceY, segmentHitsBlock, type GroundPiece } from '@/lib/babylon/adventure/world/pieces';
import { WALKUP_DWELL, WALKUP_HOLD } from '@/lib/adventure/venice/hubSolids';
import { entryAt, roomSolids, roomSpots, type RoomSpec, type RoomSpot } from './roomKit';
import { mountRoom, type RoomView } from './roomView';
import { ROOM_BAY } from './roomBay';   // lane/homes-cities: where every room is built, in a file of its own

export { ROOM_BAY };
/** Farther than this from the bay (m) the player is not in the room any more (a fast travel from inside): it closes itself. */
export const ROOM_BAY_R = 40;

/** A door with a room behind it. */
export interface RoomDoor {
  /** The place's id (its card, its way back). */
  id: string;
  name: string;
  district: string;
  spec: RoomSpec;
  /** Where you stand when you come out, and the point you face (the door's way back). */
  back: readonly [x: number, z: number];
  face: readonly [x: number, z: number];
  /** lane/homes-cities: a room that draws and walks itself (your home): asked on the way in, told on the way out; `spec` is not read. */
  own?: { enter(): { solids: readonly GroundPiece[]; at: readonly [number, number]; look: readonly [number, number] }; leave(): void };
}

// ── the page's asks and what it shows ───────────────────────────────────────────────────────────────────────────────────

export interface RoomUiState { inside: string | null }

class RoomUi {
  private state: RoomUiState = { inside: null };
  private ask: { kind: 'enter'; id: string } | { kind: 'exit' } | null = null;
  private readonly listeners = new Set<() => void>();
  getSnapshot = (): RoomUiState => this.state;
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  /** The page: go into this place's room (after its fade). */
  enter(id: string): void { this.ask = { kind: 'enter', id }; }
  /** The page: come out (after its fade). */
  exit(): void { this.ask = { kind: 'exit' }; }
  /** The mode, once a frame. */
  take(): RoomUi['ask'] { const a = this.ask; this.ask = null; return a; }
  set(inside: string | null): void {
    if (inside === this.state.inside) return;
    this.state = { inside };
    this.listeners.forEach((fn) => fn());
  }
  reset(): void { this.ask = null; this.set(null); }
}
export const roomUi = new RoomUi();

// ── the walkable world while inside ──────────────────────────────────────────────────────────────────────────────────────

export interface RoomWorldHook { set(pieces: readonly GroundPiece[] | null): void; readonly active: boolean }

/** The world, with a room that takes over the ground and the sight lines while one is open (null: the world as it was). */
export function withRoomWorld<W extends HubWorld>(world: W): W & { rooms: RoomWorldHook } {
  const src = world.source;
  let room: readonly GroundPiece[] | null = null;
  const source: WorldSource = {
    groundY: (x, z) => {
      if (!room) return src.groundY(x, z);
      let best: number | null = null;
      for (const p of room) { const y = pieceY(p, x, z); if (y !== null && (best === null || y > best)) best = y; }
      return best;
    },
    clear: (a, b) => {
      if (!room) return src.clear(a, b);
      for (const p of room) if (p.kind === 'block' && segmentHitsBlock(a, b, p)) return false;
      return true;
    },
    indoors: () => room !== null,   // lane/world-change: no magic marks a home's floor
    edge: (x, z) => !room && (src.edge?.(x, z) ?? false),   // lane/travel
    rails: src.rails,
    walls: src.walls,
    bounds: src.bounds,
  };
  return { ...world, source, rooms: { set: (p) => { room = p; }, get active() { return room !== null; } } };
}

// ── the controller ───────────────────────────────────────────────────────────────────────────────────────────────────────

interface PlayerLike { pos: { x: number; y: number; z: number }; facingYaw: number; warp?: { x: number; y: number; z: number } | null }
export interface RoomsMountOpts {
  scene: Scene;
  doors: readonly RoomDoor[];
  hook: RoomWorldHook;
  player: PlayerLike;
  /** The roots not drawn while inside: the city's view, Venice. */
  roots: readonly TransformNode[];
  snap(at: readonly [number, number], look: readonly [number, number]): void;
}
export interface RoomsMount {
  /** The room you are in, or null. */
  inside(): string | null;
  /** The open room's two walk-ups (none outside): the probes walk to them. */
  spots(): readonly Spot[];
  frame(): void;
  /** The room's walk-up under the player (undefined: not in a room — the city's own walk-ups decide). */
  spot(x: number, z: number, dt: number): Spot | null | undefined;
  /** While inside, the position to save (the door's way back); null outside. */
  savePos(): { x: number; z: number; yaw: number } | null;
  dispose(): void;
}

const faceYaw = (from: readonly [number, number], to: readonly [number, number]): number => Math.atan2(to[0] - from[0], to[1] - from[1]);

/** A room walk-up as a hub spot (the page's card reads its id). */
export function roomSpot(s: RoomSpot, name: string, district: string): Spot {
  return { id: s.id, label: s.kind === 'exit' ? 'The way out' : name, district, at: [s.x, s.z], radius: s.r, modes: [], route: '', kind: 'plaza' };
}

export function mountRooms(o: RoomsMountOpts): RoomsMount {
  let open: { door: RoomDoor; view: RoomView | null; spots: Spot[]; was: boolean[] } | null = null;
  let shown: Spot | null = null, dwell = 0;
  roomUi.reset();

  const close = (warpOut: boolean): void => {
    if (!open) return;
    const { door, view, was } = open;
    open = null; shown = null; dwell = 0;
    view?.dispose(); door.own?.leave();   // lane/homes-cities
    o.hook.set(null);
    o.roots.forEach((r, i) => r.setEnabled(was[i]));
    if (warpOut) {
      o.player.warp = { x: door.back[0], y: 0, z: door.back[1] };
      o.player.facingYaw = faceYaw(door.back, door.face);
      o.snap(door.back, door.face);
    }
    roomUi.set(null);
  };

  const enter = (id: string): void => {
    const door = o.doors.find((d) => d.id === id);
    if (!door) return;
    close(false);
    if (door.own) {   // lane/homes-cities: the same way in and out, its own walls and floor
      const q = door.own.enter(), was = o.roots.map((r) => r.isEnabled(false));
      o.roots.forEach((r) => r.setEnabled(false));
      o.hook.set(q.solids);
      o.player.warp = { x: q.at[0], y: 0, z: q.at[1] };
      o.player.facingYaw = faceYaw(q.at, q.look);
      o.snap(q.at, q.look);
      open = { door, view: null, was, spots: [] };
      shown = null; dwell = 0;
      roomUi.set(id);
      return;
    }
    const at = ROOM_BAY, view = mountRoom(o.scene, door.spec, at);
    const was = o.roots.map((r) => r.isEnabled(false));
    o.roots.forEach((r) => r.setEnabled(false));
    o.hook.set(roomSolids(door.spec, at));
    const [ex, ez] = entryAt(door.spec), p: [number, number] = [at[0] + ex, at[1] + ez], look: [number, number] = [at[0] + door.spec.desk[0], at[1] + door.spec.desk[1]];
    o.player.warp = { x: p[0], y: 0, z: p[1] };
    o.player.facingYaw = faceYaw(p, look);
    o.snap(p, look);
    open = { door, view, was, spots: roomSpots(door.spec, at).map((s) => roomSpot(s, door.name, door.district)) };
    shown = null; dwell = 0;
    roomUi.set(id);
  };

  return {
    inside: () => open?.door.id ?? null,
    spots: () => open?.spots ?? [],
    frame() {
      const ask = roomUi.take();
      if (ask?.kind === 'enter') enter(ask.id);
      else if (ask?.kind === 'exit') close(true);
      // a fast travel from inside: the player is somewhere else now, so the room closes (no warp: the travel put them there)
      if (open && !o.player.warp && Math.hypot(o.player.pos.x - ROOM_BAY[0], o.player.pos.z - ROOM_BAY[1]) > ROOM_BAY_R) close(false);
    },
    spot(x, z, dt) {
      if (!open) return undefined;
      const inside = (s: Spot, grow: number) => Math.hypot(x - s.at[0], z - s.at[1]) <= s.radius + grow;
      if (shown && inside(shown, WALKUP_HOLD)) return shown;
      shown = null;
      const s = open.spots.find((q) => inside(q, 0));
      if (!s) { dwell = 0; return null; }
      dwell += dt;
      if (dwell >= WALKUP_DWELL) { shown = s; dwell = 0; }
      return shown;
    },
    savePos: () => (open ? { x: open.door.back[0], z: open.door.back[1], yaw: faceYaw(open.door.back, open.door.face) } : null),
    dispose() { close(false); roomUi.reset(); },
  };
}
