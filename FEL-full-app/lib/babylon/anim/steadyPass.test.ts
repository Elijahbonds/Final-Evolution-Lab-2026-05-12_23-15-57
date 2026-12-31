import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { Animation, AnimationGroup, NullEngine, Quaternion, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import { STEADY_PASS_ON, steadyPass } from './steadyPass';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';

const setFeel = (id: string, v: number): void => { setFeelUser(true); setFeelSession(null); setFeelOverride(id, v); }, resetFeel = (): void => resetFeelForTests();

const BONES = 12;
/** Two bodies: the rival's one-shot ends on frame 5 and its end callback stops it (and a loop trailing under it) and starts his run; my jog, started after his, plays on. */
function game(install: boolean) {
  const engine = new NullEngine(), scene = new Scene(engine); const off = install ? steadyPass(scene) : () => {};
  const body = (n: string) => Array.from({ length: BONES }, (_, i) => { const t = new TransformNode(`${n}${i}`, scene); t.rotationQuaternion = Quaternion.Identity(); return t; });
  const clip = (name: string, nodes: TransformNode[], frames: number) => { const g = new AnimationGroup(name, scene); nodes.forEach((n, i) => { const a = new Animation(name, 'rotationQuaternion', 60, Animation.ANIMATIONTYPE_QUATERNION, Animation.ANIMATIONLOOPMODE_CYCLE); a.setKeys([{ frame: 0, value: Quaternion.Identity() }, { frame: frames, value: Quaternion.RotationAxis(Vector3.Up(), 1 + i * 0.01) }]); g.addTargetedAnimation(a, n); }); return g; };
  const me = body('me'), foe = body('foe'), under = clip('under', foe, 40), lunge = clip('lunge', foe, 5), run = clip('run', foe, 60), jog = clip('jog', me, 60);
  under.start(true); lunge.start(false); jog.start(true); let ends = 0;
  lunge.onAnimationGroupEndObservable.add(() => { ends++; run.start(true); lunge.stop(true); under.stop(true); });
  const step = (): number => { const b = me.map((n) => n.rotationQuaternion!.y); (scene as unknown as { _animate(dt: number): void })._animate(1000 / 60); return me.filter((n, i) => n.rotationQuaternion!.y === b[i]).length; };
  return { scene, off, step, foe, me, run, get ends() { return ends; }, live: () => (scene as unknown as { _activeAnimatables: unknown[] })._activeAnimatables.length };
}
afterEach(() => resetFeel());

describe('steadyPass: a clip ending on one body does not freeze another (lane/hoops-steps-2)', () => {
  it('the engine alone: my bones miss the frame his lunge ends on (the control)', () => {
    const g = game(false); g.step(); const still = Array.from({ length: 10 }, () => g.step()); expect(g.ends).toBe(1); expect(Math.max(...still)).toBeGreaterThan(0);
  });
  it('with it, every bone of mine moves on every frame; his run starts, his old clips are gone', () => {
    const g = game(true); g.step(); expect(Array.from({ length: 10 }, () => g.step())).toEqual(Array(10).fill(0)); expect(g.ends).toBe(1); expect(g.run.isPlaying).toBe(true); expect(g.live()).toBe(BONES * 2);
  });
  it('my pose does not know when his clip ends: the same to the last digit beside a game where it never does', () => {
    const a = game(true), b = game(true); b.scene.animationGroups.find((x) => x.name === 'lunge')!.stop(true);
    for (let i = 0; i < 20; i++) { a.step(); b.step(); expect(a.me.map((n) => n.rotationQuaternion!.asArray())).toEqual(b.me.map((n) => n.rotationQuaternion!.asArray())); }
  });
  it('an observer that takes itself off inside the walk: the engine alone skips the next one; with it nobody is skipped, and it is gone after', () => {
    const run = (install: boolean) => { const g = game(false); if (install) steadyPass(g.scene); const L = g.scene.onBeforeRenderObservable, was = L.observers.length; let mine = 0, his = 0, late = 0;
      const h = L.add(() => { if (++his === 2) { h!.remove(); after.remove(); } })!; L.add(() => { mine++; }); const after = L.add(() => { late++; })!; L.add(() => { mine += 100; });
      for (let i = 0; i < 4; i++) L.notifyObservers(g.scene); return { mine, his, late, left: L.observers.length - was }; };
    expect(run(false)).toEqual({ mine: 403, his: 2, late: 1, left: 2 }); expect(run(true)).toEqual({ mine: 404, his: 2, late: 1, left: 2 });
  });
  it('moving an observer to the back inside a walk still moves it, once', () => {
    const g = game(false); steadyPass(g.scene); const L = g.scene.onBeforeRenderObservable, seen: string[] = []; const a = L.add(() => { seen.push('a'); if (seen.length === 1) L.makeObserverBottomPriority(a!); }); L.add(() => { seen.push('b'); }); L.notifyObservers(g.scene); seen.length = 5; seen.fill('');
    L.notifyObservers(g.scene); expect(seen.slice(5)).toEqual(['b', 'a']);
  });
  it('knob 0 and after off(): the engine\'s own loop; two installs are one; a stopped scene keeps its list', () => {
    expect(STEADY_PASS_ON).toBe(1); setFeel('anim.steadyPassOn', 0); const g = game(true), h = game(false); for (let i = 0; i < 12; i++) expect(g.step()).toBe(h.step()); resetFeel();
    const k = game(true); expect(steadyPass(k.scene)).toBe(k.off); k.scene.animationsEnabled = false; const n = k.live(); k.step(); expect(k.live()).toBe(n);
    k.off(); expect(Object.prototype.hasOwnProperty.call(k.scene, '_animate')).toBe(false); expect(Object.prototype.hasOwnProperty.call(k.scene.onBeforeRenderObservable, '_remove')).toBe(false); k.off();
  });
  it('only the 1v1 and the 3v3 put it on', () => {
    const dir = path.join(__dirname, '..'), hits: string[] = [];
    const walk = (d: string): void => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) && e.name !== 'steadyPass.ts' && fs.readFileSync(p, 'utf8').includes("steadyPass(")) hits.push(e.name); } };
    walk(dir); expect(hits.sort()).toEqual(['OneVOneMode.ts', 'ThreeVThreeMode.ts']);
  });
});
