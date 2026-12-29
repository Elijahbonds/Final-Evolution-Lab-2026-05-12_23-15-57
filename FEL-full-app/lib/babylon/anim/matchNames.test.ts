// lane/motion-dunks (2026-12-25): BONES BY NAME, ON A BODY AS A MATCH HAS IT. A spawn renames every NODE (`LeftFoot` → `LeftFoot_c86`,
// CharacterLibrary) and leaves the bones' own names alone. A rule that knows a node by the END of its name, or by an exact name, passes on a
// body loaded straight from the file and does nothing in a match: planted feet slid for a day, and a captured arm swing never played.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { LoadAssetContainerAsync, NullEngine, Quaternion, Scene } from '@babylonjs/core';
import type { AnimationGroup, Skeleton, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { AIM_RE } from '../core/OccluderFade';
import { WHOLE_ARM_RE, WHOLE_HIPS_RE } from '../core/WholeDunk';
import { LEG_RE } from './animPolish';
import { registerAuthoredClips } from './authored';
import { CAPTURED_MOVES } from './authored/capturedMoves';
import { bareBoneName } from './boneLookup';
import { UPPER_RE } from './captureClip';
import { CharacterAnimator } from './CharacterAnimator';
import { readyOwnMoves } from './ownMoves';
import { gateContainerRig } from './rigNormalize';

const TRUNK = ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head'], both = (...n: string[]) => n.flatMap((x) => [`Left${x}`, `Right${x}`]);
const ARMS = both('Shoulder', 'Arm', 'ForeArm', 'Hand'), LEGS = both('UpLeg', 'Leg', 'Foot');
/** Every rule here that tells a bone by its NODE's name, and the bones it is for. */
const RULES: [string, RegExp, string[]][] = [
  ['the carry: a leg (animPolish LEG_RE)', LEG_RE, LEGS],
  ['a captured upper body over today\'s legs (captureClip UPPER_RE)', UPPER_RE, [...TRUNK, ...ARMS]],
  ['the whole take: the arms (WholeDunk WHOLE_ARM_RE)', WHOLE_ARM_RE, ARMS],
  ['the clear view: the head (OccluderFade AIM_RE)', AIM_RE[0], ['Head']],
  ['the clear view: the chest', AIM_RE[1], ['Spine2']],
  ['the clear view: the hips', AIM_RE[2], ['Hips']],
  ['the whole take: the hips (WholeDunk WHOLE_HIPS_RE)', WHOLE_HIPS_RE, ['Hips']],
];
/** End-anchored bone patterns that are right as they are, and why. */
const FINE: Record<string, string> = {
  'anim/cleanClips.ts': 'reads the clip table\'s own bone names',
  'anim/authored/exerciseMore.ts': 'reads a pose\'s own keys',
};

describe('bones by name on a spawned body', () => {
  let scene: Scene, sk: Skeleton;
  beforeAll(async () => {
    await readyOwnMoves(true); scene = new Scene(new NullEngine()); scene.metadata = { felModeId: 'basketball_dunk' };
    const c = await LoadAssetContainerAsync('data:model/gltf-binary;base64,' + readFileSync(join(process.cwd(), 'public/models/fel-hero.glb')).toString('base64'), scene, { pluginExtension: '.glb' });
    gateContainerRig(c, 'fel-hero.glb'); let k = 80; sk = c.instantiateModelsToScene((n) => `${n}_c${++k}`, false, { doNotInstantiate: true }).skeletons[0];   // as CharacterLibrary spawns one
  }, 120_000);
  afterAll(() => { resetFeelOverride('anim.captureMovesOn'); scene?.dispose(); });

  it('the nodes carry the suffix, the bones do not (what the rules below stand on)', () => {
    for (const b of sk.bones) { expect(b.name).not.toMatch(/_c\d+$/); expect(b.getTransformNode()!.name).toMatch(/_c\d+$/); }
  });
  it.each(RULES)('%s', (_what, re, want) => {
    expect(sk.bones.map((b) => b.getTransformNode()!.name).filter((n) => re.test(n)).map(bareBoneName).sort()).toEqual([...want].sort());
    expect(sk.bones.map((b) => bareBoneName(b.name)).filter((n) => re.test(n)).sort()).toEqual([...want].sort());   // …and on a body straight from its file
  });
  it('the captured arm swing of the one-foot take-off reaches the body, over today\'s own legs, only with anim.captureMovesOn up', () => {
    const NAME = 'dunk_take_off_one'; expect(CAPTURED_MOVES[NAME].upper).toBeTruthy();
    const clip = (level: number): AnimationGroup => { setFeelUser(true); setFeelSession(null); setFeelOverride('anim.captureMovesOn', level); const an = new CharacterAnimator(scene, []); registerAuthoredClips(an, scene, sk, undefined, (n) => n === NAME); return (an as unknown as { groups: Map<string, AnimationGroup> }).groups.get(NAME)!; };
    const today = clip(0), now = clip(2), at = (g: AnimationGroup, bone: string) => { const t = g.targetedAnimations.find((x) => bareBoneName((x.target as TransformNode).name) === bone && x.animation.targetProperty === 'rotationQuaternion')!; return t.animation.evaluate(g.from + 0.1 * t.animation.framePerSecond) as Quaternion; };
    const apart = (bone: string) => 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(at(today, bone), at(now, bone))))) * 180 / Math.PI;
    expect(Math.max(...both('Arm').map(apart))).toBeGreaterThan(10);
    for (const b of both('UpLeg', 'Leg')) expect(apart(b), b).toBeLessThan(0.5);   // (today's clip has no feet of its own)
  });
  it('no new rule in the animation code knows a bone by the end of its name', () => {
    const root = join(process.cwd(), 'lib/babylon'), files = readdirSync(join(root, 'anim'), { recursive: true }).map((f) => `anim/${String(f)}`).concat('core/WholeDunk.ts').filter((f) => f.endsWith('.ts') && !f.includes('.test.'));
    const end = /\/[^/\n]*(Hips|Spine|Neck|Head|Shoulder|Arm|Hand|Leg|Foot|ToeBase)\)?\$[^/\n]*\/[a-z]*\.test\(|= \/[^/\n]*(Hips|Spine|Neck|Head|Shoulder|Arm|Hand|Leg|Foot|ToeBase)\)?\$\//;
    expect(files.filter((f) => readFileSync(join(root, f), 'utf8').split('\n').some((l) => !/^\s*(\/\/|\*)/.test(l) && end.test(l))).sort()).toEqual(Object.keys(FINE).sort());
  });
});
