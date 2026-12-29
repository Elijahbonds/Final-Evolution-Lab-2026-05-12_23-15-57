import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { FreeCamera, MeshBuilder, MorphTarget, MorphTargetManager, NullEngine, PBRMaterial, Scene, SceneLoader, type TransformNode, Vector3 } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { palmOffsetOf } from '@/lib/babylon/anim/ballRig';
import { registerAuthoredClips } from '@/lib/babylon/anim/authored';
import { CharacterAnimator } from '@/lib/babylon/anim/CharacterAnimator';
import { scopeForMode } from '@/lib/babylon/anim/clipScope';
import { gateContainerRig } from '@/lib/babylon/anim/rigNormalize';
import { mountStylizedShading } from '@/lib/babylon/core/stylizedShading';
import { mountCleanRigging } from '@/lib/babylon/core/cleanRigging';
import { withoutAnatomicalSculpt } from '@/lib/babylon/core/anatomicalSculptSwitch';
import { faceMorphLoadUrl } from '@/lib/babylon/core/faceMorphSwitch';
import { faceMorphsIn, LOCKED_DUNK_MODES } from '@/lib/babylon/core/cleanRiggingSwitch';
import { applyIdentity, identityFrom } from '@/lib/babylon/core/playerIdentity';
import { defaultFace } from '@/lib/closet/wearable-catalog';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

const BODY = '/models/candidates/fel-kit-male.mobile.glb';
/** Every joint's matrix in the world over the clips a dunk plays, frame by frame, through the layers this lane puts on a body. */
async function play(mode: string, on: 0 | 1, clips = /^dunk_(?!.*idle)/, scope = mode): Promise<{ joints: number[]; clips: number; mounted: boolean }> {
  resetFeelForTests(); setFeelUser(true); setFeelSession(null); setFeelOverride('ui.cleanRigging', on); setFeelOverride('art.heroFloor', on);
  const engine = new NullEngine(), scene = new Scene(engine); new FreeCamera('c', new Vector3(0, 1, -3), scene); scene.metadata = { felModeId: mode };
  const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(`public${BODY}`).toString('base64'), scene, undefined, '.glb');
  gateContainerRig(c, BODY); c.addAllToScene(); c.animationGroups.forEach((g) => g.stop()); const sk = c.skeletons[0], root = c.rootNodes[0] as TransformNode;
  registerAuthoredClips(new CharacterAnimator(scene, c.animationGroups), scene, sk, scopeForMode(scope));
  const nodes = sk.bones.map((b) => b.getTransformNode()!), bind = nodes.map((n) => ({ n, p: n.position.clone(), q: n.rotationQuaternion!.clone() }));
  const layers = [mountCleanRigging(scene, root, c.meshes, sk, 0), mountCleanRigging(scene, root, c.meshes, sk, 0, { twist: false, soles: true })].filter((h) => !!h).slice(0, 1);
  const groups = scene.animationGroups.filter((g) => clips.test(g.name)).slice(0, 12), joints: number[] = [];
  for (const g of groups) for (let i = 0; i <= 12; i++) {
    for (const { n, p, q } of bind) { n.position.copyFrom(p); n.rotationQuaternion!.copyFrom(q); }
    for (const t of g.targetedAnimations) { const v = t.animation.evaluate(g.from + ((g.to - g.from) * i) / 12), k = t.animation.targetProperty; if (k === 'position' || k === 'rotationQuaternion') t.target[k].copyFrom(v); }
    scene.onAfterAnimationsObservable.notifyObservers(scene); scene.onBeforeRenderObservable.notifyObservers(scene);
    root.computeWorldMatrix(true); for (const n of nodes) joints.push(...n.computeWorldMatrix(true).asArray());
  }
  const out = { joints, clips: groups.length, mounted: layers.length > 0 }; scene.dispose(); engine.dispose(); return out;
}

