// lane/motion-3v3-3: the body that stood up after its legs were solved (riseFirst), the held leg that turned and snapped straight (legReach), the low hips let go of in
// one frame (moveLegs), the arm that jumped to the ball and the dribbling arm pulled past its shoulder (animPolish) and the arm through the chest in three finishes (the mended clips), each repair behind its own switch at 0; and the locked modes that none reaches.
import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FreeCamera, LoadAssetContainerAsync, MeshBuilder, NullEngine, Quaternion, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, Mesh } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { gateContainerRig } from './rigNormalize';
import { findBone } from './boneLookup';
import { CharacterAnimator } from './CharacterAnimator';
import { registerAuthoredClips } from './authored';
import { RISE_FIRST_ON } from './riseFirst';
import { LEG_REACH_ON, putElsewhere } from './legSink';
import { FootGlide } from './footGlide';
import { MoveLegs, PELVIS_EASE_ON } from './moveLegs';
import { DRIBBLE_ARM_ON, TAKE_BALL_ON, TAKE_FRAMES, mountAnimPolish, takeFrames } from './animPolish';
import { FootPlant } from './basketballTree';
import { lineTo, matrixUnder } from './oneMatrix';
import { mountCleanRigging } from '../core/cleanRigging';
import { mountFootPlanting } from './FootPlanting';
import { ARM_CLIPS_ON, ARM_PACK, cleanerFor, setCleanPack, swapsClips, type CleanPack } from './cleanClips';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

