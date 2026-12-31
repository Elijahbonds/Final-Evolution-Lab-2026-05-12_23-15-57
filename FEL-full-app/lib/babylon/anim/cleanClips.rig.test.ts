// lane/motion-bar: the clips cleaned in Blender. Off: nothing loads. On: same names, same lengths, better feet, on the player's body and on rivals built differently.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { LoadAssetContainerAsync, NullEngine, Quaternion, Scene, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, Skeleton } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { gateContainerRig } from './rigNormalize';
import { findBone } from './boneLookup';
import { bindFrame } from './bindFrame';
import { CharacterAnimator } from './CharacterAnimator';
import { buildAuthoredClip, registerAuthoredClips } from './authored';
import { installOpponentMotion } from './opponentMotion';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { CLEAN_DIR, readyCleanDemo, CLEAN_CLIPS_ON, cleanClipsOn, cleanSuites, cleanerFor, setCleanPack, type CleanPack } from './cleanClips';

const ROOT = join(__dirname, '..', '..', '..', 'public', 'models'), DIR = join(ROOT, 'clips', 'clean'), SUITES = readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
const PACKS = Object.fromEntries(SUITES.map((s) => [s, JSON.parse(readFileSync(join(DIR, `${s}.json`), 'utf8')) as CleanPack]));
const PACKS_EX = JSON.parse(readFileSync(join(DIR, 'exercise', 'ex_quick_feet.json'), 'utf8')) as CleanPack;
const on = () => { setFeelUser(true); setFeelSession(null); setFeelOverride('anim.cleanClipsOn', 1); for (const s of ['core', 'hoops', 'dunk', 'soccer', 'football', 'combat', 'freerun', 'board']) setCleanPack(s, PACKS[s] ?? null); };
afterEach(() => { resetFeelOverride('anim.cleanClipsOn'); setFeelUser(false); });
const body = async (file: string, modeId = 'onevone') => {
  const scene = new Scene(new NullEngine()); scene.metadata = { felModeId: modeId };
  const c = await LoadAssetContainerAsync('data:model/gltf-binary;base64,' + readFileSync(join(ROOT, file)).toString('base64'), scene, { pluginExtension: '.glb', pluginOptions: { gltf: { skipMaterials: true } } });
  expect(gateContainerRig(c, file)).toBe(true); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
  const sk = c.skeletons[0]; return { scene, sk };
};
const play = (sk: Skeleton, g: AnimationGroup, sec: number) => {
  const bf = bindFrame(sk); for (const [n, b] of bf.bind) { n.rotationQuaternion = b.q.clone(); n.position.copyFrom(b.p); }
  for (const t of g.targetedAnimations) (t.target as unknown as Record<string, unknown>)[t.animation.targetProperty] = (t.animation.evaluate(g.from + sec * t.animation.framePerSecond) as Quaternion).clone();
  const at = (n: string) => { const x = findBone(sk, n)!.getTransformNode()!; x.computeWorldMatrix(true); return x.getAbsolutePosition().clone(); };
  for (const b of sk.bones) b.getTransformNode()?.computeWorldMatrix(true); return at;
};

describe('off, and the locked modes', () => {
  it('ships on (owner, 2026-12-30); at 0 no suite is asked for and a body gets no swap', async () => {
    const { scene, sk } = await body('fel-hero.glb'); expect(CLEAN_CLIPS_ON).toBe(1); expect(cleanClipsOn()).toBe(true); expect(cleanSuites(scene)).toContain('hoops');
    setFeelUser(true); setFeelSession(null); setFeelOverride('anim.cleanClipsOn', 0); expect(cleanSuites(scene)).toEqual([]);
    // since the owner's "Yes to the picks" (2026-12-29) 1v1 and 3v3 ask for the four mended shoulder clips by themselves, and since 2026-12-30 for the three mended arm clips; nothing else, and no other mode
    expect(await cleanerFor(scene, sk)).not.toBeNull(); setFeelUser(true); setFeelSession(null); setFeelOverride('anim.shoulderClipsOn', 0); setFeelOverride('anim.armClipsOn', 0); expect(await cleanerFor(scene, sk)).toBeNull(); resetFeelOverride('anim.shoulderClipsOn'); resetFeelOverride('anim.armClipsOn'); setFeelOverride('anim.cleanClipsOn', 1);
    for (const m of ['dunk', 'dunkduel', 'karate', 'physics_arena', 'physics_arena_3v3', 'physics_arena_soccer', 'horse']) { const o = await body('fel-hero.glb', m); expect(await cleanerFor(o.scene, o.sk), m).toBeNull(); }
  }, 60000);
  it('the Physics Arena is frozen: never asked, whatever the knob says', async () => { on(); const { scene } = await body('fel-hero.glb', 'physics_arena'); expect(cleanSuites(scene)).toEqual([]); }, 60000);
});

describe('the files', () => {
  it('hold the 22 bones, whole clips and only known bones', () => {
    expect(SUITES).toContain('hoops');
    for (const [s, p] of Object.entries(PACKS)) {
      expect(p.rest.bones, s).toHaveLength(22);
      for (const [n, c] of Object.entries(p.clips)) { expect(c.hips[1], n).toHaveLength(c.hips[0].length * 3); for (const [b, [f, v]] of Object.entries(c.keys)) { expect(p.rest.bones, n).toContain(b); expect(v, `${n} ${b}`).toHaveLength(f.length * 3); expect(f[f.length - 1], `${n} ${b}`).toBeLessThan(c.n); } }
    }
  });
});

