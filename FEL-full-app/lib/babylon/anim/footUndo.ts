// footUndo — A LAYER'S TURN OF THE FOOT LASTS ONE FRAME (lane/foot-base, 2026-12-26).
//
// Four layers re-solve a leg and then turn the ankle back so the foot keeps its turn in the world: moveDip and ProtectSink (legSink),
// the posture layer (the foot's pitch) and footGlide. Each starts from what is on the ankle node. A clip that keys the foot rewrites the
// node every frame, so that start is the clip's. A clip that does NOT key it leaves the node as the last layer wrote it a frame ago, so
// each turn stacked on the one before: in 3v3 both ankles stood 85 to 133 degrees off their rest for half the frames measured, up to 180,
// the soles facing the camera. PostureLayer.base() knows its own last write, but not one written over it.
//
// So a layer that turns an ankle notes it here first, and before the next frame's animations every note is taken back, last one first: the
// clip (or, on a clip without foot keys, nothing) then writes onto the foot as it was. A node something else has written since is left
// alone. On a clip that keys the foot nothing changes, bit for bit: the clip writes over the restored value.
//
// Feel knob `anim.footUndo` (1 on; 0 = the turns stack, as before). Drawn only: no speed, timer, window, root or ball is read or written.
import { Quaternion } from '@babylonjs/core';
import type { Scene, TransformNode } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';

export const FOOT_UNDO_ON = 1;
export const footUndoOn = (): boolean => feel('anim.footUndo', FOOT_UNDO_ON) >= 0.5;

interface Note { n: TransformNode | null; pre: Quaternion; out: Quaternion }
interface Notes { list: Note[]; count: number }
const PER_SCENE = new WeakMap<Scene, Notes>();
const same = (a: Quaternion, b: Quaternion): boolean => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6 && Math.abs(a.z - b.z) < 1e-6 && Math.abs(a.w - b.w) < 1e-6;

function notesOf(scene: Scene): Notes {
  let s = PER_SCENE.get(scene);
  if (!s) {
    const made: Notes = { list: [], count: 0 }; s = made; PER_SCENE.set(scene, made);
    scene.onBeforeAnimationsObservable.add(() => takeBack(made), undefined, true);
  }
  return s;
}
function takeBack(s: Notes): void {
  for (let i = s.count - 1; i >= 0; i--) {
    const e = s.list[i], q = e.n?.rotationQuaternion;
    if (e.n && q && !e.n.isDisposed() && same(q, e.out)) q.copyFrom(e.pre);
    e.n = null;
  }
  s.count = 0;
}
/** The ankles a re-planting layer (footGlide, legSink) has turned: only on these can the posture layer's own turn be written over. */
const RETURNED = new WeakSet<TransformNode>();
function note(n: TransformNode, pre: Quaternion): void {
  const out = n.rotationQuaternion;
  if (!out || !footUndoOn()) return;
  const s = notesOf(n.getScene());
  let e = s.list[s.count];
  if (!e) { e = { n: null, pre: new Quaternion(), out: new Quaternion() }; s.list.push(e); }
  e.n = n; e.pre.copyFrom(pre); e.out.copyFrom(out); s.count++;
}
/** A re-planting layer has just turned the ankle `n`: the turn is for this frame only. `pre` is what was on it before (a copy, or a
 *  reference it no longer holds). */
export function noteFootTurn(n: TransformNode, pre: Quaternion): void { RETURNED.add(n); note(n, pre); }
/** The posture layer has just pitched the ankle `n`. It knows its own last write (PostureLayer.base), so alone on a foot it needs no undo
 *  and gets none (karate, the sprints, dance: bit for bit as before); under a re-planting layer its turn is taken back with that one's. */
export function notePostureFoot(n: TransformNode, pre: Quaternion): void { if (RETURNED.has(n)) note(n, pre); }
