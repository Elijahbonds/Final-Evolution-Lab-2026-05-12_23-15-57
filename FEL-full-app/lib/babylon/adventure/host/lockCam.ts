/**
 * lane/lock-swarm (combat.lockCam, ships 0): the view while an enemy is locked.
 *
 * WHAT WAS WRONG (measured, docs/FEEL-PANEL.md): player and enemy both in the picture 78% of the time on a wide screen and 50% on an upright
 * phone; a flick to the next enemy also swung the view by 46 to 65 degrees; a new target turned it at up to 19 rad/s.
 * WHAT IT DOES. The eye sits behind the player on the line to the enemy, a little to the right (upright: higher instead, where there is
 * room), and steps back until both fit. It turns at an even pace, never faster than `turnMax`, and waits while the player's own stick asks
 * for the other way. A stick held (not flicked) looks round and the view comes home once it is let go. Something solid behind the player
 * brings the eye in at once and lets it out slowly.
 * HOW IT SITS IN. The shared director still runs, undisturbed: `before` gives it back its own eye, `after` lays this view over it by a
 * weight, so taking and leaving a lock is a glide and core/CameraDirector is not touched. No allocation per frame.
 */
import { Vector3, type TargetCamera } from '@babylonjs/core';
import type { AdventureActor, AdventureWorld, Vec3 } from '../contracts';
import { lockCamOn } from '../combat/swarmTuning';

/** All [TUNE], all new. Metres, radians, seconds. */
export const LOCK_CAM = {
  distance: 5.4, perMetre: 0.22, distMax: 13, bossPerMetre: 0.9,
  shoulder: 0.95, shoulderUpright: 0.3, pitch: 0.24, pitchUpright: 0.42, chest: 1.2,
  /** How far the picture's edge both must stay inside (1 = the edge itself). */
  frame: 0.86,
  turnGain: 6.5, turnMax: 3.2, turnEase: 14, follow: 14, distEase: 3.2, holdInsideM: 1.1,
  /** The look round: how long a push must last to be more than a flick, its speed, its reach, and when and how fast it comes home. */
  lookAfter: 0.16, lookRate: 2.1, lookMax: 1.25, lookPitch: 0.45, homeAfter: 0.7, homeRate: 1.3,
  blendInSec: 0.35, blendOutSec: 0.45, wallRoom: 0.35, wallOut: 1.6, floorM: 0.45, nearest: 3, nearestUp: 2.2,
} as const;