describe.each([['fel-hero.glb', 1], ['players/hero-one/hero-one.glb', 1], ['rivals/ace.glb', 0], ['rivals/kite.glb', 0]] as const)('on %s', (file, kit) => {
  const lib = async (clean: boolean) => {
    if (clean) on(); else { setFeelUser(true); setFeelOverride('anim.cleanClipsOn', 0); }
    const { scene, sk } = await body(file), an = new CharacterAnimator(scene, []); an.refine = await cleanerFor(scene, sk); registerAuthoredClips(an, scene, sk); installOpponentMotion(an, scene, sk); return { scene, sk, groups: (an as unknown as { groups: Map<string, AnimationGroup> }).groups };
  };
  it('the same clips with the same lengths; standing and running feet stop at the floor', async () => {
    const was = await lib(false), now = await lib(true); expect([...now.groups.keys()].sort()).toEqual([...was.groups.keys()].sort()); let swapped = 0;
    const len = (g: AnimationGroup) => (g.to - g.from) / g.targetedAnimations[0].animation.framePerSecond;
    for (const [n, g] of was.groups) { expect(len(now.groups.get(n)!), n).toBeCloseTo(len(g), 2); if (PACKS.hoops.clips[n] || PACKS.dunk?.clips[n]) swapped++; }
    expect(swapped).toBeGreaterThan(100);
    const bind = bindFrame(now.sk), toe0 = (() => { const at = play(now.sk, { targetedAnimations: [] } as unknown as AnimationGroup, 0); return Math.min(at('LeftToeBase').y, at('RightToeBase').y); })(); void bind;
    const low = (L: typeof was, n: string) => { const g = L.groups.get(n)!; let y = 9; for (let k = 0; k <= 16; k++) { const at = play(L.sk, g, (len(g) * k) / 16); y = Math.min(y, at('LeftToeBase').y, at('RightToeBase').y); } return y - toe0; };
    for (const n of ['bball_mc_dribble_idle', 'bball_mc_defend_stance', 'bball_mc_run', 'bball_mc_dribble_run']) { expect(low(was, n), `${n} today`).toBeLessThan(-0.05); expect(low(now, n), `${n} cleaned`).toBeGreaterThan(kit ? -0.025 : -0.035); }
    // the jump shot: feet on the floor through the load, then the legs hang, never lower than the body is up (0.30 m at the top: core/JumperHop)
    { const n = 'bball_mc_jumpshot', g = now.groups.get(n)!, T = len(g); for (let k = 0; k <= 20; k++) { const at = play(now.sk, g, (T * k) / 20), y = Math.min(at('LeftToeBase').y, at('RightToeBase').y) - toe0; expect(y, `${n} at ${((T * k) / 20).toFixed(2)}`).toBeGreaterThan(k <= 8 ? -0.04 : -0.26); } expect(low(now, n)).toBeLessThan(-0.12); }
  }, 180000);
  it('the hands go where today they go: the cleaned jump shot keeps its reach at the release', async () => {
    const was = await lib(false), now = await lib(true), t = 0.75 * 0.9; const at = (L: typeof was) => { const p = play(L.sk, L.groups.get('bball_mc_jumpshot')!, t); return p('RightHand').subtract(p('Hips')); };
    expect(Vector3.Distance(at(was), at(now))).toBeLessThan(kit ? 0.06 : 0.14);
  }, 180000);
});
it('an exercise demo asks for its own small file, and only when it has one', async () => {
  const asked: string[] = []; vi.stubGlobal('fetch', async (u: string) => { asked.push(u); return { ok: true, json: async () => JSON.parse(readFileSync(join(ROOT, '..', u), 'utf8')) as unknown }; });
  setFeelUser(true); setFeelSession(null); setFeelOverride('anim.cleanClipsOn', 0); await readyCleanDemo('ex_quick_feet'); expect(asked).toEqual([]); on();
  await readyCleanDemo('ex_no_such_move'); expect(asked).toEqual([`${CLEAN_DIR}/exercise/index.json`]);
  await readyCleanDemo('ex_burpee'); expect(asked).toHaveLength(1);   // repaired by hand after its cleaned copy was made: that copy is gone (docs/CLEAN-CLIPS.md)
  await readyCleanDemo('ex_quick_feet'); expect(asked[1]).toBe(`${CLEAN_DIR}/exercise/ex_quick_feet.json`);
  const { scene, sk } = await body('fel-hero.glb', 'library'), an = new CharacterAnimator(scene, []); an.refine = await cleanerFor(scene, sk);
  expect(buildAuthoredClip(an, scene, sk, 'ex_quick_feet')).toBe(true); expect(PACKS_EX.clips.ex_quick_feet.keys.LeftFoot).toBeTruthy(); vi.unstubAllGlobals();
}, 60000);
it('the folder is served', () => { expect(existsSync(DIR)).toBe(true); });
