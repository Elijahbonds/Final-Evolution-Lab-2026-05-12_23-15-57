/**
 * ONE PLACE'S END OF A CROSSING (lane/travel, world.seams): made by the place's mode, asked every drawn frame. It reads the player, thickens the
 * cloud, has the next place built, and hands the player over. The page's side of it is `worldStage` (./stage). With the switch off no Seam exists.
 */
import type { TargetCamera } from '@babylonjs/core';
import { Quaternion, Vector3, type Scene } from '@babylonjs/core';
import type { CameraDirector } from '@/lib/babylon/core/CameraDirector';
import type { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { feel } from '@/lib/feel-panel/feel';
import { oneWorldOn } from './oneWorld';   // lane/world-integrate
import { approach, comeOut, CROSS, heldBack, PLACES, type Exit, type Motion, type PlaceId, type Places } from './crossings';
import { basedApproach } from './cloudBase';
import { PAST_M, Veil } from './veil';

/** world.seams: 1 = the city and the Coast are one world to a flyer: no page change, no loading. On since 2026-12-29 (the owner: "Yes to the picks"). */
export const WORLD_SEAMS = 1;
export const worldSeamsOn = (): boolean => feel('world.seams', WORLD_SEAMS) >= 0.5 || oneWorldOn();

/** What goes along. Everything else (clothes, save, settings) is read by each place from the same saves. */
export interface Carry { from: PlaceId; at: Motion; yaw: number; cruise: boolean; /** the camera, seen from the player */ eye: [number, number, number]; look: [number, number, number, number]; mix: number }

/** The page's side. */
export interface StagePort<P extends string = PlaceId> { /** the place on screen has become `to` without leaving its scene: only the page follows */ moved(to: P, from: P): void; want(to: PlaceId, from: PlaceId): void; ready(to: PlaceId): Seam | null; cross(to: PlaceId, from: PlaceId): void; /** by the page's own loading, as without the switch */ plain(to: P, from: P): void }
let port: StagePort<string> | null = null;
export function setStagePort<P extends string>(p: StagePort<P> | null): void { port = p as StagePort<string> | null; }

/** A place that holds the next one in its own scene (the city holds the Coast and the Sanctuary's island): asked to build it, whether it stands, told to change. */
export interface Within<P extends string = PlaceId> { at(): P; want(to: P): void; ready(to: P): boolean; /** it could not be built, twice: the page then goes there the plain way */ broken(to: P): boolean; /** `d`: how far you were moved from where you are drawn */ change(to: P, d: { x: number; y: number; z: number }): void;
  /** The cloud at the sides has a base (./cloudBase): a strip lies under it. */ readonly cloudBase?: boolean;
  /** What you fly in, while it is in the air: the ways open to it, moved along with you, left for the boat. */ readonly craft?: { ways(): Places<P> | null; shift(d: { x: number; y: number; z: number }): void; leave(): void };
  /** Where the boat sets you down, and what you look at. */ landing(to: P): { pos: { x: number; y: number; z: number }; yaw: number } }

/** assumption: the boat's haze takes this long to close and to open, and passes at this pace. [TUNE] */
const BOAT_SEC = 1.1, BOAT_MPS = 9;
/** How near the camera the boat's haze comes (m). [TUNE] */
const HAZE_NEAR_M = 1.2;
/** The follow camera is never further off than this (m). */
const FAR_MOST_M = 14;

const standing = new Map<string, Seam<string>>();
export const seamOf = (id: PlaceId): Seam | undefined => standing.get(id) as unknown as Seam | undefined;
/** Any place that can take you to `to` by boat, whatever it holds. */
export const ferryTo = (to: string): boolean => [...standing.values()].some((q) => q.ferry(to));

export class Seam<P extends string = PlaceId> {
  private readonly veil: Veil;
  private last: { x: number; y: number; z: number } | null = null;
  /** The air's colour, 0 this place's .. 1 the other's: it comes in half-way and goes on to this place's own. */
  private mix = 0;
  private crossed = false;
  /** On the boat: the haze closes (0 to 1), the far side is waited for, and it opens again (1 to 0). */
  private boat: { to: P; k: number; over: boolean } | null = null;
  constructor(readonly home: P, private readonly host: AdventureHost, private readonly scene: Scene, private readonly camera: TargetCamera, private readonly director: CameraDirector, private readonly body: { cut?(): void } | null = null, private readonly within: Within<P> | null = null, private readonly places: Places<P> = PLACES as unknown as Places<P>) {
    this.veil = new Veil(scene);
    standing.set(home, this as unknown as Seam<string>);
  }
  /** The place you are in now. */
  get id(): P { return this.within?.at() ?? this.home; }

  /** The colour of the air of `id`: in one scene there is one sky and one sun over both places, so the cloud keeps their colour all the way through. */
  private airOf(id: P): readonly [number, number, number] { return this.places[this.within ? this.home : id].air; }

  /** After the player has moved and before the camera follows. */
  frame(dt: number): void {
    const me = this.host.player, p = me.pos;
    if (this.boat) { this.sail(dt); return; }
    const craft = this.within?.craft, ways = craft?.ways() ?? null, based = !!this.within?.cloudBase;
    if (this.crossed || (me.state !== 'flight' && !ways)) { if (!this.crossed) this.veil.clear(); this.last = null; return; }
    const m: Motion = { x: p.x, y: p.y, z: p.z, vx: me.vel.x, vy: me.vel.y, vz: me.vel.z };
    const low = based ? basedApproach(this.id, m, ways ?? this.places) : null, a = based ? low : approach(this.id, m, ways ?? this.places);
    const drift = Math.hypot(m.vx, m.vy, m.vz) * dt;
    if (!a || !port) { this.veil.clear(); return; }
    if (a.near) { if (this.within) this.within.want(a.exit.to); else port.want(a.exit.to as PlaceId, this.id as unknown as PlaceId); }
    // half the colour is left to the far side: it is at a half when you cross, whichever way you came
    this.mix = approachTo(this.mix, a.cross ? 0.5 : 0, dt / 1.2);
    // low over the water you are borne up as the cloud closes, so the height you come out at is the height you went in at
    if (a.near && p.y < CROSS.floorY) {
      const was = p.y;
      m.y = p.y = Math.min(CROSS.floorY, p.y + (low ? low.lift : a.veil) * CROSS.lift * dt);
      if (ways) craft!.shift({ x: 0, y: p.y - was, z: 0 });
    }
    if (a.cross) {
      const high = p.y >= CROSS.floorY - 0.01;
      if (high && this.within?.ready(a.exit.to)) { this.changeWithin(a.exit, m); return; }
      if (this.within?.broken(a.exit.to)) { this.goPlain(a.exit.to); return; }
      const next = high && !this.within ? port.ready(a.exit.to as PlaceId) : null;
      if (next) { this.handOver(next, a.exit, m); port.cross(a.exit.to as PlaceId, this.id as unknown as PlaceId); return; }
      const h = heldBack(this.id, a.exit, p, this.places);   // not built yet: you fly on, and the world waits
      if (ways) craft!.shift({ x: h.x - p.x, y: 0, z: h.z - p.z });
      p.x = h.x; p.z = h.z;
    }
    const c = this.camera.position;
    this.veil.frame(a.veil, c, Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z), drift, this.airOf(this.id), this.airOf(a.exit.to), this.mix);
  }

  /** Take the boat to `to`. False when this place cannot (then the page goes the plain way). */
  ferry(to: P): boolean {
    if (!this.within || this.boat || this.id === to || !this.places[to]) return false;
    this.within.craft?.leave();
    this.boat = { to, k: 0, over: false };
    return true;
  }
  private sail(dt: number): void {
    const b = this.boat!, w = this.within!, p = this.host.player.pos, c = this.camera.position;
    b.k = Math.min(1, Math.max(0, b.k + (b.over ? -dt : dt) / BOAT_SEC));
    if (!b.over) w.want(b.to);
    if (!b.over && w.broken(b.to)) { this.goPlain(b.to); return; }
    if (!b.over && b.k >= 1 && w.ready(b.to)) {
      const from = this.id, at = w.landing(b.to), me = this.host.player;
      w.change(b.to, { x: at.pos.x - p.x, y: at.pos.y - p.y, z: at.pos.z - p.z });
      p.x = at.pos.x; p.y = at.pos.y; p.z = at.pos.z;
      me.warp = { ...at.pos }; me.facingYaw = at.yaw;   // the sim's own set-down: on the ground there, standing
      const on = new Vector3(p.x, p.y, p.z);
      this.director.snapTo(on, on.add(new Vector3(Math.sin(at.yaw) * 10, 0, Math.cos(at.yaw) * 10)));
      b.over = true;
      port?.moved(b.to, from);
    }
    const s = b.k * b.k * (3 - 2 * b.k), here = this.id, there = b.to;
    // the swell carries you while the haze is closed: it drifts by at the boat's pace
    // it rolls right up to the camera: the planks under your feet become sand, and that is not to be seen
    // (a stop picked on the map moves the camera a frame before you: never measure the haze across the city)
    const far = Math.min(FAR_MOST_M, Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z));
    this.veil.frame(s, c, far + (HAZE_NEAR_M - PAST_M - far) * s, BOAT_MPS * dt, this.airOf(here), this.airOf(there), 0.5);
    if (b.over && b.k <= 0) { this.boat = null; this.veil.clear(); }
  }

  private goPlain(to: P): void { this.crossed = true; this.boat = null; port?.plain(to, this.id); }

  /** In one scene: you, the camera and the cloud stay as they are; what lies round you is changed. */
  private changeWithin(exit: Exit<P>, m: Motion): void {
    const p = this.host.player.pos, c = this.camera.position, from = this.id, o = comeOut(from, exit, m, this.places);
    const d = { x: o.x - p.x, y: o.y - p.y, z: o.z - p.z };
    c.x += d.x; c.y += d.y; c.z += d.z;
    p.x = o.x; p.y = o.y; p.z = o.z;
    this.within!.change(exit.to, d);
    this.mix = 1 - this.mix;
    this.veil.frame(1, c, Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z), 0, this.airOf(exit.to), this.airOf(from), this.mix);
    port?.moved(exit.to, from);
  }

  private handOver(next: Seam, exit: Exit<P>, m: Motion): void {
    const me = this.host.player, c = this.camera.position, q = this.camera.absoluteRotation;
    this.crossed = true;
    next.comeIn({
      from: this.id as unknown as PlaceId, at: comeOut(this.id, exit, m, this.places), yaw: me.facingYaw, cruise: this.host.movement.inspect(this.host.playerId)?.flight.mode === 'cruise',
      eye: [c.x - m.x, c.y - m.y, c.z - m.z], look: [q.x, q.y, q.z, q.w], mix: this.mix,
    });
  }

  comeIn(c: Carry): void {
    const { at } = c;
    this.host.movement.arrive(this.host.player, this.host.bus, { ...at, yaw: c.yaw, cruise: c.cruise });
    this.body?.cut?.();
    const pos = new Vector3(at.x, at.y, at.z), ahead = new Vector3(0, 0, 10).applyRotationQuaternion(new Quaternion(...c.look));
    this.director.snapTo(pos, pos.add(ahead));
    this.camera.position.set(at.x + c.eye[0], at.y + c.eye[1], at.z + c.eye[2]);
    this.camera.setTarget(this.camera.position.add(ahead));
    this.mix = 1 - c.mix;
    this.veil.frame(1, this.camera.position, Math.hypot(...c.eye), 0, this.airOf(this.id), this.airOf(c.from as unknown as P), this.mix);
  }

  /** Once this place has drawn a picture of its own. */
  whenDrawn(fn: () => void): void { this.scene.onAfterRenderObservable.addOnce(fn); }

  dispose(): void { this.veil.dispose(); if (standing.get(this.home) === (this as unknown as Seam<string>)) standing.delete(this.home); }
}
const approachTo = (v: number, to: number, by: number): number => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));
