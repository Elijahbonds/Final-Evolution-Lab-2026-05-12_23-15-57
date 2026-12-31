// lane/motion-3v3-2: the knee that flipped behind him (footGlide), the guide arm that spun past its shoulder (animPolish), the shield arm wrung round (the mended
// clips), each behind its own switch at 0; and one test per locked mode that none of the three reaches it.
import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FreeCamera, LoadAssetContainerAsync, MeshBuilder, NullEngine, Quaternion, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, Skeleton } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { gateContainerRig } from './rigNormalize';
import { findBone } from './boneLookup';
import { bindFrame } from './bindFrame';
import { CharacterAnimator } from './CharacterAnimator';
import { registerAuthoredClips } from './authored';
import { FootGlide, GLIDE_KNEE_ON } from './footGlide';
import { EASE_PACE_ON, GUIDE_ARM_ON, mountAnimPolish } from './animPolish';
import { SHOULDER_CLIPS_ON, SHOULDER_PACK, cleanerFor, setCleanPack, swapsClips, type CleanPack } from './cleanClips';
import { COURT_GAMES } from './clipScope';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

const ROOT = join(__dirname, '..', '..', '..'), PACK = JSON.parse(readFileSync(join(ROOT, 'public/models/clips/clean/shoulder.json'), 'utf8')) as CleanPack;
const KNOBS = ['anim.glideKneeOn', 'anim.guideArmOn', 'anim.easePaceOn', 'anim.shoulderClipsOn'] as const, DEG = 180 / Math.PI;
/** lane/motion-3v3-3's six, on since 2026-12-30, mend some of the same frames: held at 0 here, so that what these four do is still measured against the fault itself. */
const LATER = ['anim.riseFirstOn', 'anim.legReachOn', 'anim.pelvisEaseOn', 'anim.takeBallOn', 'anim.dribbleArmOn', 'anim.armClipsOn',
  'anim.cleanClipsOn', 'anim.polishCarryOn', 'anim.polishLand', 'anim.polishKnee'] as const;   // and the motion bar's four, on since the same day (cleanMotion.ts)
