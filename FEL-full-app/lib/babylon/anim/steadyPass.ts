// steadyPass — ONE BODY'S CLIP ENDING NO LONGER FREEZES ANOTHER BODY (lane/hoops-steps-2, 2026-12-30).
//
// The engine evaluates the running clips in one loop over one list, all bodies together. A clip that ends in the middle of that loop calls
// its end callback; the callback starts the next clip and stops the old ones; stopping a group takes its tracks (~80) OUT of the list the
// loop is walking. Everything after them moves up, the loop steps over as many, and those tracks are not evaluated that frame: a body, or
// half of one, stands still for a frame, and the blend that starts there starts from the wrong pose. Found in the 1v1: the rival's lunge
// ended on the frame after my jog began, my jog stood still for it, and the ball in my hand went up to 11 cm elsewhere.
//
// The same thing happens one floor down: a crossfade that is over takes its own observer off the scene's before-render list from inside that
// list's walk, at once, and the walk steps over the next observer: another body's crossfade lost that frame.
//
// Here the loop walks a copy: a track stopped during the pass is left out, one started during it is evaluated at the end, as the engine
// does, and an observer that takes itself off during a walk of the scene's frame lists leaves when the walk is over (it is not called again).
// Same tracks, same order, same time; nothing else of the engine's frame changes. Installed by the 1v1 and the 3v3 only, off with them.
// Knob `anim.steadyPassOn`, 1; 0 = the engine's own loop, exactly.
import type { Observable, Observer, Scene } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';

export const STEADY_PASS_ON = 1;
interface Track { _animate(time: number): boolean; readonly _runtimeAnimations: readonly unknown[]; disposeOnEnd: boolean }
interface Pass { _activeAnimatables: Track[]; _animate(dt?: number): void }
const INSTALLED = new WeakMap<Scene, () => void>();

/** Walk every running track once, whatever the end callbacks stop or start meanwhile. */
export function walkTracks(live: () => readonly Track[], time: number, copy: Track[]): void {
  const at = live(), n = at.length; copy.length = n; for (let i = 0; i < n; i++) copy[i] = at[i];
  for (let i = 0; i < n; i++) if (copy[i]._runtimeAnimations.length) copy[i]._animate(time);   // (emptied: stopped during this pass)
  const now = live(); let same = now.length === n; for (let i = 0; same && i < n; i++) same = now[i] === copy[i];
  if (same) { copy.length = 0; return; }
  const seen = new Set(copy); copy.length = 0;
  for (let i = 0; i < live().length;) { const t = live()[i]; if (seen.has(t)) { i++; continue; } seen.add(t); if (t._runtimeAnimations.length) t._animate(time); i = 0; }
}

interface List { _observers: Marked[]; _numObserversMarkedAsDeleted: number; _remove(o: Marked | null, count?: boolean): boolean; notifyObservers(...a: unknown[]): boolean }
type Marked = Observer<Scene> & { _willBeUnregistered: boolean };
/** A removal made while the list is being walked waits for the end of the walk. */
export function steadyList(list: Observable<Scene>, on: () => boolean): () => void {
  const l = list as unknown as List, remove = l._remove, notify = l.notifyObservers, due: Marked[] = []; let depth = 0;
  l._remove = (o, count = true) => {
    if (!depth || !count || !o || !on()) return remove.call(l, o, count);   // (count false: the engine moving it to the front or the back, which puts it in again itself)
    if (l._observers.indexOf(o) < 0) return false;
    if (!o._willBeUnregistered) { o._willBeUnregistered = true; l._numObserversMarkedAsDeleted++; }
    due.push(o); return true;
  };
  l.notifyObservers = (...a) => { depth++; try { return notify.apply(l, a); } finally { if (--depth === 0 && due.length) { for (const o of due) remove.call(l, o, true); due.length = 0; } } };
  return () => { delete (l as Partial<List>)._remove; delete (l as Partial<List>).notifyObservers; };
}

/** Put it on a scene (once); the returned call takes it off again. */
export function steadyPass(scene: Scene): () => void {
  const had = INSTALLED.get(scene); if (had) return had;
  const s = scene as unknown as Pass, own = Object.prototype.hasOwnProperty.call(scene, '_animate'), engine = s._animate, copy: Track[] = [];
  let live: Track[] | null = null;
  // the engine's loop is handed one stand-in; the stand-in puts the real list back and walks it (the engine's clock and its blending stay its own)
  const standIn: Track = { disposeOnEnd: false, _runtimeAnimations: [], _animate(time) { s._activeAnimatables = live!; walkTracks(() => s._activeAnimatables, time, copy); return true; } };
  s._animate = function (this: unknown, dt?: number): void {
    if (!s._activeAnimatables.length || feel('anim.steadyPassOn', STEADY_PASS_ON) < 0.5) { engine.call(scene, dt); return; }
    const list = live = s._activeAnimatables; const hand = s._activeAnimatables = [standIn];
    try { engine.call(scene, dt); } finally { if (s._activeAnimatables === hand) s._activeAnimatables = list; live = null; }
  };
  const isOn = (): boolean => feel('anim.steadyPassOn', STEADY_PASS_ON) >= 0.5;
  const lists = [scene.onBeforeAnimationsObservable, scene.onAfterAnimationsObservable, scene.onBeforeRenderObservable, scene.onAfterRenderObservable].map((l) => steadyList(l, isOn));
  const off = (): void => { if (INSTALLED.get(scene) !== off) return; for (const f of lists) f(); INSTALLED.delete(scene); if (own) s._animate = engine; else delete (s as Partial<Pass>)._animate; };
  INSTALLED.set(scene, off); return off;
}
