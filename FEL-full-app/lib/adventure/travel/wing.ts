/**
 * YOUR PARTNER IN THE AIR (lane/travel, slice 4; the owner, 2026-12-28: "flight with partner"). Pure: no Babylon.
 *
 * Whistle in the air or in flight and your partner flies in from behind and below, takes your pace, and flies beside you. Whistle again and
 * it comes under you: you ride it, in the air and down on the ground at its run. Once more and you are off, and it is beside you again.
 *
 * IT NEVER MOVES YOU. You keep flying your own flight (movement's `flow`); it matches you, so there is no speed to hand over, nothing to
 * snap and nothing to fall off. It is not the Adventure's partner system either: no brain, no fight, no fusion, nothing written to the save.
 * Until you whistle there is no partner in the city, and nothing is built or drawn for one.
 */
import type { Vec3 } from '@/lib/babylon/adventure/contracts';

/** assumption: first cuts, by nobody's feel yet. [TUNE] */
export const WING = {
  /** Where it comes from: this far behind and below. */
  fromBack: 30, fromDown: 8,
  /** Its place beside you: right, back (ahead of you: minus), up. Wider than this it is outside an upright phone's picture. */
  right: 1.7, back: -0.8, up: 0.3,
  /** How fast it closes on its place (1/s), and the most it flies faster than you to do it (m/s). */
  close: 2.6, over: 26,
  /** Close enough to count as beside you (m). */
  arrived: 0.8,
  /** Coming under you, and off again (s). */
  mountSec: 0.45,
  /** On the ground: its run with you on its back (m/s; the Adventure's mount without a definition runs 11), and how long it waits by you. */
  runTop: 12, waitSec: 5,
  /** Leaving: up and away for this long. */
  leaveSec: 2.2,
  /** On a phone, with your partner out, the people on the street are not drawn from this height (m). */
  peopleHiddenM: 10,
  /** Your feet above its feet (m). */
  seat: 0.62,
} as const;

export type WingMode = 'away' | 'coming' | 'beside' | 'carry' | 'leaving';
export interface WingRider { pos: Vec3; vel: Vec3; facingYaw: number; state: string; grounded: boolean }

export class Wing {
  mode: WingMode = 'away';
  readonly pos: Vec3 = { x: 0, y: 0, z: 0 };
  readonly vel: Vec3 = { x: 0, y: 0, z: 0 };
  yaw = 0;
  /** 0 beside, 1 under you. */
  under = 0;
  private t = 0;
  private wait = 0;

  constructor(private readonly groundY: (x: number, z: number) => number | null) {}

  get carrying(): boolean { return this.mode === 'carry'; }
  get here(): boolean { return this.mode !== 'away'; }
  /** The ground pace with you on its back, or undefined. */
  rideTop(): number | undefined { return this.mode === 'carry' ? WING.runTop : undefined; }

  /** The whistle: come; then under me; then off. */
  whistle(me: WingRider): void {
    if (this.mode === 'away' || this.mode === 'leaving') {
      if (this.mode === 'away') {
        const s = Math.sin(me.facingYaw), c = Math.cos(me.facingYaw);
        this.pos.x = me.pos.x - s * WING.fromBack; this.pos.z = me.pos.z - c * WING.fromBack;
        this.pos.y = Math.max(me.pos.y - WING.fromDown, (this.groundY(this.pos.x, this.pos.z) ?? -Infinity) + 1);
        this.vel.x = me.vel.x; this.vel.y = 0; this.vel.z = me.vel.z; this.yaw = me.facingYaw; this.under = 0;
      }
      this.mode = 'coming'; this.wait = 0;
    } else this.mode = this.mode === 'carry' ? 'beside' : 'carry';
  }

  /** The world round you was changed (world.seams): it comes along at your side, or under you, as it was. */
  shift(d: { x: number; y: number; z: number }): void { this.pos.x += d.x; this.pos.y += d.y; this.pos.z += d.z; }

  sendAway(): void { if (this.mode !== 'away') { this.mode = 'leaving'; this.t = 0; } }

  step(me: WingRider, dt: number): void {
    if (this.mode === 'away' || !(dt > 0)) return;
    if (this.mode === 'leaving') {
      this.t += dt;
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw), sp = 14 + 10 * this.t;
      this.vel.x = s * sp; this.vel.z = c * sp; this.vel.y = 6 + 4 * this.t;
      this.pos.x += this.vel.x * dt; this.pos.y += this.vel.y * dt; this.pos.z += this.vel.z * dt;
      if (this.t >= WING.leaveSec) this.mode = 'away';
      return;
    }
    // under you or beside you, one eased way between them
    const to = this.mode === 'carry' ? 1 : 0;
    this.under += Math.max(-dt / WING.mountSec, Math.min(dt / WING.mountSec, to - this.under));
    const u = this.under * this.under * (3 - 2 * this.under);
    const s = Math.sin(me.facingYaw), c = Math.cos(me.facingYaw), r = WING.right * (1 - u), b = WING.back * (1 - u);
    let ty = me.pos.y + (me.grounded ? 0 : WING.up) * (1 - u) - (me.grounded ? 0 : WING.seat) * u;
    const tx = me.pos.x + c * r - s * b, tz = me.pos.z - s * r - c * b;
    const g = this.groundY(tx, tz);
    if (g !== null && u < 1 && ty < g) ty = g;
    if (u >= 1 && this.mode === 'carry') {   // you are on it: it is where you are, exactly
      this.vel.x = me.vel.x; this.vel.y = me.vel.y; this.vel.z = me.vel.z;
      this.pos.x = tx; this.pos.y = ty; this.pos.z = tz;
    } else {
      // your velocity, and what closes the gap on top of it, capped
      let ex = tx + me.vel.x * dt - this.pos.x, ey = ty + me.vel.y * dt - this.pos.y, ez = tz + me.vel.z * dt - this.pos.z;
      const rate = this.under > 0 ? 14 : WING.close, d = Math.hypot(ex, ey, ez), k = d > 1e-6 ? Math.min(rate * d, WING.over) / d : 0;
      ex *= k; ey *= k; ez *= k;
      this.vel.x = me.vel.x + ex; this.vel.y = me.vel.y + ey; this.vel.z = me.vel.z + ez;
      this.pos.x += this.vel.x * dt; this.pos.y += this.vel.y * dt; this.pos.z += this.vel.z * dt;
      if (this.mode === 'coming' && d < WING.arrived) this.mode = 'beside';
    }
    const want = Math.hypot(this.vel.x, this.vel.z) > 1 && this.under < 1 ? Math.atan2(this.vel.x, this.vel.z) : me.facingYaw;
    this.yaw += Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)) * Math.min(1, 9 * dt);
    // you are walking about: it waits a little, then goes its way
    this.wait = me.grounded && this.mode !== 'carry' ? this.wait + dt : 0;
    if (this.wait > WING.waitSec) this.sendAway();
  }
}
