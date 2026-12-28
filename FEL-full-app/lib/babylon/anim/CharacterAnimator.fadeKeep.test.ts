// ANIM-WIRING (2026-12-28): A FADE CUT SHORT NEVER SHOWS A POSE NO CLIP HOLDS (CharacterAnimator FADE_KEEP_ALL_ON, knob `anim.fadeKeepAll`).
// A play() inside an earlier play()'s crossfade retired the clip still fading out, or restarted it at weight 0 when it was the very clip
// asked for again: its weight was gone in one frame, and Babylon fills a total under 1 with the bones' ORIGINAL value. Filmed on the
// sprint: a false start two frames into SET stood both crouched runners bolt upright. The real animator on a NullEngine, one bone.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Animation, AnimationGroup, FreeCamera, NullEngine, Quaternion, Scene, TransformNode, Vector3 } from '@babylonjs/core';

const knob = vi.hoisted(() => ({ v: new Map<string, number>() }));
vi.mock('../../feel-panel/feel', () => ({ feel: (id: string, def: number) => knob.v.get(id) ?? def }));
import { CharacterAnimator } from './CharacterAnimator';

const deg = (d: number) => Quaternion.RotationAxis(Vector3.Right(), (d * Math.PI) / 180);
function rig() {
  const engine = new NullEngine(); (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60;
  const scene = new Scene(engine); scene.useConstantAnimationDeltaTime = true; new FreeCamera('cam', new Vector3(0, 0, -5), scene);
  const node = new TransformNode('bone', scene); node.rotationQuaternion = Quaternion.Identity();
  /** a clip that holds one angle; `sway` adds a degree over it, so a loop's playhead can be read */
  const clip = (name: string, d: number, sec = 1) => {
    const a = new Animation(`${name}_q`, 'rotationQuaternion', 60, Animation.ANIMATIONTYPE_QUATERNION, Animation.ANIMATIONLOOPMODE_CYCLE);
    a.setKeys([{ frame: 0, value: deg(d) }, { frame: sec * 60, value: deg(d + 1) }]);
    const g = new AnimationGroup(name, scene); g.addTargetedAnimation(a, node); g.normalize(0, sec * 60); return g;
  };
  const groups = [clip('low', 90), clip('lower', 100), clip('third', 80), clip('hit', 95, 0.1)], an = new CharacterAnimator(scene, groups);
  const angle = () => (2 * Math.atan2(node.rotationQuaternion!.x, node.rotationQuaternion!.w) * 180) / Math.PI;
  const run = (n: number) => { const seen: number[] = []; for (let i = 0; i < n; i++) { scene.render(); seen.push(angle()); } return seen; };
  const total = () => groups.filter((g) => g.isPlaying).reduce((s, g) => s + CharacterAnimator.weightOf(g), 0);
  return { an, run, total, groups, by: (n: string) => groups.find((g) => g.name === n)!, dispose: () => { scene.dispose(); engine.dispose(); } };
}
const loop = (fadeSec: number) => ({ loop: true, fadeSec });
afterEach(() => knob.v.clear());

describe('CharacterAnimator: a crossfade cut short', () => {
  it('back to the clip it was leaving: stays between the two poses, and the loop carries on', () => {
    const r = rig(); r.an.play('low', loop(0)); r.run(30);
    r.an.play('lower', loop(0.3)); r.run(3);
    const at = r.an.play('low', loop(0.3))!.animatables[0].masterFrame;
    const seen = r.run(30);
    expect(Math.min(...seen)).toBeGreaterThan(89); expect(Math.max(...seen)).toBeLessThan(102);
    expect(at).toBeGreaterThan(20);   // not restarted
    expect(r.by('lower').isPlaying).toBe(false); expect(r.total()).toBeCloseTo(1, 5);
    r.dispose();
  });
  it('on to a third clip: every clip fades with the rest, the weights always make one', () => {
    const r = rig(); r.an.play('low', loop(0)); r.run(30);
    r.an.play('lower', loop(0.3)); r.run(3); r.an.play('third', loop(0.3));
    for (let i = 0; i < 25; i++) { const [a] = r.run(1); expect(a).toBeGreaterThan(79); expect(a).toBeLessThan(102); expect(r.total()).toBeCloseTo(1, 5); }
    expect(r.groups.filter((g) => g.isPlaying).map((g) => g.name)).toEqual(['third']);
    r.dispose();
  });
  it('a one-shot that ends while it is one of several fading out hands its weight on', () => {
    const r = rig(); r.an.play('low', loop(0)); r.run(30);
    r.an.play('hit', { fadeSec: 0.1 }); r.run(4); r.an.play('lower', loop(0.3)); r.run(1); r.an.play('third', loop(0.3));
    const seen = r.run(25); expect(Math.min(...seen)).toBeGreaterThan(79);
    r.dispose();
  });
  it('a fade with no blend, a freeze and a park leave nothing of the old clips playing', () => {
    for (const end of [(a: CharacterAnimator) => { a.play('hit', { fadeSec: 0 }); }, (a: CharacterAnimator) => a.freezeAtEnd('third'), (a: CharacterAnimator) => a.park()]) {
      const r = rig(); r.an.play('low', loop(0)); r.run(5); r.an.play('lower', loop(0.3)); r.run(3); r.an.play('third', loop(0.3)); r.run(2);
      end(r.an); r.run(2);
      expect(r.by('low').isPlaying).toBe(false); expect(r.by('lower').isPlaying).toBe(false);
      r.dispose();
    }
  });
  it('knob 0 is the old blend: the body leaves both poses', () => {
    knob.v.set('anim.fadeKeepAll', 0);
    const r = rig(); r.an.play('low', loop(0)); r.run(30); r.an.play('lower', loop(0.3)); r.run(3); r.an.play('low', loop(0.3));
    expect(Math.min(...r.run(5))).toBeLessThan(60);
    r.dispose();
  });
});