const set = (v: number | null) => { if (v === null) resetFeelForTests(); setFeelUser(true); setFeelSession(null); if (v !== null) { for (const k of KNOBS) setFeelOverride(k, v); for (const k of LATER) setFeelOverride(k, 0); } setCleanPack(SHOULDER_PACK, PACK); };
afterEach(() => { resetFeelForTests(); });
const between = (a: Quaternion, b: Quaternion) => 2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(a, b)))) * DEG;
async function body(modeId: string, file = 'fel-hero.glb') {
  const engine = new NullEngine(); (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60;
  const scene = new Scene(engine); scene.metadata = { felModeId: modeId }; new FreeCamera('c', new Vector3(0, 1.5, -4), scene);
  const c = await LoadAssetContainerAsync('data:model/gltf-binary;base64,' + readFileSync(join(ROOT, 'public/models', file)).toString('base64'), scene, { pluginExtension: '.glb', pluginOptions: { gltf: { skipMaterials: true } } });
  gateContainerRig(c, file); c.addAllToScene(); for (const g of c.animationGroups) g.stop(); const sk = c.skeletons[0], root = c.rootNodes[0] as TransformNode;
  const node = (n: string) => findBone(sk, n)!.getTransformNode()!; return { engine, scene, sk, root, node };
}
type Body = Awaited<ReturnType<typeof body>>;
const clipsOf = async (b: Body) => { const an = new CharacterAnimator(b.scene, []); an.refine = await cleanerFor(b.scene, b.sk); registerAuthoredClips(an, b.scene, b.sk); return (an as unknown as { groups: Map<string, AnimationGroup> }).groups; };
const rest = (sk: Skeleton) => { for (const [n, x] of bindFrame(sk).bind) { n.rotationQuaternion = x.q.clone(); n.position.copyFrom(x.p); } };
const pose = (b: Body, g: AnimationGroup, sec: number) => { rest(b.sk); const fps = g.targetedAnimations[0].animation.framePerSecond, len = (g.to - g.from) / fps; for (const t of g.targetedAnimations) (t.target as unknown as Record<string, unknown>)[t.animation.targetProperty] = (t.animation.evaluate(g.from + Math.min(len, sec) * fps) as Quaternion).clone(); };

/** The two cuts are the game's own play (joint turns only, scripts/probes/motion-bar/play-ext.mjs): a stumble after an ankle breaker, the end of a hesitation, a reverse layup out of a dribble, a layup's gather as the ball leaves the hand. */
interface Cut { chain: { p: number[]; q: number[]; s: number[] }[]; bones: { name: string; p: number[]; s: number[] }[]; root: number[][]; hips: number[][]; legs: number[][]; names: string[]; q: number[][]; ball: number[][]; hand: (string | null)[]; clip: string[] }
const CUTS = JSON.parse(readFileSync(join(__dirname, 'motion3v3Two.fixture.json'), 'utf8')) as { stumble: Cut; hesi: Cut; finish: Cut; letgo: Cut };
const V = (a: number[], o = 0) => new Vector3(a[o], a[o + 1], a[o + 2]), Q = (a: number[], o = 0) => new Quaternion(a[o], a[o + 1], a[o + 2], a[o + 3]).normalize();
/** The body as it stood in that game: its joints' places and the nodes over its hips. */
function stand(b: Body, c: Cut) {
  const root = new TransformNode('live', b.scene); let top = root; for (const n of c.chain.slice(1)) { const t = new TransformNode('over', b.scene); t.parent = top; t.position = V(n.p); t.rotationQuaternion = Q(n.q); t.scaling = V(n.s); top = t; }
  root.scaling = V(c.chain[0].s); for (const x of c.bones) { const n = b.node(x.name); n.position = V(x.p); n.scaling = V(x.s); } b.node('Hips').parent = top; return { root, at: (r: number[], h: number[]) => { root.position = V(r); root.rotationQuaternion = Q(r, 3); b.node('Hips').position = V(h); b.node('Hips').rotationQuaternion = Q(h, 3); }, settle: () => { root.computeWorldMatrix(true); for (const n of root.getDescendants(false)) (n as TransformNode).computeWorldMatrix(true); } };
}
const LEGS = ['LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];
/** The stumble with the foot glide over it: the leg turns it leaves, and where the ankles are (m). */
async function stumble(modeId: string, v: number | null): Promise<{ turns: Quaternion[][]; feet: Vector3[] }> {
  set(v); const b = await body(modeId), c = CUTS.stumble, s = stand(b, c), glide = FootGlide.for(b.scene, b.sk, s.root) as unknown as { apply(): void }, turns: Quaternion[][] = [], feet: Vector3[] = [];
  c.root.forEach((r, f) => { s.at(r, c.hips[f]); LEGS.forEach((n, k) => { b.node(n).rotationQuaternion = Q(c.legs[f], k * 4); }); s.settle(); glide.apply(); turns.push(LEGS.map((n) => b.node(n).rotationQuaternion!.clone())); for (const n of ['LeftFoot', 'RightFoot']) { b.node(n).computeWorldMatrix(true); feet.push(b.node(n).getAbsolutePosition().clone()); } });
  b.scene.dispose(); b.engine.dispose(); return { turns, feet };
}
/** The hesitation's end with the glide and then the polish pass's foot lock over it: the leg turns as drawn. */
async function hesi(modeId: string, v: number | null): Promise<{ turns: Quaternion[][]; feet: Vector3[] }> {
  set(v); const b = await body(modeId), c = CUTS.hesi, s = stand(b, c), glide = FootGlide.for(b.scene, b.sk, s.root) as unknown as { apply(): void }, polish = mountAnimPolish({ scene: b.scene, skeleton: b.sk, root: s.root }), turns: Quaternion[][] = [], feet: Vector3[] = [];
  b.scene.onAfterRenderObservable.add(() => { turns.push(LEGS.map((n) => b.node(n).rotationQuaternion!.clone())); for (const n of ['LeftFoot', 'RightFoot']) feet.push(b.node(n).getAbsolutePosition().clone()); }, undefined, true);
  c.root.forEach((r, f) => { s.at(r, c.hips[f]); LEGS.forEach((n, k) => { b.node(n).rotationQuaternion = Q(c.legs[f], k * 4); }); s.settle(); glide.apply(); b.scene.render(); });
  polish.dispose(); b.scene.dispose(); b.engine.dispose(); return { turns, feet };
}
/** The reverse layup with the polish pass over it: both arms as drawn, how far the free wrist is from the ball at its nearest, is the pose put back after the draw. */
async function finish(modeId: string, v: number | null, name: 'finish' | 'letgo' = 'finish'): Promise<{ arm: Quaternion[][]; other: Quaternion[][]; gap: number; put: boolean; deep: number }> {
  set(v); const b = await body(modeId), c = CUTS[name], s = stand(b, c), ball = MeshBuilder.CreateSphere('ball', { diameter: 0.24 }, b.scene), ARMS = ['RightArm', 'RightForeArm', 'RightHand', 'LeftArm', 'LeftForeArm', 'LeftHand'];
  const g = { isPlaying: true, name: '', weight: 1, stop() { /* */ }, dispose() { /* */ }, targetedAnimations: [{ target: b.node('Hips') }] }; Object.defineProperty(b.scene, 'animationGroups', { value: [g], configurable: true });
  const polish = mountAnimPolish({ scene: b.scene, skeleton: b.sk, root: s.root, ball }), all = () => ARMS.map((n) => b.node(n).rotationQuaternion!.clone()), arm: Quaternion[][] = [], other: Quaternion[][] = []; let gap = 9, put = true, deep = 0;
  b.scene.onAfterRenderObservable.add(() => { const q = all(); arm.push(q.slice(0, 3)); other.push(q.slice(3)); gap = Math.min(gap, Vector3.Distance(b.node('RightHand').getAbsolutePosition(), ball.getAbsolutePosition()));
    // how deep the right arm, upper arm and forearm, is in the chest (15 cm to each side, 12 to the front, off the player's skin)
    const at = (n: string) => b.node(n).getAbsolutePosition(), lo = at('Spine1'), up = at('Neck').subtract(lo).normalize(), sd = at('LeftArm').subtract(at('RightArm')).normalize(), fr = Vector3.Cross(sd, up).normalize(), top = Vector3.Dot(at('RightArm').subtract(lo), up);
    for (const t of [-0.6, 0, 0.25, 0.5, 0.75, 1]) { const q = Vector3.Lerp(at('RightForeArm'), at(t < 0 ? 'RightArm' : 'RightHand'), Math.abs(t)).subtract(lo), h = Vector3.Dot(q, up); if (h > 0 && h < top) deep = Math.max(deep, 0.12 * (1 - Math.hypot(Vector3.Dot(q, sd) / 0.15, Vector3.Dot(q, fr) / 0.12))); } }, undefined, true);
  c.root.forEach((r, f) => {
    g.name = c.clip[f]; s.at(r, c.hips[f]); c.names.forEach((n, k) => { if (n !== 'Hips') b.node(n).rotationQuaternion = Q(c.q[f], k * 4); }); ball.setParent(null); s.settle(); ball.position = V(c.ball[f]); ball.rotationQuaternion = Quaternion.Identity(); if (c.hand[f]) ball.setParent(b.node(c.hand[f]!)); ball.computeWorldMatrix(true);
    const before = all(); b.scene.render(); put = put && all().every((q, i) => q.equalsWithEpsilon(before[i], 1e-9));
  });
  polish.dispose(); b.scene.dispose(); b.engine.dispose(); return { arm, other, gap, put, deep };
}
const place = (b: Body, n: string) => { b.root.computeWorldMatrix(true); for (const x of b.root.getDescendants(false)) (x as TransformNode).computeWorldMatrix?.(true); return b.node(n).getAbsolutePosition(); };
/** The upper arm's turn about its own length against the chest, from the rest pose (degrees). */
function twist(b: Body, s: 'Left' | 'Right'): number {
  const bind = bindFrame(b.sk).bind, q0 = bind.get(b.node(`${s}Shoulder`))!.q.multiply(bind.get(b.node(`${s}Arm`))!.q), r = Quaternion.Inverse(q0).multiply(b.node(`${s}Shoulder`).rotationQuaternion!.multiply(b.node(`${s}Arm`).rotationQuaternion!)), x = b.node(`${s}ForeArm`).position.clone().normalize(), g = r.w < 0 ? -1 : 1, a = 2 * Math.atan2(g * (r.x * x.x + r.y * x.y + r.z * x.z), g * r.w) * DEG;
  return a > 180 ? a - 360 : a;
}
const most = (rows: Quaternion[][], from = 1) => Math.max(...rows.slice(from).map((r, i) => Math.max(...r.map((q, k) => between(q, rows[i + from - 1][k])))));
const same = (a: Quaternion[][], b: Quaternion[][]) => a.length === b.length && a.every((r, i) => r.every((q, k) => q.x === b[i][k].x && q.y === b[i][k].y && q.z === b[i][k].z && q.w === b[i][k].w));

describe('the switches', () => {
  it('ship at 1 (the owner, "Yes to the picks", 2026-12-29), one row each, and only 1v1 and 3v3 have them', () => {
    expect([GLIDE_KNEE_ON, GUIDE_ARM_ON, EASE_PACE_ON, SHOULDER_CLIPS_ON]).toEqual([1, 1, 1, 1]); for (const k of KNOBS) { const r = FEEL_KNOBS.filter((x) => x.id === k); expect(r, k).toHaveLength(1); expect(r[0].def, k).toBe(1); expect(existsSync(join(ROOT, r[0].source!.split(' ')[0])), k).toBe(true); }
    expect([...COURT_GAMES].sort()).toEqual(['onevone', 'threevthree']);
  });
});
describe.each(['threevthree', 'onevone'])('in %s', (mode) => {
  it('the stumble: the thigh that turned half round in a frame stays with the clip, and the feet land where they did', async () => {
    const off = await stumble(mode, 0), on = await stumble(mode, 1); expect(most(off.turns, 40)).toBeGreaterThan(65); expect(most(on.turns, 40)).toBeLessThan(35);
    expect(Math.max(...on.feet.map((p, i) => Vector3.Distance(p, off.feet[i])))).toBeLessThan(0.01);
  }, 120000);
  it('the hesitation: the thigh the foot lock turned half round and back stays with the clip', async () => {
    const off = await hesi(mode, 0), on = await hesi(mode, 1); expect(most(off.turns, 60)).toBeGreaterThan(90); expect(most(on.turns, 60)).toBeLessThan(35);
    expect(Math.max(...on.feet.slice(120).map((p, i) => Vector3.Distance(p, off.feet[i + 120])))).toBeLessThan(0.02);
  }, 120000);
  it('the reverse layup: the free arm turns to the ball at its joints, gets as near, stays out of the chest, and is put back after the draw', async () => {
    const off = await finish(mode, 0), on = await finish(mode, 1); expect(most(off.arm)).toBeGreaterThan(100); expect(most(on.arm)).toBeLessThan(35); expect(on.gap).toBeLessThan(off.gap + 0.05); expect(on.put).toBe(true); expect(off.deep).toBeGreaterThan(0.06); expect(on.deep).toBeLessThan(0.03);
  }, 120000);
  it('the arm that let the ball go catches up with the move at the move\'s own pace, not in one jump', async () => {
    const off = await finish(mode, 0, 'letgo'), on = await finish(mode, 1, 'letgo'); expect(most(off.other)).toBeGreaterThan(75); expect(most(on.other)).toBeLessThan(40); expect(on.put).toBe(true);
    const n = off.other.length - 1; on.other[n].forEach((q, i) => expect(between(q, off.other[n][i])).toBeLessThan(3));   // (and it has caught up)
  }, 120000);
  it('the hooks, the post-up and the ankle slip: no upper arm turned past a shoulder, the hands and every other bone where they were, the same length', async () => {
    set(0); const a = await body(mode), was = await clipsOf(a); set(1); const b = await body(mode), now = await clipsOf(b);
    for (const [n, side] of [['bball_hook', 'Left'], ['bball_hook_left', 'Right'], ['bball_post_up', 'Left'], ['bball_ankle_slip', 'Right']] as const) {
      const g0 = was.get(n)!, g1 = now.get(n)!, len = (g: AnimationGroup) => (g.to - g.from) / g.targetedAnimations[0].animation.framePerSecond; expect(len(g1), n).toBeCloseTo(len(g0), 3); let w0 = 0, w1 = 0;
      for (let k = 0, m = PACK.clips[n].n - 1; k <= m; k += 1) {   // (on the file's own frames: between two frames a fast arm is up to 3 degrees off either way of joining them)
        const t = (len(g0) * k) / m; pose(a, g0, t); pose(b, g1, t); w0 = Math.max(w0, Math.abs(twist(a, side))); w1 = Math.max(w1, Math.abs(twist(b, side)));
        for (const x of ['LeftHand', 'RightHand', 'Head', 'LeftFoot', 'RightFoot']) expect(Vector3.Distance(place(a, x), place(b, x)), `${n} ${x} at ${t.toFixed(2)}`).toBeLessThan(0.02);
        const free = side === 'Left' ? 'Right' : 'Left'; for (const x of ['Spine2', `${free}Arm`, `${free}ForeArm`, 'LeftUpLeg', 'RightLeg']) expect(between(a.node(x).rotationQuaternion!, b.node(x).rotationQuaternion!), `${n} ${x}`).toBeLessThan(1.5);
      }
      expect(w0, `${n} today`).toBeGreaterThan(130); expect(w1, `${n} mended`).toBeLessThan(100);
    }
  }, 120000);
});
// The owner's word: these stay exactly as they are. Every switch of this lane at 1, and nothing in them moves by a bit.
describe.each([['the Dunk Contest', 'dunk', 'DunkMode'], ['the Dunk Duel', 'dunkduel', 'DunkDuelMode'], ['Karate Endless', 'karate', 'KarateEndlessMode'], ['the Physics Arena', 'physics_arena', 'PhysicsArenaMode'], ['the Physics Arena, 3v3', 'physics_arena_3v3', 'PhysicsArena3v3Mode']])('%s is locked', (_name, modeId, file) => {
  it('nothing of this lane reaches it: no knee, no arm, no clip', async () => {
    const src = readFileSync(join(ROOT, 'lib/babylon/modes', `${file}.ts`), 'utf8'); expect(src).not.toMatch(/FootGlide\.for/); if (file !== 'DunkMode') expect(src).not.toMatch(/mountAnimPolish/);
    const legs = [await stumble(modeId, 0), await stumble(modeId, 1)]; expect(same(legs[0].turns, legs[1].turns)).toBe(true);
    const lock = [await hesi(modeId, 0), await hesi(modeId, 1)]; expect(same(lock[0].turns, lock[1].turns)).toBe(true);
    const arms = [await finish(modeId, 0), await finish(modeId, 1)]; expect(same(arms[0].arm, arms[1].arm) && same(arms[0].other, arms[1].other)).toBe(true);
    const go = [await finish(modeId, 0, 'letgo'), await finish(modeId, 1, 'letgo')]; expect(same(go[0].arm, go[1].arm) && same(go[0].other, go[1].other)).toBe(true);
    set(1); const b = await body(modeId); expect(swapsClips(b.scene)).toBe(false); expect(await cleanerFor(b.scene, b.sk)).toBeNull();
  }, 120000);
});
// As shipped (no switch touched), the two dunk modes are what they are on main: the same as with this lane's switches and the third part's at 0.
describe.each([['the Dunk Contest', 'dunk'], ['the Dunk Duel', 'dunkduel']])('%s as it ships', (_name, modeId) => {
  it('is main\'s, bit for bit: legs, foot lock, arms, clips', async () => {
    const all = async () => [(await stumble(modeId, null)).turns, (await hesi(modeId, null)).turns, (await finish(modeId, null)).arm, (await finish(modeId, null)).other, (await finish(modeId, null, 'letgo')).arm, (await finish(modeId, null, 'letgo')).other];
    set(null); const shipped = await all(), off = [(await stumble(modeId, 0)).turns, (await hesi(modeId, 0)).turns, (await finish(modeId, 0)).arm, (await finish(modeId, 0)).other, (await finish(modeId, 0, 'letgo')).arm, (await finish(modeId, 0, 'letgo')).other];
    shipped.forEach((t, i) => expect(same(t, off[i]), String(i)).toBe(true)); set(null); const b = await body(modeId); expect(swapsClips(b.scene)).toBe(false); expect(await cleanerFor(b.scene, b.sk)).toBeNull();
  }, 120000);
});
