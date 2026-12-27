// armRoom — the drawn body hangs a little lower through a slam, so the arm that carries the ball has room to be long
// (lane/motion-bar, 2026-12-25; owner's own video: at the rim his arm is almost straight and the ball is well over his head).
//
// The contest's jump is higher than a real one (tuned, untouched), so at the slam the head is at the net and the arm that reaches the
// ring is folded. The body's root, the ball, the rim, the slam window and the hang all stay as they are: only the hips of the drawn
// body are lowered inside the root, by no more than MAX_M, eased in from the top of the jump. Once the ball is down it is given back in
// step with the fall (`givenBack`), so the body only ever goes down and the feet meet the floor where they always did.
import { Matrix, Vector3 } from '@babylonjs/core';
import type { TransformNode } from '@babylonjs/core';
import { AdditiveScalar } from './AdditiveTrack';

/** The most the drawn body is lowered (m), the share of the arm's length it makes room for, and how fast it comes (s, twice eased). */
export const ARM_ROOM = { maxM: 0.4, reach: 0.93, inSec: 0.075 } as const;

/** What is left of a body lowered by `drop` with its root at `fromY`, now that the root has come down to `y`: none at the floor. Pure. */
export const givenBack = (drop: number, fromY: number, y: number): number => (fromY > 0.05 ? drop * Math.min(1, Math.max(0, y / fromY)) : 0);

/** How far down (m) a shoulder has to come for an arm `armLen` long to reach `want` at `reach` of its length. 0 when it is long already. Pure. */
export function roomFor(shoulder: { x: number; y: number; z: number }, want: { x: number; y: number; z: number }, armLen: number, a = ARM_ROOM): number {
  const L = armLen * a.reach, h2 = (want.x - shoulder.x) ** 2 + (want.z - shoulder.z) ** 2;
  if (!(h2 < L * L)) return 0;
  return Math.max(0, Math.min(a.maxM, Math.sqrt(L * L - h2) - (want.y - shoulder.y)));
}

/** The hips' own part: eased toward `want` metres a frame at a time, added to the clip's value and taken off again to the last bit. */
export class ArmRoom {
  private readonly x = new AdditiveScalar(); private readonly y = new AdditiveScalar(); private readonly z = new AdditiveScalar();
  private readonly inv = new Matrix(); private readonly v = new Vector3();
  private on = false;
  private mid = 0;
  /** Metres the body is lowered by now. */
  drop = 0;
  /** Put the clip's own hips back (to measure the arm without this part; `step` adds it again). */
  lift(hips: TransformNode): void { if (this.on) { const p = hips.position; p.set(this.x.baseFor(p.x), this.y.baseFor(p.y), this.z.baseFor(p.z)); hips.computeWorldMatrix(true); } }
  /** One frame toward `want`; `exact`: be there (the way down, where `givenBack` is already smooth). */
  step(hips: TransformNode, want: number, dt: number, exact = false): void {
    const goal = Math.max(0, want), k = exact ? 1 : 1 - Math.exp(-Math.max(0, dt) / ARM_ROOM.inSec);
    this.mid += (goal - this.mid) * k; this.drop += (this.mid - this.drop) * k;
    if (this.drop < 1e-3 && goal === 0) this.mid = this.drop = 0;
    if (this.drop === 0 && !this.on) return;
    const p = hips.position, bx = this.x.baseFor(p.x), by = this.y.baseFor(p.y), bz = this.z.baseFor(p.z), parent = hips.parent as TransformNode | null;
    this.v.set(0, -this.drop, 0);
    if (parent) { parent.computeWorldMatrix(true).invertToRef(this.inv); Vector3.TransformNormalToRef(this.v, this.inv, this.v); }
    p.set(bx + this.v.x, by + this.v.y, bz + this.v.z);
    this.x.wrote(p.x); this.y.wrote(p.y); this.z.wrote(p.z); this.on = this.drop > 0;
    hips.computeWorldMatrix(true);
  }
  /** Gone at once (a new attempt, a body just placed). */
  reset(): void { this.mid = this.drop = 0; }
}
