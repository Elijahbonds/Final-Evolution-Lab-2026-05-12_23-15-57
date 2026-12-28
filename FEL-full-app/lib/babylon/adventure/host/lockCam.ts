/**
 * lane/lock-swarm (combat.lockCam, ships 0): the view while an enemy is locked.
 *
 * WHAT WAS WRONG (measured, docs/FEEL-PANEL.md): player and enemy both in the picture 78% of the time on a wide screen and 50% on an upright
 * phone; a flick to the next enemy also swung the view by 46 to 65 degrees; a new target turned it at up to 19 rad/s.
 * WHAT IT DOES. The eye sits behind the player on the line to the enemy, a little to the right (upright: higher instead, where there is
 * room), and steps back until both fit. It turns at an even pace, never faster than `turnMax`, and waits while the player's own stick asks
 * for the other way. A stick held (not flicked) looks round and the view comes home once it is let go. Something solid behind the player:
 * the eye first swings, or changes shoulder, to the side with more room; what is still blocked brings it in at once and lets it out slowly.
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
  blendInSec: 0.35, blendOutSec: 0.45, wallRoom: 0.35, wallOut: 1.6, floorM: 0.45, nearest: 3, nearestUp: 1.1,
  /** Blocked behind: the swings tried, radians each way; what a radian must win in metres; the furthest an upright screen swings (seen from the side, the two do not fit in it); how often it is looked at; how fast it goes. */
  swings: [0, 0.35, 0.7, 1, 1.25], swingCostM: 1, swingUpright: 0.35, swingEverySec: 0.1, swingRate: 2.2, shoulderRate: 4,
  /** The side it swung to is kept unless the other wins this many metres: going over means passing through the narrow middle. */
  sideKeepM: 1.8,
  /** Squeezed, the lens opens by up to this many radians when it cannot hold both, and closes again with the room. */
  wider: 0.36, widerRate: 5,
  /** The eye is never nearer to the chest than this: with no room behind it goes over the head. */
  clearOfBody: 1.8,
  /** Squeezed: the point of you that stays in the picture, metres above the chest (the shoulders). */
  squeezeAt: 0.2,
} as const;