const wrap = (a: number): number => { let d = a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const ease = (k: number, dt: number): number => 1 - Math.exp(-k * Math.max(0, dt));

export class LockCam {
  /** 0 = the director's view, 1 = this one. */
  w = 0;
  private started = false;
  private yaw = 0; private yawVel = 0; private orbit = 0; private lift = 0; private held = 0; private idle = 9;
  private dist: number = LOCK_CAM.distance; private wall = 1; private up = 0; private restY = 0;
  private readonly p = new Vector3(); private readonly t = new Vector3();
  private readonly dirEye = new Vector3(); private readonly dirAim = new Vector3(); private saved = false;
  private readonly eye = new Vector3(); private readonly aim = new Vector3(); private readonly tmp = new Vector3();
  private readonly from: Vec3 = { x: 0, y: 0, z: 0 }; private readonly to: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly ex = { x: 0, y: 0 };

  /** Is the right stick this view's (and not the director's)? */
  get active(): boolean { return this.w > 0; }
  reset(): void { this.w = 0; this.started = false; this.saved = false; this.wall = 1; }

  /** Before the director's update: its own eye back, so it never learns that anything was laid over it. */
  before(cam: TargetCamera): void {
    if (!this.saved) return;
    cam.position.copyFrom(this.dirEye); cam.setTarget(this.tmp.copyFrom(this.dirAim)); this.saved = false;
  }

  /** After it. `target` null = no lock (the view glides back). `aspect` = width over height. */
  after(cam: TargetCamera, me: AdventureActor, target: AdventureActor | null, world: AdventureWorld, look: { x: number; y: number }, aspect: number, dt: number): void {
    const C = LOCK_CAM, on = target !== null && lockCamOn();
    if (!on && this.w <= 0) { this.started = false; return; }
    this.w = Math.max(0, Math.min(1, this.w + (on ? dt / C.blendInSec : -dt / C.blendOutSec)));
    if (this.w <= 0) { this.started = false; return; }
    this.dirEye.copyFrom(cam.position); this.dirAim.copyFrom(cam.getTarget()); this.saved = true;
    const upright = Math.max(0, Math.min(1, (1.15 - aspect) / 0.5));
    if (!this.started) {
      this.started = true; cam.getDirectionToRef(FWD, this.tmp); this.yaw = Math.atan2(this.tmp.x, this.tmp.z);
      this.yawVel = 0; this.orbit = 0; this.lift = 0; this.held = 0; this.idle = 9; this.wall = 1; this.up = 0; this.restY = 0;
      this.p.set(me.pos.x, me.pos.y + C.chest, me.pos.z); if (target) this.t.set(target.pos.x, target.pos.y + target.height * 0.55, target.pos.z);
      this.dist = Math.max(3, Math.min(C.distMax, Math.hypot(cam.position.x - me.pos.x, cam.position.z - me.pos.z)));
    }
    const f = ease(C.follow, dt);
    this.p.x += (me.pos.x - this.p.x) * f; this.p.y += (me.pos.y + C.chest - this.p.y) * f; this.p.z += (me.pos.z - this.p.z) * f;
    let gap = Math.hypot(this.t.x - this.p.x, this.t.z - this.p.z), big = 0;
    if (target) {
      // the point looked at glides from one enemy to the next (its bearing sets the turn, so this only smooths the framing)
      const g = ease(7, dt), ty = target.pos.y + Math.min(target.height * 0.55, 3.2);
      this.t.x += (target.pos.x - this.t.x) * g; this.t.y += (ty - this.t.y) * g; this.t.z += (target.pos.z - this.t.z) * g;
      big = Math.max(0, target.height - 2); gap = Math.hypot(target.pos.x - me.pos.x, target.pos.z - me.pos.z);
    }

    // the player's own stick: a push that lasts looks round; a flick does nothing to the view
    const lx = Math.abs(look.x) > 0.15 ? look.x : 0, ly = Math.abs(look.y) > 0.2 ? look.y : 0;
    this.held = lx || ly ? this.held + dt : 0; this.idle = lx || ly ? 0 : this.idle + dt;
    if (this.held > C.lookAfter) {
      this.orbit = Math.max(-C.lookMax, Math.min(C.lookMax, this.orbit + lx * C.lookRate * dt));
      this.lift = Math.max(-C.lookPitch, Math.min(C.lookPitch, this.lift + ly * C.lookRate * 0.5 * dt));
    } else if (this.idle > C.homeAfter) {
      const h = C.homeRate * dt; this.orbit -= Math.max(-h, Math.min(h, this.orbit)); this.lift -= Math.max(-h, Math.min(h, this.lift));
    }
    // the turn: toward the line from you to the enemy, evenly; it holds when they are on top of each other and never fights the stick
    if (target && gap > C.holdInsideM) this.restY = Math.atan2(target.pos.x - me.pos.x, target.pos.z - me.pos.z);
    const off = wrap(this.restY + this.orbit - this.yaw);
    let want = Math.max(-C.turnMax, Math.min(C.turnMax, off * C.turnGain));
    if (lx && this.held > C.lookAfter && want * lx < 0) want = 0;
    this.yawVel += (want - this.yawVel) * ease(C.turnEase, dt); this.yaw = wrap(this.yaw + this.yawVel * dt);

    // the distance: back until both are in the picture
    const pitch = C.pitch + (C.pitchUpright - C.pitch) * upright + this.lift, side = C.shoulder + (C.shoulderUpright - C.shoulder) * upright;
    let need = C.distance + gap * C.perMetre + big * C.bossPerMetre;
    const half = Math.tan(cam.fov / 2);
    for (let k = 0; k < 7 && need < C.distMax; k++) {
      this.place(need, pitch, side, gap);
      if (this.inside(this.p.x, me.pos.y + 0.1, this.p.z, half, aspect) && this.inside(this.t.x, this.t.y, this.t.z, half, aspect)) break;
      need = Math.min(C.distMax, need * 1.14);
    }
    this.dist += (need - this.dist) * ease(C.distEase, dt);
    this.place(this.dist, pitch, side, gap);

    // walls: in at once, out slowly; never under the floor
    this.from.x = this.p.x; this.from.y = this.p.y; this.from.z = this.p.z;
    let free = 1;
    if (!this.clear(world, 1)) { let lo = 0, hi = 1; for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2; if (this.clear(world, m)) lo = m; else hi = m; } free = Math.max(0.02, lo - C.wallRoom / Math.max(1, this.dist)); }
    this.wall = free < this.wall ? free : Math.min(free, this.wall + C.wallOut * dt);
    const u = this.wall;
    this.eye.x = this.p.x + (this.eye.x - this.p.x) * u; this.eye.y = this.p.y + (this.eye.y - this.p.y) * u; this.eye.z = this.p.z + (this.eye.z - this.p.z) * u;
    // squeezed close: up and over the shoulder, as far as it is open above, so your own back never fills the picture
    const squeeze = 1 - (u * this.dist) / C.nearest;
    this.up += ((squeeze > 0 ? squeeze * C.nearestUp : 0) - this.up) * ease(9, dt);
    if (this.up > 0.02) {
      const y0 = this.eye.y, k = (this.up / C.nearestUp) * C.wallRoom;
      this.eye.x += Math.sin(this.yaw) * k; this.eye.z += Math.cos(this.yaw) * k; this.eye.y += this.up;   // the wall is behind: a hand's width off it
      if (!this.clear(world, 1)) this.eye.y = y0;
    }
    const gy = world.groundY(this.eye.x, this.eye.z);
    if (gy !== null && gy < this.p.y + 0.5 && this.eye.y < gy + C.floorM) this.eye.y = gy + C.floorM;

    const s = this.w * this.w * (3 - 2 * this.w);
    cam.position.set(this.dirEye.x + (this.eye.x - this.dirEye.x) * s, this.dirEye.y + (this.eye.y - this.dirEye.y) * s, this.dirEye.z + (this.eye.z - this.dirEye.z) * s);
    this.tmp.set(this.dirAim.x + (this.aim.x - this.dirAim.x) * s, this.dirAim.y + (this.aim.y - this.dirAim.y) * s, this.dirAim.z + (this.aim.z - this.dirAim.z) * s);
    cam.setTarget(this.tmp);
  }

  /** Eye and aim for a distance: the aim is part of the way to the enemy along the view, so near fights sit in the middle. */
  private place(d: number, pitch: number, side: number, gap: number): void {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), flat = Math.cos(pitch) * d, ahead = Math.min(5, gap * 0.5);
    this.eye.set(this.p.x - s * flat + c * side, this.p.y + Math.sin(pitch) * d, this.p.z - c * flat - s * side);
    // half of the way in height, and a share of the way across: an enemy off the line pulls the aim toward it
    const ax = this.p.x + s * ahead, az = this.p.z + c * ahead, mx = (this.p.x + this.t.x) / 2, mz = (this.p.z + this.t.z) / 2;
    this.aim.set(ax + (mx - ax) * 0.35, this.p.y + (this.t.y - this.p.y) * 0.5, az + (mz - az) * 0.35);
  }
  private inside(x: number, y: number, z: number, half: number, aspect: number): boolean {
    // the eye's own axes from eye > aim (no matrix, no allocation)
    let fx = this.aim.x - this.eye.x, fy = this.aim.y - this.eye.y, fz = this.aim.z - this.eye.z; const l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l;
    const h = Math.hypot(fx, fz) || 1, rx = fz / h, rz = -fx / h, ux = -fy * fx / h, uy = h, uz = -fy * fz / h;
    const dx = x - this.eye.x, dy = y - this.eye.y, dz = z - this.eye.z, dep = dx * fx + dy * fy + dz * fz;
    if (dep < 0.5) return false;
    this.ex.x = (dx * rx + dz * rz) / (dep * half * aspect); this.ex.y = (dx * ux + dy * uy + dz * uz) / (dep * half);
    return Math.abs(this.ex.x) <= LOCK_CAM.frame && Math.abs(this.ex.y) <= LOCK_CAM.frame;
  }
  private clear(world: AdventureWorld, u: number): boolean {
    this.to.x = this.p.x + (this.eye.x - this.p.x) * u; this.to.y = this.p.y + (this.eye.y - this.p.y) * u; this.to.z = this.p.z + (this.eye.z - this.p.z) * u;
    return world.clear(this.from, this.to);
  }
}
const FWD = new Vector3(0, 0, 1);