const ROOT = join(__dirname, '..', '..', '..');
const KNOBS = ['anim.riseFirstOn', 'anim.legReachOn', 'anim.pelvisEaseOn', 'anim.takeBallOn', 'anim.dribbleArmOn', 'anim.armClipsOn'] as const, DEG = 180 / Math.PI;
const PACK = JSON.parse(readFileSync(join(ROOT, 'public/models/clips/clean/arms.json'), 'utf8')) as CleanPack;
/** The motion bar's switches, on since 2026-12-30 (cleanMotion.ts), mend some of the same frames another way: held at 0 here, so that what these switches do is still measured against the fault itself. */
const BAR = ['anim.cleanClipsOn', 'anim.polishCarryOn', 'anim.polishLand', 'anim.polishKnee'] as const; let bar = 0;
const set = (v: number) => { setFeelUser(true); setFeelSession(null); for (const k of KNOBS) setFeelOverride(k, v); for (const k of BAR) setFeelOverride(k, bar); setCleanPack(ARM_PACK, PACK); };
const between = (a: Quaternion, b: Quaternion) => 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(a, b)))) * DEG;
afterEach(() => { resetFeelForTests(); });
async function body(modeId: string, file = 'fel-hero.glb') {
  const engine = new NullEngine(); (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60;
  const scene = new Scene(engine); scene.useConstantAnimationDeltaTime = true; scene.metadata = { felModeId: modeId }; new FreeCamera('c', new Vector3(0, 1.5, -4), scene);
  const c = await LoadAssetContainerAsync('data:model/gltf-binary;base64,' + readFileSync(join(ROOT, 'public/models', file)).toString('base64'), scene, { pluginExtension: '.glb', pluginOptions: { gltf: { skipMaterials: true } } });
  gateContainerRig(c, file); c.addAllToScene(); for (const g of c.animationGroups) g.stop(); const sk = c.skeletons[0], root = c.rootNodes[0] as TransformNode;
  const node = (n: string) => findBone(sk, n)!.getTransformNode()!; return { engine, scene, sk, root, node };
}
type Body = Awaited<ReturnType<typeof body>>;
/** Low in the closeout, a bump, then up into `clip`: the hips' height as the leg layers find it (a layer mounted at spawn) and as it is drawn, frame by frame. */
function upInto(b: Body, clip: string) {
  const an = new CharacterAnimator(b.scene, []); registerAuthoredClips(an, b.scene, b.sk); const hips = b.node('Hips'), solved: number[] = [], drawn: number[] = [];
  let y = 0; b.scene.onAfterAnimationsObservable.add(() => { y = hips.position.y; }); const run = (n: number) => { for (let i = 0; i < n; i++) { b.scene.render(); solved.push(y); drawn.push(hips.position.y); } };
  an.play('bball_defend_stance', { loop: true, fadeSec: 0 }); run(20); an.play('bball_contact_react', { fadeSec: 0.08, restart: true }); run(12); an.play(clip, { fadeSec: 0.12, restart: true }); solved.length = drawn.length = 0; run(16); an.dispose(); return { solved, drawn };
}
const jump = (h: number[]) => Math.max(...h.slice(1).map((v, i) => Math.abs(v - h[i])));

describe('the switches of lane/motion-3v3-3', () => {
  it('ship at 1 (the owner, 2026-12-29), and each has its row in the panel', () => {
    expect([RISE_FIRST_ON, LEG_REACH_ON, PELVIS_EASE_ON, TAKE_BALL_ON, DRIBBLE_ARM_ON, ARM_CLIPS_ON]).toEqual([1, 1, 1, 1, 1, 1]);
    for (const k of KNOBS) { const row = FEEL_KNOBS.find((r) => r.id === k); expect(row?.def, k).toBe(1); expect([row?.min, row?.max], k).toEqual([0, 1]); }
  });
});

describe('the body stands up on its legs (anim.riseFirstOn)', () => {
  for (const mode of ['onevone', 'threevthree']) it(`${mode}: into a block the leg layers find the height that is drawn`, async () => {
    for (const clip of ['bball_block_reach']) {
      set(0); const was = upInto(await body(mode), clip); set(1); const now = upInto(await body(mode), clip);
      console.info(mode, clip, 'jump solved', jump(was.solved).toFixed(3), jump(now.solved).toFixed(3), 'drawn', jump(was.drawn).toFixed(3), jump(now.drawn).toFixed(3));
      expect(jump(was.solved), `${clip} at 0`).toBeGreaterThan(0.1); expect(jump(now.solved), clip).toBeLessThan(0.07); expect(jump(now.drawn), clip).toBeLessThan(0.07);
      now.solved.forEach((v, i) => expect(Math.abs(v - now.drawn[i]), `${clip} frame ${i}`).toBeLessThan(1e-6));
      expect(now.drawn.at(-1)).toBeCloseTo(was.drawn.at(-1)!, 3);   // the same height in the end
    }
  }, 240_000);
});

/** Stretches of the game's own play (joint turns only, scripts/probes/motion-bar/play-ext.mjs): a rival's dribble cut into his layup's gather, the ball taken into a scoop, a sprint out of a dribble. */
interface Cut { chain: { p: number[]; q: number[]; s: number[] }[]; bones: { name: string; p: number[]; s: number[] }[]; root: number[][]; hips: number[][]; names: string[]; q: number[][]; ball: number[][]; hand: (string | null)[]; clip: string[] }
const CUTS = JSON.parse(readFileSync(join(__dirname, 'motion3v3Three.fixture.json'), 'utf8')) as { gather: Cut; scoop: Cut; sprint: Cut; pickup: Cut };
const V = (a: number[], o = 0) => new Vector3(a[o], a[o + 1], a[o + 2]), Q = (a: number[], o = 0) => new Quaternion(a[o], a[o + 1], a[o + 2], a[o + 3]).normalize();
const PARTS = ['LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];
/** A stretch with the polish pass over it: every joint as drawn, the ball as drawn, how far it is from the hand it hangs from, and is all of it put back after the draw. */
async function drawn(modeId: string, v: number, name: keyof typeof CUTS) {
  set(v); const b = await body(modeId), c = CUTS[name]; let top = new TransformNode('live', b.scene); const root = top; root.scaling = V(c.chain[0].s);
  for (const n of c.chain.slice(1)) { const t = new TransformNode('over', b.scene); t.parent = top; t.position = V(n.p); t.rotationQuaternion = Q(n.q); t.scaling = V(n.s); top = t; }
  for (const x of c.bones) { const n = b.node(x.name); n.position = V(x.p); n.scaling = V(x.s); } b.node('Hips').parent = top;
  const ball = MeshBuilder.CreateSphere('ball', { diameter: 0.24 }, b.scene), g = { isPlaying: true, name: '', weight: 1, stop() { /* */ }, dispose() { /* */ }, targetedAnimations: [{ target: b.node('Hips') }] }; Object.defineProperty(b.scene, 'animationGroups', { value: [g], configurable: true });
  const polish = mountAnimPolish({ scene: b.scene, skeleton: b.sk, root, ball, onBall: () => name === 'pickup', dribbleHand: () => (name === 'pickup' ? 'RightHand' : null) }), turns: Quaternion[][] = [], at: Vector3[] = [], gap: number[] = []; let put = true; const all = () => PARTS.map((n) => b.node(n).rotationQuaternion!.clone());
  b.scene.onAfterRenderObservable.add(() => { turns.push(all()); at.push(ball.getAbsolutePosition().clone()); gap.push(ball.parent ? Vector3.Distance(ball.getAbsolutePosition(), (ball.parent as TransformNode).getAbsolutePosition()) : 0); }, undefined, true);
  c.root.forEach((r, f) => {
    g.name = c.clip[f]; root.position = V(r); root.rotationQuaternion = Q(r, 3); b.node('Hips').position = V(c.hips[f]); b.node('Hips').rotationQuaternion = Q(c.hips[f], 3); c.names.forEach((n, k) => { b.node(n).rotationQuaternion = Q(c.q[f], k * 4); });
    ball.setParent(null); root.computeWorldMatrix(true); for (const n of root.getDescendants(false)) (n as TransformNode).computeWorldMatrix?.(true); ball.position = V(c.ball[f]); ball.rotationQuaternion = Quaternion.Identity(); if (c.hand[f]) ball.setParent(b.node(c.hand[f]!)); ball.computeWorldMatrix(true);
    const q = all(), p = ball.position.clone(); b.scene.render(); put = put && all().every((x, i) => x.equalsWithEpsilon(q[i], 1e-9)) && ball.position.equalsWithEpsilon(p, 1e-12);
  });
  polish.dispose(); b.scene.dispose(); b.engine.dispose(); return { turns, at, gap, put };
}
/** The most a joint turns in one frame, of those named (from the given frame on). */
const most = (t: Quaternion[][], re: RegExp, from = 1) => Math.max(...t.slice(from).flatMap((r, i) => r.map((q, k) => (re.test(PARTS[k]) ? between(q, t[i + from - 1][k]) : 0))));

/** How far the thighs are turned off the clip's own, in the defender's stance, the body going sideways, and the thighs as they end. */
async function knee(mode: string, v: number, lock: boolean) {
  set(v); const b = await body(mode), root = b.root, an = new CharacterAnimator(b.scene, []), up = ['LeftUpLeg', 'RightUpLeg'].map((n) => b.node(n)); let own: Quaternion[] = [], worst = 0; registerAuthoredClips(an, b.scene, b.sk); an.play('bball_defend_stance', { loop: true, fadeSec: 0 });
  b.scene.onAfterAnimationsObservable.add(() => { own = up.map((n) => n.rotationQuaternion!.clone()); }); const f = lock ? new FootPlant(b.sk, root as Mesh) : null; if (!lock) mountFootPlanting(b.scene, b.scene.meshes.find((m) => m.skeleton === b.sk) as Mesh, b.sk, { root });
  for (let i = 0; i < 30; i++) { if (i === 10) f?.plant(); if (i > 10) root.position.x += 0.001; b.scene.render(); if (i > 10) worst = Math.max(worst, ...up.map((n, k) => between(n.rotationQuaternion!, own[k]))); } const end = up.map((n) => n.rotationQuaternion!.asArray()); b.scene.dispose(); b.engine.dispose(); return { worst, end };
}

/** The same stretches as the code of 1e8a3d4de drew them, all the lane's switches at 1: every joint in every frame (x, y, z, w, five decimals), the ball, the planted thighs and the hips' height on the way up. */
const REF = join(__dirname, 'motion3v3Three.drawn.json');
/** The floor check (core/cleanRigging) alone over the sprint and the gather, the lower ankle put 6 cm over the floor to 6 cm under it so that the hips, the knees and the toes all have work: hips' height and legs. */
async function floored(soles: boolean) {
  set(1); const b = await body('threevthree'), out: number[][] = [], h = mountCleanRigging(b.scene, b.root, b.scene.meshes.filter((m) => m.skeleton === b.sk), b.sk, 0, { twist: !soles, soles })!, hips = b.node('Hips'), at0 = hips.position.clone(), legs = PARTS.slice(6).map((n) => b.node(n)); let lifted = 0, bent = 0;
  for (const c of [CUTS.sprint, CUTS.gather]) c.root.forEach((_, f) => { c.names.forEach((n, k) => { b.node(n).rotationQuaternion = Q(c.q[f], k * 4); }); hips.position.copyFrom(at0); hips.computeWorldMatrix(true); const p = hips.getAbsolutePosition().clone(); p.y -= Math.min(...legs.map((n) => (n.computeWorldMatrix(true), n.getAbsolutePosition().y))) - 0.06 + 0.12 * Math.sin(f / 9) ** 2; hips.setAbsolutePosition(p); b.scene.render(); if (h.lastLiftM > 0) lifted++; if (h.lastLiftM > 0.061) bent++; out.push([hips.position.y, ...legs.flatMap((n) => n.rotationQuaternion!.asArray())].map((v) => Math.round(v * 1e5) / 1e5)); });
  h.dispose(); b.scene.dispose(); b.engine.dispose(); expect(lifted).toBeGreaterThan(20); expect(bent).toBeGreaterThan(5); return out;
}
async function asDrawn() {
  const r5 = (v: number) => Math.round(v * 1e5) / 1e5, turns: Record<string, number[][]> = {}, ball: Record<string, number[][]> = {};
  for (const name of ['gather', 'scoop', 'sprint', 'pickup'] as const) { const d = await drawn('threevthree', 1, name); turns[name] = d.turns.map((t) => t.flatMap((q) => q.asArray().map(r5))); ball[name] = d.at.map((p) => p.asArray().map(r5)); }
  for (const lock of [false, true]) turns[lock ? 'plant' : 'planter'] = [(await knee('threevthree', 1, lock)).end.flat().map(r5)];
  set(1); const b = await body('threevthree'), up = upInto(b, 'bball_block_reach').drawn.map(r5); b.scene.dispose(); b.engine.dispose(); return { turns, ball, up, floor: [await floored(false), await floored(true)] };
}
describe('cheaper, and drawn the same', () => {
  it('a joint worked out under its fresh parent has the very matrix that the whole line worked out again gives it', async () => {
    const b = await body('threevthree'), hips = b.node('Hips'), ends = ['LeftToeBase', 'RightToeBase', 'LeftHand', 'RightHand', 'Head'].map((n) => b.node(n)), line = lineTo(hips, ends); expect(new Set(line).size).toBe(line.length); expect(line.length).toBeGreaterThan(12);
    for (const f of [0, 20, 40]) { b.root.position = V(CUTS.sprint.root[f]); CUTS.sprint.names.forEach((n, k) => { b.node(n).rotationQuaternion = Q(CUTS.sprint.q[f], k * 4); }); hips.position.y += 0.01;
      hips.computeWorldMatrix(true); const one = line.map((n) => [...matrixUnder(n).asArray()]); expect(line.map((n) => [...n.computeWorldMatrix(true).asArray()])).toEqual(one); }
    b.scene.dispose(); b.engine.dispose();
  }, 120_000);
  it('every joint within 0.1 degree of what it was before the layers were made light, the ball and the hips within a tenth of a millimetre', async () => {
    const ref = JSON.parse(readFileSync(REF, 'utf8')) as Awaited<ReturnType<typeof asDrawn>>, now = await asDrawn(); let n = 0;
    for (const k of Object.keys(ref.turns)) { expect(now.turns[k].length, k).toBe(ref.turns[k].length); ref.turns[k].forEach((r, f) => { for (let j = 0; j < r.length; j += 4) { n++; expect(between(Q(r, j), Q(now.turns[k][f], j)), `${k} frame ${f} joint ${j / 4}`).toBeLessThan(0.1); } }); }
    for (const k of Object.keys(ref.ball)) ref.ball[k].forEach((p, f) => expect(Vector3.Distance(V(p), V(now.ball[k][f])), `${k} ball ${f}`).toBeLessThan(1e-4));
    ref.floor.forEach((rows, k) => rows.forEach((r, f) => { const t = now.floor[k][f]; expect(Math.abs(r[0] - t[0]), `floor ${k} hips ${f}`).toBeLessThan(1e-4); for (let j = 1; j < r.length; j += 4) expect(between(Q(r, j), Q(t, j)), `floor ${k} frame ${f} joint ${(j - 1) / 4}`).toBeLessThan(0.1); }));
    ref.up.forEach((y, f) => expect(Math.abs(y - now.up[f]), `hips ${f}`).toBeLessThan(1e-4)); expect(n).toBeGreaterThan(1000);
    // the pass's other way through (anim.polishCarryOn with anim.polishKnee, both 0 as shipped) runs over the same stretch and puts all back
    bar = 1; const other = await drawn('threevthree', 1, 'sprint'); bar = 0; expect(other.put).toBe(true); expect(other.turns.flat().every((q) => Number.isFinite(q.x + q.y + q.z + q.w))).toBe(true); resetFeelForTests();
    // and the comparison sees a switch: with them at 0 the same stretch is drawn otherwise
    const off = await drawn('threevthree', 0, 'gather'); expect(Math.max(...ref.turns.gather.flatMap((r, f) => off.turns[f].map((q, k) => between(Q(r, k * 4), q))))).toBeGreaterThan(20);
  }, 240_000);
});

describe.each(['threevthree', 'onevone'])('in %s', (mode) => {
  it('a hand that takes the ball goes there over two to five frames, the ball stays where the game has it, and all is put back after the draw', async () => {
    const off = await drawn(mode, 0, 'scoop'), on = await drawn(mode, 1, 'scoop'); expect(most(off.turns, /Arm|Hand/)).toBeGreaterThan(60); expect(most(on.turns, /Arm|Hand/)).toBeLessThan(45); expect(on.put).toBe(true);
    CUTS.scoop.ball.forEach((p, f) => expect(Vector3.Distance(on.at[f], V(p)), `ball ${f}`).toBeLessThan(0.002));
    const late = on.turns.map((r, f) => Math.max(...r.map((q, k) => (/Arm|Hand/.test(PARTS[k]) ? between(q, off.turns[f][k]) : 0)))); let run = 0, longest = 0; for (const d of late) { run = d > 8 ? run + 1 : 0; longest = Math.max(longest, run); } expect(longest).toBeLessThanOrEqual(TAKE_FRAMES + 1);
    expect([takeFrames(10), takeFrames(64), takeFrames(100), takeFrames(170)]).toEqual([2, 2, 4, 5]);
  }, 120_000);
  it('a ball that jumps with the arm (a dribble cut into the gather) goes along in the hand', async () => {
    const off = await drawn(mode, 0, 'gather'), on = await drawn(mode, 1, 'gather'), step = (p: Vector3[]) => Math.max(...p.slice(1).map((x, i) => Vector3.Distance(x, p[i])));
    expect(most(off.turns, /Arm/)).toBeGreaterThan(70); expect(most(on.turns, /Arm/)).toBeLessThan(47); expect(step(off.at)).toBeGreaterThan(0.4); expect(step(on.at)).toBeLessThan(step(off.at) * 0.8); expect(on.put).toBe(true);
    const f = off.at.findIndex((p, i) => i > 0 && Vector3.Distance(p, off.at[i - 1]) > 0.4); for (const i of [f, f + 1]) expect(Math.abs(on.gap[i] - off.gap[i]), `in the hand ${i}`).toBeLessThan(0.01); expect(Vector3.Distance(on.at.at(-1)!, off.at.at(-1)!)).toBeLessThan(0.002);
  }, 120_000);
  it('the dribbling arm at a pick-up: turned to the ball no faster than an arm turns, not past its own shoulder, and put back after the draw', async () => {
    const off = await drawn(mode, 0, 'pickup'), on = await drawn(mode, 1, 'pickup'); console.info(mode, 'pickup', most(off.turns, /Right(Arm|ForeArm|Hand)/).toFixed(0), most(on.turns, /Right(Arm|ForeArm|Hand)/).toFixed(0));
    expect(most(off.turns, /Right(Arm|ForeArm|Hand)/)).toBeGreaterThan(70); expect(most(on.turns, /Right(Arm|ForeArm|Hand)/)).toBeLessThan(46); expect(on.put).toBe(true); CUTS.pickup.ball.forEach((p, f) => expect(Vector3.Distance(on.at[f], V(p)), `ball ${f}`).toBeLessThan(0.002));
  }, 120_000);
  it('the sprint: a held foot lets go as far as the leg is short of it, the knee does not snap straight and back', async () => {
    const off = await drawn(mode, 0, 'sprint'), on = await drawn(mode, 1, 'sprint'); expect(most(off.turns, /Leg$/, 40)).toBeGreaterThan(55); expect(most(on.turns, /Leg$/, 40)).toBeLessThan(40);
  }, 120_000);
  it('the planted leg keeps its own knee: turned out over the foot, it is not brought round to the front of the body', async () => {
    for (const lock of [false, true]) { const off = (await knee(mode, 0, lock)).worst, on = (await knee(mode, 1, lock)).worst; console.info(mode, lock ? 'lock' : 'planter', off.toFixed(1), on.toFixed(1)); expect(off).toBeGreaterThan(on * 1.3); expect(on).toBeLessThan(lock ? 12 : 10); }
  }, 120_000);
  it('a plant he runs past is let go of from where the foot is: the knee does not bend all at once at the end', async () => {
    const run = async (v: number) => {
      set(v); const b = await body(mode), an = new CharacterAnimator(b.scene, []), f = new FootPlant(b.sk, b.root as Mesh), t: Quaternion[][] = []; registerAuthoredClips(an, b.scene, b.sk); an.play('bball_defend_stance', { loop: true, fadeSec: 0 }); for (let i = 0; i < 10; i++) b.scene.render(); f.plant(); const s = f.debugFoot!;
      for (let i = 0; i < 26; i++) { b.root.position.z += 0.07; b.scene.render(); f.update(1 / 60); t.push(PARTS.map((x) => b.node(x).rotationQuaternion!.clone())); } b.scene.dispose(); b.engine.dispose(); return t.map((r) => [r[PARTS.indexOf(`${s}Leg`)], r[PARTS.indexOf(`${s}UpLeg`)]]);
    };
    const worst = (t: Quaternion[][]) => Math.max(...t.slice(3).flatMap((r, i) => r.map((q, k) => between(q, t[i + 2][k])))), off = worst(await run(0)), on = worst(await run(1)); console.info(mode, 'plant', off.toFixed(1), on.toFixed(1)); expect(on).toBeLessThan(12); expect(off).toBeGreaterThan(20);
  }, 120_000);
  it('a body put 68 cm further on in one frame takes its feet along', async () => {
    const put = async (v: number) => { set(v); const b = await body(mode), g = new FootGlide(b.scene, b.sk, b.root), t: Quaternion[][] = []; for (let i = 0; i < 40; i++) { if (i === 30) b.root.position.z += 0.68; b.scene.render(); t.push(PARTS.map((x) => b.node(x).rotationQuaternion!.clone())); } g.dispose(); b.scene.dispose(); b.engine.dispose(); return most(t, /Leg$/, 28); };
    const off = await put(0), on = await put(1); console.info(mode, 'put', off.toFixed(1), on.toFixed(1)); expect(on).toBeLessThan(15); expect(off).toBeGreaterThan(on + 20);
    const { scene, engine } = await body(mode); expect([putElsewhere(scene, 0.68, 1 / 60, 0.8), putElsewhere(scene, 0.2, 1 / 60, 0.8), putElsewhere(scene, 0.68, 1 / 10, 0.8), putElsewhere(scene, 0.9, 1 / 10, 0.8)]).toEqual([true, false, false, true]); scene.dispose(); engine.dispose();
  }, 120_000);
  it('a steal straight into an in-and-out: the hips and the legs go over to the move, not in one frame, and end in the same place', async () => {
    const play = async (v: number) => {
      set(v); const b = await body(mode), an = new CharacterAnimator(b.scene, []); registerAuthoredClips(an, b.scene, b.sk); const legs = MoveLegs.for(b.scene, b.sk, (n) => an.groupFor(n)), hips = b.node('Hips'), h: number[] = [], t: Quaternion[][] = [];
      const run = (n: number, loop: string, free: boolean) => { for (let i = 0; i < n; i++) { legs.drive({ loopClip: loop, rate: 1, speedMps: 3.5, dtSec: 1 / 60, free, fadeSec: 0.14 }); b.scene.render(); h.push(hips.position.y); t.push(PARTS.map((x) => b.node(x).rotationQuaternion!.clone())); } };
      an.play('bball_defend_stance', { loop: true, fadeSec: 0 }); for (let i = 0; i < 20; i++) b.scene.render(); an.play('bball_steal_reach', { fadeSec: 0.14, restart: true }); legs.begin('bball_defend_stance', true); run(12, 'bball_defend_stance', true);
      const at = h.length; an.play('bball_in_and_out_left', { fadeSec: 0.12, restart: true }); legs.begin('bball_dribble_jog'); run(26, 'bball_dribble_jog', false); b.scene.dispose(); b.engine.dispose(); return { hip: Math.max(...h.slice(at - 1).slice(1).map((y, i) => Math.abs(y - h[at - 1 + i]))), leg: most(t, /Leg$/, at), end: h.at(-1)! };
    };
    const off = await play(0), on = await play(1); console.info(mode, off, on); expect(off.hip).toBeGreaterThan(0.035); expect(on.hip).toBeLessThan(0.025); expect(off.leg).toBeGreaterThan(35); expect(on.leg).toBeLessThan(20); expect(on.end).toBeCloseTo(off.end, 2);
  }, 120_000);
  it('the hang, the spin layup and the drop step: the arm is out of the body, and the length, the feet and the hand at the release are the same', async () => {
    const groups = async (v: number) => { set(v); const b = await body(mode), an = new CharacterAnimator(b.scene, []); an.refine = await cleanerFor(b.scene, b.sk); registerAuthoredClips(an, b.scene, b.sk); return { b, g: (an as unknown as { groups: Map<string, AnimationGroup> }).groups }; };
    const a = await groups(0), z = await groups(1), names = Object.keys(PACK.clips); expect(names.length).toBeGreaterThanOrEqual(5);
    const bind = (b: Body) => b.sk.bones.map((x) => x.getTransformNode()!).map((n) => ({ n, q: n.rotationQuaternion!.clone(), p: n.position.clone() })), ra = bind(a.b), rz = bind(z.b);
    const pose = (b: Body, r: ReturnType<typeof bind>, g: AnimationGroup, t: number) => { for (const x of r) { x.n.rotationQuaternion = x.q.clone(); x.n.position.copyFrom(x.p); } for (const ta of g.targetedAnimations) (ta.target as unknown as Record<string, unknown>)[ta.animation.targetProperty] = (ta.animation.evaluate(t * ta.animation.framePerSecond) as { clone(): unknown }).clone(); b.root.computeWorldMatrix(true); for (const d of b.root.getDescendants(false)) (d as TransformNode).computeWorldMatrix?.(true); };
    const at = (b: Body, n: string) => b.node(n).getAbsolutePosition(), inside = (b: Body): number => { let deep = 0; const lo = at(b, 'Spine1'), up = at(b, 'Neck').subtract(lo).normalize(), sd = at(b, 'LeftArm').subtract(at(b, 'RightArm')).normalize(), fr = Vector3.Cross(sd, up).normalize(), top = Vector3.Dot(at(b, 'RightArm').subtract(lo), up);
      for (const s of ['Left', 'Right']) for (const t of [-0.6, 0, 0.25, 0.5, 0.75, 1]) { const q = Vector3.Lerp(at(b, `${s}ForeArm`), at(b, t < 0 ? `${s}Arm` : `${s}Hand`), Math.abs(t)).subtract(lo), h = Vector3.Dot(q, up); if (h > 0 && h < top) deep = Math.max(deep, 0.12 * (1 - Math.hypot(Vector3.Dot(q, sd) / 0.15, Vector3.Dot(q, fr) / 0.12))); } return deep; };
    for (const n of names) {
      const g0 = a.g.get(n)!, g1 = z.g.get(n)!, len = (g: AnimationGroup) => (g.to - g.from) / g.targetedAnimations[0].animation.framePerSecond; expect(len(g1), n).toBeCloseTo(len(g0), 3); let d0 = 0, d1 = 0;
      for (let k = 0, m = PACK.clips[n].n - 1; k <= m; k++) { const t = (len(g0) * k) / m; pose(a.b, ra, g0, t); pose(z.b, rz, g1, t); d0 = Math.max(d0, inside(a.b)); d1 = Math.max(d1, inside(z.b)); for (const x of ['LeftFoot', 'RightFoot', 'Head']) expect(Vector3.Distance(at(a.b, x), at(z.b, x)), `${n} ${x} ${t.toFixed(2)}`).toBeLessThan(0.02); }
      console.info(n, (d0 * 100).toFixed(1), (d1 * 100).toFixed(1)); expect(d1, n).toBeLessThan(0.015); if (/hang|spin/.test(n)) expect(d0, n).toBeGreaterThan(/hang/.test(n) ? 0.015 : 0.05);
    }
  }, 240_000);
});

// The owner's word: these stay exactly as they are. Every switch of this lane at 1, and nothing in them moves by a bit.
describe.each([['the Dunk Contest', 'dunk'], ['the Dunk Duel', 'dunkduel'], ['Karate Endless', 'karate'], ['the Physics Arena, 1v1', 'physics_arena'], ['the Physics Arena, 3v3', 'physics_arena_3v3']])('%s is locked', (_n, mode) => {
  it('bit for bit the same with every switch at 1: no height, no leg, no arm, no ball, no clip', async () => {
    set(0); const a = upInto(await body(mode), 'bball_block_reach'); set(1); const b = upInto(await body(mode), 'bball_block_reach'); expect(b).toEqual(a);
    const raw = (d: Awaited<ReturnType<typeof drawn>>) => JSON.stringify([d.turns.map((r) => r.map((q) => [q.x, q.y, q.z, q.w])), d.at.map((p) => [p.x, p.y, p.z]), d.gap]); for (const c of ['gather', 'scoop', 'sprint', 'pickup'] as const) expect(raw(await drawn(mode, 1, c)) === raw(await drawn(mode, 0, c)), c).toBe(true);
    for (const lock of [false, true]) expect(await knee(mode, 1, lock)).toEqual(await knee(mode, 0, lock));
    set(1); const l = await body(mode); expect(swapsClips(l.scene)).toBe(false); expect(putElsewhere(l.scene, 0.68, 1 / 60, 0.8)).toBe(false); expect(await cleanerFor(l.scene, l.sk)).toBeNull();
  }, 120_000);
});