const wrap = (a: number): number => { let d = a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const ease = (k: number, dt: number): number => 1 - Math.exp(-k * Math.max(0, dt));

export class LockCam {
  /** 0 = the director's view, 1 = this one. */
  w = 0;
  /** Radians the mode adds to its lens after this (0 unless the eye is squeezed against something). */
  fov = 0;
  private started = false;
  private yaw = 0; private yawVel = 0; private orbit = 0; private lift = 0; private held = 0; private idle = 9;
  private dist: number = LOCK_CAM.distance; private wall = 1; private up = 0; private restY = 0;
  private swing = 0; private swingTo = 0; private hand = 1; private handTo = 1; private lookIn = 0; private pitch = 0; private side = 0; private gap = 0; private tall = 0; private top = 0;
  private readonly p = new Vector3(); private readonly t = new Vector3();
  private readonly dirEye = new Vector3(); private readonly dirAim = new Vector3(); private saved = false;
  private readonly eye = new Vector3(); private readonly aim = new Vector3(); private readonly tmp = new Vector3();
  private readonly from: Vec3 = { x: 0, y: 0, z: 0 }; private readonly to: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly ex = { x: 0, y: 0 };

  /** Is the right stick this view's (and not the director's)? */
  get active(): boolean { return this.w > 0; }
  reset(): void { this.w = 0; this.fov = 0; this.started = false; this.saved = false; this.wall = 1; }

  /** Before the director's update: its own eye back, so it never learns that anything was laid over it. */
  before(cam: TargetCamera): void {
    if (!this.saved) return;
    cam.position.copyFrom(this.dirEye); cam.setTarget(this.tmp.copyFrom(this.dirAim)); this.saved = false;
  }

  /** After it. `target` null = no lock (the view glides back). `aspect` = width over height. */
  after(cam: TargetCamera, me: AdventureActor, target: AdventureActor | null, world: AdventureWorld, look: { x: number; y: number }, aspect: number, dt: number): void {
    const C = LOCK_CAM, on = target !== null && lockCamOn();
    if (!on && this.w <= 0) { this.started = false; this.fov = 0; return; }
    this.w = Math.max(0, Math.min(1, this.w + (on ? dt / C.blendInSec : -dt / C.blendOutSec)));
    if (this.w <= 0) { this.started = false; this.fov = 0; return; }
    this.dirEye.copyFrom(cam.position); this.dirAim.copyFrom(cam.getTarget()); this.saved = true;
    const upright = Math.max(0, Math.min(1, (1.15 - aspect) / 0.5));
    if (!this.started) {
      this.started = true; cam.getDirectionToRef(FWD, this.tmp); this.yaw = Math.atan2(this.tmp.x, this.tmp.z);
      this.yawVel = 0; this.orbit = 0; this.lift = 0; this.held = 0; this.idle = 9; this.wall = 1; this.up = 0; this.restY = 0; this.swing = 0; this.swingTo = 0; this.hand = 1; this.handTo = 1; this.lookIn = 0;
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
      this.top = target.pos.y + Math.min(target.height * 0.95, 4); big = Math.max(0, target.height - 2); gap = Math.hypot(target.pos.x - me.pos.x, target.pos.z - me.pos.z);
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
    this.pitch = pitch; this.side = side; this.gap = gap; this.tall = upright;
    let need = C.distance + gap * C.perMetre + big * C.bossPerMetre;
    const half = Math.tan(cam.fov / 2);
    for (let k = 0; k < 7 && need < C.distMax; k++) {
      this.place(need, this.swing, this.hand);
      if (this.inside(this.p.x, me.pos.y + 0.1, this.p.z, half, aspect) && this.inside(this.t.x, this.t.y, this.t.z, half, aspect)) break;
      need = Math.min(C.distMax, need * 1.14);
    }
    this.dist += (need - this.dist) * ease(C.distEase, dt);

    // walls: to the open side, then in at once and out slowly; never under the floor
    this.from.x = this.p.x; this.from.y = this.p.y; this.from.z = this.p.z;
    if (!world.clear(this.from, this.from)) { this.from.x += Math.sin(this.restY) * 0.3; this.from.z += Math.cos(this.restY) * 0.3; }   // pressed against it: look from a step off it
    if ((this.lookIn -= dt) <= 0) { this.lookIn = C.swingEverySec; this.findRoom(world); }
    const ds = this.swingTo - this.swing, dh = this.handTo - this.hand, ms = C.swingRate * dt, mh = C.shoulderRate * dt;
    this.swing += Math.max(-ms, Math.min(ms, ds)); this.hand += Math.max(-mh, Math.min(mh, dh));
    this.place(this.dist, this.swing, this.hand);
    const free = this.free(world);
    this.wall = free < this.wall ? free : Math.min(free, this.wall + C.wallOut * dt);
    const u = this.wall;
    this.eye.x = this.p.x + (this.eye.x - this.p.x) * u; this.eye.y = this.p.y + (this.eye.y - this.p.y) * u; this.eye.z = this.p.z + (this.eye.z - this.p.z) * u;
    // squeezed close: up and over the shoulder, as far as it is open above, so your own back never fills the picture
    const squeeze = 1 - (u * this.dist) / C.nearest;
    const near = u * this.dist, over = near < C.clearOfBody ? Math.sqrt(C.clearOfBody * C.clearOfBody - near * near) : 0;
    this.up += (Math.max(squeeze > 0 ? squeeze * C.nearestUp : 0, over) - this.up) * ease(near < 0.8 ? 30 : 9, dt);
    if (this.up > 0.02) {
      const y0 = this.eye.y, k = (this.up / C.nearestUp) * C.wallRoom;
      this.eye.x += Math.sin(this.yaw) * k; this.eye.z += Math.cos(this.yaw) * k; this.eye.y += this.up;   // the wall is behind: a hand's width off it
      if (!this.clear(world, 1)) this.eye.y = y0;
    }
    const gy = world.groundY(this.eye.x, this.eye.z);
    if (gy !== null && gy < this.p.y + 0.5 && this.eye.y < gy + C.floorM) this.eye.y = gy + C.floorM;
    // squeezed: look down by the middle of the angle between your shoulders and the enemy, so both stay in the picture; if the lens cannot
    // hold both, the enemy stays and as much of you as fits
    let more = 0;
    if (this.up > 0.02) {
      const ax = this.aim.x - this.eye.x, az = this.aim.z - this.eye.z, al = Math.hypot(ax, az) || 1, sy = ax / al, cy = az / al, k = Math.min(1, (this.up / C.nearestUp) * 2.5);
      const dp = Math.max(0.25, (this.p.x - this.eye.x) * sy + (this.p.z - this.eye.z) * cy), dt2 = Math.max(0.6, (this.t.x - this.eye.x) * sy + (this.t.z - this.eye.z) * cy);
      const down = Math.atan2(this.eye.y - this.p.y - C.squeezeAt, dp), foe = Math.atan2(this.eye.y - this.top, dt2), lens = cam.fov - this.fov;
      more = Math.max(0, Math.min(C.wider, (down - foe) / C.frame - lens)) * k;
      const mid = foe + Math.min((cam.fov * C.frame) / 2, (down - foe) / 2);
      this.aim.y += (this.eye.y - Math.tan(Math.max(-0.6, Math.min(1.2, mid))) * al - this.aim.y) * k;
    }
    this.fov += ((on ? more : 0) - this.fov) * ease(C.widerRate, dt);

    const s = this.w * this.w * (3 - 2 * this.w);
    cam.position.set(this.dirEye.x + (this.eye.x - this.dirEye.x) * s, this.dirEye.y + (this.eye.y - this.dirEye.y) * s, this.dirEye.z + (this.eye.z - this.dirEye.z) * s);
    this.tmp.set(this.dirAim.x + (this.aim.x - this.dirAim.x) * s, this.dirAim.y + (this.aim.y - this.dirAim.y) * s, this.dirAim.z + (this.aim.z - this.dirAim.z) * s);
    cam.setTarget(this.tmp);
  }

  /** How much of the way from the player to the eye is open, less a hand's width; 1 = all of it. */
  private free(world: AdventureWorld): number {
    if (this.clear(world, 1)) return 1;
    let lo = 0, hi = 1; for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2; if (this.clear(world, m)) lo = m; else hi = m; }
    return Math.max(0.02, lo - LOCK_CAM.wallRoom / Math.max(1, this.dist));
  }
  /** Which swing and which shoulder leave room enough (`nearest`; more than that is not worth a swing; the way it stands now is kept unless another is clearly better). */
  private findRoom(world: AdventureWorld): void {
    const C = LOCK_CAM; this.place(this.dist, 0, 1);
    if (this.free(world) >= 1) { this.swingTo = 0; this.handTo = 1; return; }
    let best = -Infinity, bs = 0, bh = 1;
    const far = C.swings[C.swings.length - 1], most = far + (C.swingUpright - far) * this.tall + 1e-6;
    for (let i = 0; i < C.swings.length && C.swings[i] <= most; i++) for (let d = i ? -1 : 1; d <= 1; d += 2) for (let h = -1; h <= 1; h += 2) {
      const sw = C.swings[i] * d; this.place(this.dist, sw, h);
      const v = Math.min(C.nearest, this.free(world) * this.dist) - Math.abs(sw) * C.swingCostM + (sw === this.swingTo && h === this.handTo ? 0.4 : 0) + (sw * this.swingTo > 0 ? C.sideKeepM : 0) + (h > 0 ? 0.1 : 0);
      if (v > best) { best = v; bs = sw; bh = h; }
    }
    this.swingTo = bs; this.handTo = bh;
  }

  /** Eye and aim for a distance: the aim is part of the way to the enemy along the view, so near fights sit in the middle. `swing` = the eye
   *  round the player off the line, `hand` = which shoulder (1 right, -1 left). */
  private place(d: number, swing: number, hand: number): void {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), flat = Math.cos(this.pitch) * d, side = this.side * hand, ahead = Math.min(5, this.gap * 0.5), es = Math.sin(this.yaw + swing), ec = Math.cos(this.yaw + swing);
    this.eye.set(this.p.x - es * flat + ec * side, this.p.y + Math.sin(this.pitch) * d, this.p.z - ec * flat - es * side);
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
