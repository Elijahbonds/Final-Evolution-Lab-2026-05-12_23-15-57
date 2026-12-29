// footUndo — A LAYER'S TURN OF A FOOT OR A HAND LASTS ONE FRAME (lane/foot-base and lane/hand-base, 2026-12-26).
//
// The layers that re-solve a leg or an arm (legSink for moveDip, LocoAccent and ProtectSink; footGlide) turn the ankle or the hand back
// afterwards, so it keeps its turn in the world. Each starts from what is on the node. A clip that keys the bone rewrites it every frame,
// so that start is the clip's. A clip that does NOT key it (no hoops clip measured keys a foot, none keys a hand) leaves the node as the
// layers wrote it a frame ago, so each turn stacked on the one before: in 1v1 and 3v3 both ankles went right round, the soles facing the
// camera, and the hands turned over against the forearm until the wrist drew as a point.
//
// So before such a layer writes, it notes the node here; the FIRST note of a frame keeps what was on it, and before the next frame's
// animations that is put back, whatever was written since (the posture layer pitches a foot after the dip, the wrist layer flexes a hand
// after the crouch: both know their own last write, and find it, or the clip's value, again). On a clip that keys the bone nothing
// changes: the clip writes over the restored value.
//
// Feel knob `anim.footUndo` (1 on; 0 = the turns stack, as before). Drawn only: no speed, timer, window, root or ball is read or written.
import { Quaternion } from '@babylonjs/core';
import type { Scene, TransformNode } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';

export const FOOT_UNDO_ON = 1;
export const footUndoOn = (): boolean => feel('anim.footUndo', FOOT_UNDO_ON) >= 0.5;

interface Note { n: TransformNode | null; pre: Quaternion }
interface Notes { list: Note[]; count: number }
const PER_SCENE = new WeakMap<Scene, Notes>();

function notesOf(scene: Scene): Notes {
  let s = PER_SCENE.get(scene);
  if (!s) {
    const made: Notes = { list: [], count: 0 }; s = made; PER_SCENE.set(scene, made);
    scene.onBeforeAnimationsObservable.add(() => putBack(made));   // added on the first note, so after the layers that put their own drawn pose back
  }
  return s;
}
function putBack(s: Notes): void {
  for (let i = 0; i < s.count; i++) {
    const e = s.list[i];
    if (e.n && !e.n.isDisposed()) e.n.rotationQuaternion?.copyFrom(e.pre);
    e.n = null;
  }
  s.count = 0;
}
/** A re-solving layer has just turned the ankle or hand `n`: `pre` is what was on it before. */
export function noteTurn(n: TransformNode, pre: Quaternion): void {
  if (!footUndoOn()) return;
  const s = notesOf(n.getScene());
  for (let i = 0; i < s.count; i++) if (s.list[i].n === n) return;   // the first note of the frame stands
  let e = s.list[s.count];
  if (!e) { e = { n: null, pre: new Quaternion() }; s.list.push(e); }
  e.n = n; e.pre.copyFrom(pre); s.count++;
}
/** What `n` carried before the first layer turned it this frame (null: no layer has). */
export function notedTurn(n: TransformNode): Quaternion | null {
  const s = PER_SCENE.get(n.getScene()); if (!s) return null;
  for (let i = 0; i < s.count; i++) if (s.list[i].n === n) return s.list[i].pre;
  return null;
}
