// The hips come down and the feet stay, for the floor check (cleanRigging.ts), which every body on screen runs every frame.
//
// anim/legSink.ts does the same for any rig: it works in the world, so it refreshes a joint's world matrix some thirty times a body. With a thigh that
// hangs straight on the hips, a shin on the thigh and a foot on the shin (every body here), all of it can be done in the hips' own space, where the three
// turns say where everything is: no matrix until the end. (lane/art-on, 2026-12-29: 3v3 and the Dunk had become 7 to 8 percent slower on a phone.)
import { Matrix, Quaternion, type TransformNode, Vector3 } from '@babylonjs/core';
import { noteTurn } from '../anim/footUndo';
import { kneePoleToRef } from '../anim/legSink';
import { matrixUnder } from '../anim/oneMatrix';
import { solveTwoBoneToRef } from '../anim/TwoBoneIK';

export interface LiftLeg { hip: TransformNode; knee: TransformNode; ankle: TransformNode; pole?: Vector3 | null }

const plain = (n: TransformNode): boolean => !!n.rotationQuaternion && Math.abs(n.scaling.x - 1) + Math.abs(n.scaling.y - 1) + Math.abs(n.scaling.z - 1) < 1e-3;
/** Can this leg be solved in the hips' space? (joint on joint, no joint stretched) */
export function plainLeg(hips: TransformNode, l: LiftLeg): boolean {
  return l.hip.parent === hips && l.knee.parent === l.hip && l.ankle.parent === l.knee && plain(l.hip) && plain(l.knee) && !!l.ankle.rotationQuaternion;
}

const _inv = new Matrix(), _d = new Vector3(), _fwd = new Vector3(), _k = new Vector3(), _a = new Vector3(), _t = new Vector3(), _bend = new Vector3(), _pole = new Vector3();
const _hk = new Quaternion(), _hka = new Quaternion(), _sHip = new Quaternion(), _sKnee = new Quaternion(), _q = new Quaternion(), _i = new Quaternion();
/** The legs of `hips` bent for hips that came `down` metres (world): each ankle where it was before that, each foot turned as it was. Call it with the
 *  hips already down and their world matrix fresh. `fwd`: the body's front (world), the side a knee without one bends to. */
export function bendLegsUnder(hips: TransformNode, legs: readonly LiftLeg[], down: number, fwd: Vector3): void {
  hips.getWorldMatrix().invertToRef(_inv); Vector3.TransformNormalToRef(_t.set(0, down, 0), _inv, _d); Vector3.TransformNormalToRef(fwd, _inv, _fwd).normalize();
  for (const l of legs) {
    const qh = l.hip.rotationQuaternion!, qk = l.knee.rotationQuaternion!, qa = l.ankle.rotationQuaternion!, h = l.hip.position;
    qh.multiplyToRef(qk, _hk); _hk.multiplyToRef(qa, _hka);
    l.knee.position.applyRotationQuaternionToRef(qh, _k).addInPlace(h); l.ankle.position.applyRotationQuaternionToRef(_hk, _a).addInPlace(_k);
    _a.addToRef(_d, _t);
    _bend.set(_k.x - (h.x + _t.x) / 2, _k.y - (h.y + _t.y) / 2, _k.z - (h.z + _t.z) / 2);
    kneePoleToRef(_bend, l.pole ?? null, _fwd, _pole); (l.pole ??= new Vector3()).copyFrom(_pole);
    solveTwoBoneToRef(h, _k, _a, _t, _pole, _sHip, _sKnee);
    // the thigh by its own turn; the shin by its own first, then the thigh's; the foot by neither (fresh objects: a clip may hold the old ones)
    const thigh = _sHip.multiply(qh); Quaternion.InverseToRef(qh, _i); _i.multiplyToRef(_sKnee, _q); const shin = _q.multiply(_hk);
    thigh.multiplyToRef(shin, _q); Quaternion.InverseToRef(_q, _i);
    l.hip.rotationQuaternion = thigh; l.knee.rotationQuaternion = shin; l.ankle.rotationQuaternion = _i.multiply(_hka); noteTurn(l.ankle, qa);
    matrixUnder(l.hip); matrixUnder(l.knee); matrixUnder(l.ankle);   // the layers after this one read them
  }
}
