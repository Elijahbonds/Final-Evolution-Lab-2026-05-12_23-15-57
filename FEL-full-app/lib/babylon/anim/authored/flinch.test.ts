// lane/motion-clips (2026-12-28): the flinch that left a man hanging in the air, and the standing dribble whose hand was on his own shoulder.
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { FreeCamera, NullEngine, Scene, SceneLoader, Vector3, type AnimationGroup, type Skeleton } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../../feel-panel/feel';
import { CharacterAnimator } from '../CharacterAnimator';
import { registerAuthoredClips } from './index';
import { installOpponentMotion } from '../opponentMotion';
import { neverBindPose, sanitizeImportedGroups } from '../importSanitizer';
import { boneNode } from '../boneLookup';
import { MOCAP_OPPONENT_CLIPS } from './mocapOpponents';
import { FLINCH_KEYS, onItsFeet } from './flinch';

let glb = '';
beforeAll(() => { glb = readFileSync('public/models/fel-hero.glb').toString('base64'); vi.spyOn(console, 'info').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => resetFeelForTests());
async function body(knobs: Record<string, number> = {}, mode = ''): Promise<{ scene: Scene; A: CharacterAnimator; sk: Skeleton; at: (b: string) => Vector3; group: (n: string) => AnimationGroup }> {
  setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(knobs)) setFeelOverride(k, v);
  const engine = new NullEngine(), scene = new Scene(engine); new FreeCamera('c', new Vector3(0, 1, -3), scene); if (mode) scene.metadata = { felModeId: mode };
  (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60; scene.useConstantAnimationDeltaTime = true;
  const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + glb, scene, undefined, '.glb');
  for (const g of r.animationGroups) g.stop(); const sk = r.skeletons[0]; sanitizeImportedGroups(r.animationGroups);
  const A = new CharacterAnimator(scene, r.animationGroups); registerAuthoredClips(A, scene, sk, null); neverBindPose(A, 'idle_stand'); installOpponentMotion(A, scene, sk, null);
  return { scene, A, sk, at: (b) => { const n = boneNode(sk, b)!; n.computeWorldMatrix(true); return n.getAbsolutePosition().clone(); }, group: (n) => (A as unknown as { groups: Map<string, AnimationGroup> }).groups.get(n)! };
}
/** The highest foot over the whole second after the hit, and at the end of it. */
async function hit(from: string, knob: number): Promise<{ foot: number; end: number; hips: number; back: number }> {
  const { scene, A, at } = await body({ 'anim.flinchOnFeetOn': knob });
  A.play(from, { loop: true, fadeSec: 0, restart: true }); for (let i = 0; i < 37; i++) scene.render();
  const up = Math.max(at('LeftFoot').y, at('RightFoot').y), z0 = at('Head').z; A.play('karate_hit_react', { loop: false, fadeSec: 0.06, restart: true });
  let foot = 0, back = 0, end = 0, hips = 9; for (let i = 0; i < 60; i++) { scene.render(); end = Math.max(at('LeftFoot').y, at('RightFoot').y); if (i > 5) foot = Math.max(foot, end); hips = Math.min(hips, at('Hips').y); back = Math.max(back, Math.abs(at('Head').z - z0)); }
  scene.dispose(); return { foot: Math.max(foot, up > 0.3 ? foot : 0), end, hips, back };
}
const bendOf = (at: (b: string) => Vector3, s: string): number => { const a = at(`${s}Arm`), e = at(`${s}ForeArm`), h = at(`${s}Hand`); return Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(e.subtract(a).normalize(), h.subtract(e).normalize())))) * 180 / Math.PI; };
async function dribble(knob: number, mode = ''): Promise<number[][]> {
  const { at, group } = await body({ 'anim.dribbleElbowOpen': knob }, mode), g = group('bball_mc_dribble_idle'), fps = g.targetedAnimations[0].animation.framePerSecond, out: number[][] = [];
  for (let f = 0; f <= 46; f++) { for (const t of g.targetedAnimations) (t.target as Record<string, unknown>)[t.animation.targetProperty] = (t.animation.evaluate(g.from + (f / 60) * fps) as { clone(): unknown }).clone(); out.push([bendOf(at, 'Left'), bendOf(at, 'Right')]); }
  return out;
}

describe('the flinch', () => {
  it('stays on its feet and ends standing, from a stand and from a step; the old one hung in the air', async () => {
    for (const from of ['idle_stand', 'karate_guard_step']) {
      const h = await hit(from, 1); expect(h.foot, from).toBeLessThan(0.12); expect(h.end, from).toBeLessThan(0.1); expect(h.hips, from).toBeGreaterThan(0.8); expect(h.back, `${from}: he is rocked`).toBeGreaterThan(0.06);
    }
    expect((await hit('idle_stand', 0)).end).toBeGreaterThan(1);
  }, 60_000);
  it('keeps the name, the length and every other clip', () => {
    const c = MOCAP_OPPONENT_CLIPS.find((x) => x.name === 'karate_mc_hit_react')!, on = onItsFeet(c);
    expect(on.name).toBe(c.name); expect(on.duration).toBe(c.duration); expect(on.keys).toBe(FLINCH_KEYS); expect(FLINCH_KEYS[FLINCH_KEYS.length - 1].t).toBe(c.duration);
    for (const x of MOCAP_OPPONENT_CLIPS) if (x !== c) expect(onItsFeet(x)).toBe(x);
  });
});
describe('the standing dribble', () => {
  it('the ball arm never folds past 135 degrees, and the low half and the other arm are as recorded', async () => {
    const was = await dribble(0), now = await dribble(42), top = (r: number[][]) => Math.max(...r.map((x) => x[1]));
    expect(top(was)).toBeGreaterThan(155); expect(top(now)).toBeLessThan(135); expect(top(now)).toBeGreaterThan(125);
    was.forEach((r, i) => { expect(now[i][0]).toBeCloseTo(r[0], 3); if (r[1] < 80) expect(now[i][1]).toBeCloseTo(r[1], 3); });
  }, 60_000);
});
describe('the Physics Arena is frozen: both clips stay as they were there', () => {
  it('the standing dribble in its 1v1 and 3v3 is the recorded one, with the knob on', async () => {
    const was = await dribble(0); for (const m of ['physics_arena', 'physics_arena_3v3']) expect(await dribble(42, m), m).toEqual(was);
  }, 60_000);
  it('the flinch in every arena mode is the recorded one', () => {
    const c = MOCAP_OPPONENT_CLIPS.find((x) => x.name === 'karate_mc_hit_react')!, at = (m: string) => onItsFeet(c, { metadata: { felModeId: m } } as unknown as Scene);
    for (const m of ['physics_arena', 'physics_arena_3v3', 'physics_arena_3pt', 'physics_arena_soccer', 'physics_arena_soccer_3v3']) expect(at(m), m).toBe(c);
    for (const m of ['onevone', 'karate', 'story']) expect(at(m).keys, m).toBe(FLINCH_KEYS);
  });
});
