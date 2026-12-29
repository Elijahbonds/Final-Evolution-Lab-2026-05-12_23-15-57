/**
 * ONE PLACE'S END OF A CROSSING (lane/travel, world.seams): made by the place's mode, asked every drawn frame. It reads the player, thickens the
 * cloud, has the next place built, and hands the player over. The page's side of it is `worldStage` (./stage). With the switch off no Seam exists.
 */
import type { TargetCamera } from '@babylonjs/core';
import { Quaternion, Vector3, type Scene } from '@babylonjs/core';
import type { CameraDirector } from '@/lib/babylon/core/CameraDirector';
import type { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { feel } from '@/lib/feel-panel/feel';
import { approach, comeOut, CROSS, heldBack, PLACES, type Motion, type PlaceId } from './crossings';
import { Veil } from './veil';

/** world.seams: 1 = the city and the Coast are one world to a flyer: no page change, no loading. Ships 0 until the owner has seen the film. */
export const WORLD_SEAMS = 0;
export const worldSeamsOn = (): boolean => feel('world.seams', WORLD_SEAMS) >= 0.5;

/** What goes along. Everything else (clothes, save, settings) is read by each place from the same saves. */
export interface Carry { from: PlaceId; at: Motion; yaw: number; cruise: boolean; /** the camera, seen from the player */ eye: [number, number, number]; look: [number, number, number, number]; mix: number }

/** The page's side. */
export interface StagePort { want(to: PlaceId, from: PlaceId): void; ready(to: PlaceId): Seam | null; cross(to: PlaceId, from: PlaceId): void }
let port: StagePort | null = null;
export function setStagePort(p: StagePort | null): void { port = p; }

const standing = new Map<PlaceId, Seam>();
export const seamOf = (id: PlaceId): Seam | undefined => standing.get(id);

export class Seam {
  private readonly veil: Veil;
  private last: { x: number; y: number; z: number } | null = null;
  /** The air's colour, 0 this place's .. 1 the other's: it comes in half-way and goes on to this place's own. */
  private mix = 0;
  private crossed = false;
  constructor(readonly id: PlaceId, private readonly host: AdventureHost, private readonly scene: Scene, private readonly camera: TargetCamera, private readonly director: CameraDirector, private readonly body: { cut?(): void } | null = null) {
    this.veil = new Veil(scene);
    standing.set(id, this);
  }

  /** After the player has moved and before the camera follows. */
  frame(dt: number): void {
    const me = this.host.player, p = me.pos;
    if (this.crossed || me.state !== 'flight') { if (!this.crossed) this.veil.clear(); this.last = null; return; }
    const m: Motion = { x: p.x, y: p.y, z: p.z, vx: me.vel.x, vy: me.vel.y, vz: me.vel.z };
    const a = approach(this.id, m);
    const drift = Math.hypot(m.vx, m.vy, m.vz) * dt;
    if (!a || !port) { this.veil.clear(); return; }
    if (a.near) port.want(a.exit.to, this.id);
    // half the colour is left to the far side: it is at a half when you cross, whichever way you came
    this.mix = approachTo(this.mix, a.cross ? 0.5 : 0, dt / 1.2);
    // low over the water you are borne up as the cloud closes, so the height you come out at is the height you went in at
    if (a.near && p.y < CROSS.floorY) m.y = p.y = Math.min(CROSS.floorY, p.y + a.veil * CROSS.lift * dt);
    if (a.cross) {
      const next = p.y >= CROSS.floorY - 0.01 ? port.ready(a.exit.to) : null;
      if (next) { this.handOver(next, a.exit, m); port.cross(a.exit.to, this.id); return; }
      const h = heldBack(this.id, a.exit, p);   // not built yet: you fly on, and the world waits
      p.x = h.x; p.z = h.z;
    }
    const c = this.camera.position;
    this.veil.frame(a.veil, c, Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z), drift, PLACES[this.id].air, PLACES[a.exit.to].air, this.mix);
  }

  private handOver(next: Seam, exit: Parameters<typeof comeOut>[1], m: Motion): void {
    const me = this.host.player, c = this.camera.position, q = this.camera.absoluteRotation;
    this.crossed = true;
    next.comeIn({
      from: this.id, at: comeOut(this.id, exit, m), yaw: me.facingYaw, cruise: this.host.movement.inspect(this.host.playerId)?.flight.mode === 'cruise',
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
    this.veil.frame(1, this.camera.position, Math.hypot(...c.eye), 0, PLACES[this.id].air, PLACES[c.from].air, this.mix);
  }

  /** Once this place has drawn a picture of its own. */
  whenDrawn(fn: () => void): void { this.scene.onAfterRenderObservable.addOnce(fn); }

  dispose(): void { this.veil.dispose(); if (standing.get(this.id) === this) standing.delete(this.id); }
}
const approachTo = (v: number, to: number, by: number): number => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));