describe('the Venice dunk and the Dunk Contest stay as they are (the owner, 2026-12-29)', () => {
  afterEach(() => resetFeelForTests());

  it.each([...LOCKED_DUNK_MODES, 'physics_arena_1v1'])('%s: every joint of every dunk is bit for bit where it is with the switches off', async (mode) => {
    const off = await play(mode, 0), on = await play(mode, 1);
    expect(off.clips).toBeGreaterThan(3); expect(on.mounted).toBe(false); expect(on.joints.length).toBe(off.joints.length);
    expect(on.joints.findIndex((v, i) => !Object.is(v, off.joints[i]))).toBe(-1);
  }, 60_000);

  it('Karate Endless: every joint of its own moves is bit for bit where it is with the switches off, and the same moves in an open mode do shift', async () => {
    const KARATE = /^(karate|kick|punch|fight|mma)_/, off = await play('karate', 0, KARATE), on = await play('karate', 1, KARATE), open = await play('', 1, KARATE, 'karate');
    expect(off.clips).toBeGreaterThan(3); expect(on.mounted).toBe(false); expect(on.joints.length).toBe(off.joints.length); expect(on.joints.findIndex((v, i) => !Object.is(v, off.joints[i]))).toBe(-1);
    expect(open.mounted).toBe(true); expect(open.joints.some((v, i) => Math.abs(v - off.joints[i]) > 0.005)).toBe(true);
  }, 90_000);

  it('the same clips in another mode do move (so the check above can fail)', async () => {
    const off = await play('', 0), on = await play('', 1);
    expect(on.mounted).toBe(true); expect(on.joints.some((v, i) => Math.abs(v - off.joints[i]) > 0.005)).toBe(true);
  }, 60_000);

  it('the ball sits in the left hand as it did in a contest, and in the palm elsewhere', () => {
    resetFeelForTests(); setFeelUser(true); setFeelSession(null); setFeelOverride('ui.cleanRigging', 1);
    const engine = new NullEngine(), scene = new Scene(engine), ball = MeshBuilder.CreateSphere('ball', {}, scene), right = palmOffsetOf(ball, 'RightHand').x;
    for (const m of [...LOCKED_DUNK_MODES, 'physics_arena_soccer', 'karate']) { scene.metadata = { felModeId: m }; expect(palmOffsetOf(ball, 'LeftHand').x).toBe(right); }
    scene.metadata = { felModeId: 'onevone' }; expect(palmOffsetOf(ball, 'LeftHand').x).toBe(-right); scene.dispose(); engine.dispose();
  });

  it('a contest loads the body file it loads with the sculpted copies off: their resting joints were saved again, up to 0.002 mm off', () => {
    resetFeelForTests(); setFeelUser(true); setFeelSession(null);
    const files = ['/models/candidates/fel-kit-male', '/models/candidates/fel-kit-female'].flatMap((b) => [`${b}.glb`, `${b}.mobile.glb`]).concat('/models/coach/fel-elijah-coach.prep2.glb', '/models/coach/fel-elijah-coach.prep2.mobile.glb');
    for (const face of [true, false]) for (const f of files) { setFeelOverride('ui.anatomicalSculpt', 1); const locked = withoutAnatomicalSculpt(faceMorphLoadUrl(f, face)); setFeelOverride('ui.anatomicalSculpt', 0); expect(locked).toBe(faceMorphLoadUrl(f, face)); expect(locked).not.toMatch(/sculpt/); }
    const src = readFileSync('lib/babylon/core/CharacterLibrary.ts', 'utf8'), load = src.slice(src.indexOf('async function loadHero('), src.indexOf('lane/hero-closet: the looks'));
    expect(load).toContain('(movesLocked(scene) ? withoutAnatomicalSculpt(u) : u)'); expect(load).toContain('const tiered = own('); expect(load).toContain('const plain = own(');
  });

  it('the Physics Arena, which the owner froze, and Karate Endless, which is not to be touched, keep their light on the bodies too; every one of its modes goes by such a name', () => {
    resetFeelForTests(); setFeelUser(true); setFeelSession(null); setFeelOverride('ui.stylizedShading', 1);
    const engine = new NullEngine(), scene = new Scene(engine), body = MeshBuilder.CreateBox('Body', {}, scene); body.material = new PBRMaterial('skin', scene);
    scene.metadata = { felModeId: 'physics_arena_3v3' }; expect(mountStylizedShading(scene, [body], BODY)).toBeNull();
    scene.metadata = { felModeId: 'karate' }; expect(mountStylizedShading(scene, [body], BODY, true)).toBeNull(); expect(readFileSync('lib/babylon/modes/KarateEndlessMode.ts', 'utf8')).toContain("modeId: 'karate', mood");
    scene.metadata = { felModeId: 'onevone' }; expect(mountStylizedShading(scene, [body], BODY)).not.toBeNull(); scene.dispose(); engine.dispose();
    for (const f of readdirSync('lib/babylon/modes').filter((n) => /^PhysicsArena.*Mode\.ts$/.test(n))) { const src = readFileSync(`lib/babylon/modes/${f}`, 'utf8'), id = /modeId: (ARENA_[A-Z0-9_]*MODE_ID)/.exec(src)?.[1]; expect(id, f).toBeTruthy(); expect(src, f).toMatch(new RegExp(`export const ${id} = 'physics_arena`)); }
  });

  it('Karate Endless and the Physics Arena keep the face too: today\'s body file, and a brow or a nose picked in the Closet moves nothing it did not move before', () => {
    resetFeelForTests(); setFeelUser(true); setFeelSession(null); const engine = new NullEngine(), scene = new Scene(engine);
    const shapes = ['browRaise', 'noseWidth', 'browArch', 'eyeBlinkLeft'], me = identityFrom({ look: { face: { ...defaultFace(), brows: 'Thin', nose: 'Wide' }, equipped: {} } } as never, { body: 'kit-male', frame: { heightScale: 100, buildScale: 100 }, scanOwned: false } as never, null);
    const worn = (mode: string, on: 0 | 1): number[] => {
      setFeelOverride('ui.closetFaceMorphs', on); scene.metadata = { felModeId: mode }; const head = MeshBuilder.CreateBox('Body', {}, scene), m = new MorphTargetManager(scene);
      for (const n of shapes) m.addTarget(new MorphTarget(n, 0, scene)); head.morphTargetManager = m; applyIdentity({ root: head, meshes: [head], skeleton: { bones: [] } } as never, me); return shapes.map((_, i) => m.getTarget(i).influence);
    };
    for (const mode of ['karate', 'physics_arena_1v1']) { expect(worn(mode, 1), mode).toEqual(worn(mode, 0)); expect(faceMorphsIn(scene)).toBe(false); }
    expect(worn('onevone', 1)).not.toEqual(worn('onevone', 0)); setFeelOverride('ui.closetFaceMorphs', 1); expect(faceMorphsIn(scene)).toBe(true); expect(faceMorphsIn(null)).toBe(true); scene.dispose(); engine.dispose();
    const src = readFileSync('lib/babylon/core/CharacterLibrary.ts', 'utf8'); expect(src).not.toContain('faceMorphsOn('); expect(readFileSync('lib/babylon/core/heroBrows.ts', 'utf8')).not.toContain('faceMorphsOn(');
  });

  it('the harness says the mode before a body is spawned, under these names', () => {
    expect(readFileSync('lib/babylon/modes/DunkMode.ts', 'utf8')).toContain("modeId: 'dunk'"); expect(readFileSync('lib/babylon/modes/DunkDuelMode.ts', 'utf8')).toContain("modeId: 'dunkduel'");
    expect(readFileSync('lib/babylon/core/lookStack.ts', 'utf8')).toMatch(/felModeId = /);
  });
});
