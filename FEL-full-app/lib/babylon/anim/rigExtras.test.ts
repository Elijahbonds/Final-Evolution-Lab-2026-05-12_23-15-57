// lane/rig-bar: the extended skeleton. The game's driver against the Python one that judged the pictures (rigExtras.fixture.json, made by
// scripts/avatar/rig/fixture.py), the 22 joints against the same body's plain file for every clip, the import gate, and the hand on a ball.
// The game loops here run on their own clock, both ways of asking the time: without a window Babylon times its clips by Date.now.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import '@babylonjs/loaders/glTF';
import { FreeCamera, LoadAssetContainerAsync, Matrix, Mesh, MeshBuilder, NullEngine, Quaternion, Scene, Vector3, type AssetContainer, type Skeleton, type TransformNode } from '@babylonjs/core';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import fixture from './rigExtras.fixture.json';
import { REQUIRED_BONES } from '../types/avatar';
import { boneNode } from './boneLookup';
import { CharacterAnimator } from './CharacterAnimator';
import { registerAuthoredClips } from './authored';
import { registerMirroredClips, SPAWN_MIRROR_BASES } from './mirrored-clips';
import { attachBallToHand, lowerForPalm, polishDribbleHand, wristForPalm } from './ballRig';
import { mountAnimPolish, type AnimPolishOpts } from './animPolish';
import { mountBallCarry } from './ballCarry';
import { armChain, reachArm, shapeReach } from './HandIK';
import { mountMotionLayers } from './motionLayers';
import { SCAN_IRON, seenIron } from './seenIron';
import { setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import { mountRimReach } from './rimReach';
import { gateContainerRig } from './rigNormalize';
import { EXTRA_PARENT, foldWeights, isExtended } from './rigNames';
import { HAND_SHAPES, shapeForClip, type HandShapeName } from './handShapes';
import { about, ballThing, fingerRoom, len, ringThing, seat, sub, turn, unit, wrap, type Q, type V } from './handGrip';
import { RigExtras, SNAP, auditExtras, felRigOf, installRigExtras, leanTo, readRigExtras, rigFileFor, swingTwist } from './rigExtras';
import { handPointsFromMeshes, handFlexAxisFromPoints } from './WristLayer';

const dir = path.resolve(__dirname, '../../../public/models/players');
const load = async (scene: Scene, f: string): Promise<AssetContainer> => LoadAssetContainerAsync(`data:model/gltf-binary;base64,${readFileSync(path.join(dir, f)).toString('base64')}`, scene, { pluginExtension: '.glb', pluginOptions: { gltf: { skipMaterials: true } } });
interface Body { skeleton: Skeleton; root: TransformNode; nodes: TransformNode[]; groups: ReturnType<AssetContainer['instantiateModelsToScene']>['animationGroups'] }
const spawn = (c: AssetContainer, k: number): Body => { const i = c.instantiateModelsToScene((n) => `${n}_c${k}`, false, { doNotInstantiate: true }), root = i.rootNodes[0] as TransformNode; return { skeleton: i.skeletons[0], root, nodes: [root, ...root.getDescendants(false)] as TransformNode[], groups: i.animationGroups }; };
const FILES = ['hero-one/hero-one', 'cast-one/cast-one'];
const scene = new Scene(new NullEngine()), at = new Map<string, AssetContainer>();
beforeAll(async () => { for (const f of FILES) for (const x of ['', '.rig']) at.set(f + x, await load(scene, `${f}${x}.glb`)); }, 120_000);
const deg = (a: number[], b: Quaternion): number => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b.x + a[1] * b.y + a[2] * b.z + a[3] * b.w))) * 180 / Math.PI;

describe('the driver does the sum the pictures were judged on', () => {
  it.each(fixture.cases.map((c) => [c.name, c] as const))('%s', (_n, c) => {
    const b = spawn(at.get(FILES[0] + '.rig')!, 1), x = new RigExtras(b.skeleton, felRigOf(b.nodes)!), J = c.joints as Record<string, number[]>;
    for (const [n, l] of Object.entries(J)) boneNode(b.skeleton, n)!.rotationQuaternion = new Quaternion(l[0], l[1], l[2], l[3]);
    const own = { flex: [0, 1, 2, 3, 4].map(() => [0, 0, 0] as V), spread: [0, 0, 0, 0, 0] };
    for (const s of ['Left', 'Right'] as const) {
      const g = (c.ball as Record<string, number[]> | null)?.[s];
      if (c.shape) x.setHand(s, HAND_SHAPES[c.shape as HandShapeName], g ? ballThing(g as V, 0.12) : null, g ? 1 : 0, -1);
      else x.setHand(s, { flex: x.rig.hands[s].curl, spread: own.spread }, null, 0, -1);
    }
    x.apply(1);
    for (const [n, l] of Object.entries(c.extras as Record<string, number[]>)) {
      const j = boneNode(b.skeleton, n)!; expect(deg(l, j.rotationQuaternion!), `${n} turn`).toBeLessThan(0.35);
      expect(Vector3.Distance(j.position, new Vector3(l[4], l[5], l[6])), `${n} place`).toBeLessThan(2e-4);
    }
    b.root.dispose();
  });
});

describe('the 22 joints', () => {
  it.each(FILES)('%s: same names, parents and bind as the plain file; every added joint only on top', (f) => {
    const a = spawn(at.get(f)!, 2), b = spawn(at.get(f + '.rig')!, 3), bare = (s: Skeleton) => s.bones.map((q) => q.name.replace(/_c\d+$/, ''));
    expect(isExtended(a.skeleton.bones)).toBe(false); expect(isExtended(b.skeleton.bones)).toBe(true);
    expect(bare(b.skeleton).slice(0, 22)).toEqual(bare(a.skeleton)); expect(b.skeleton.bones.length).toBe(22 + EXTRA_PARENT.size);
    for (let i = 0; i < 22; i++) {
      expect(b.skeleton.bones[i].getParent()?.name.replace(/_c\d+$/, '')).toBe(a.skeleton.bones[i].getParent()?.name.replace(/_c\d+$/, ''));
      expect(b.skeleton.bones[i].getAbsoluteInverseBindMatrix().equalsWithEpsilon(a.skeleton.bones[i].getAbsoluteInverseBindMatrix(), 1e-5)).toBe(true);
    }
    for (const n of REQUIRED_BONES) expect(bare(b.skeleton)).toContain(n);
    a.root.dispose(); b.root.dispose();
  });
  it.each(FILES)('%s: every clip gives them the same pose with the extras driven', (f) => {
    const make = (c: AssetContainer, k: number) => { const b = spawn(c, k); for (const g of b.groups) g.name = g.name.replace(/_c\d+$/, ''); const an = new CharacterAnimator(scene, b.groups); registerAuthoredClips(an, scene, b.skeleton); registerMirroredClips(an, scene, b.skeleton, SPAWN_MIRROR_BASES); return { b, an, groups: (an as unknown as { groups: Map<string, import('@babylonjs/core').AnimationGroup> }).groups }; };
    const A = make(at.get(f)!, 4), B = make(at.get(f + '.rig')!, 5), x = new RigExtras(B.b.skeleton, felRigOf(B.b.nodes)!);
    expect([...B.groups.keys()].sort()).toEqual([...A.groups.keys()].sort()); expect(A.groups.size).toBeGreaterThan(200);
    const pose = (g: import('@babylonjs/core').AnimationGroup, u: number) => { for (const t of g.targetedAnimations) { const v = t.animation.evaluate(g.from + (g.to - g.from) * u) as { clone?: () => unknown } | number, p = t.animation.targetProperty; (t.target as Record<string, unknown>)[p] = typeof v === 'object' && v?.clone ? v.clone() : v; } };
    const nodes = REQUIRED_BONES.map((n) => [n, boneNode(A.b.skeleton, n)!, boneNode(B.b.skeleton, n)!] as const); let worst = 0, where = '', n = 0;
    for (const [name, g] of A.groups) for (const u of [0, 0.35, 0.8]) {
      pose(g, u); pose(B.groups.get(name)!, u); x.setHand('Right', HAND_SHAPES.fist, null, 0, -1); x.apply(1);
      for (const [bn, p, q] of nodes) { const e = Vector3.Distance(p.position, q.position) + Math.max(...(['x', 'y', 'z', 'w'] as const).map((k) => Math.abs(p.rotationQuaternion![k] - q.rotationQuaternion![k]))); if (e > worst) { worst = e; where = `${name} ${bn}`; } } n++;
    }
    expect(n).toBeGreaterThan(600); expect(worst, where).toBeLessThan(1e-9);
    A.b.root.dispose(); B.b.root.dispose();
  }, 120_000);
  it.each(FILES)('%s: the wrist layer reads the same hand off it', (f) => {
    const [a, b] = ['', '.rig'].map((x, i) => { const q = spawn(at.get(f + x)!, 6 + i); return handFlexAxisFromPoints(handPointsFromMeshes(q.root.getChildMeshes().filter((m) => m.name.startsWith('Body')) as never, boneNode(q.skeleton, 'LeftHand')!, 'LeftHand'), 'Left')!; });
    expect(a).toBeTruthy(); expect(Vector3.Dot(a, b)).toBeGreaterThan(0.999);
  });
  it('at rest an added joint is its parent: a body nobody drives moves as its 22 joints do', () => {
    const b = spawn(at.get(FILES[0] + '.rig')!, 8), x = new RigExtras(b.skeleton, felRigOf(b.nodes)!); boneNode(b.skeleton, 'LeftForeArm')!.rotationQuaternion = new Quaternion(0.3, 0.5, 0.1, 0.8).normalize(); x.apply(1); x.apply(0);
    const skin = (n: string): Matrix => { const i = b.skeleton.bones.findIndex((q) => q.name.replace(/_c\d+$/, '') === n), t = boneNode(b.skeleton, n)!; t.computeWorldMatrix(true); return b.skeleton.bones[i].getAbsoluteInverseBindMatrix().multiply(t.getWorldMatrix()); };
    for (const [n, p] of EXTRA_PARENT) expect(skin(n).equalsWithEpsilon(skin(p), 2e-4), n).toBe(true);
    b.root.dispose();
  });
});

describe('made from the body beside it', () => {
  it.each(FILES.flatMap((f) => [f, `${f}.mobile`]))('%s', (f) => {      // red: that body changed and its extended twin did not. Run scripts/avatar/rig/onto.py again
    const read = (x: string): Buffer => readFileSync(path.join(process.cwd(), 'public/models/players', x)), rig = read(`${f}.rig.glb`), g = JSON.parse(rig.toString('utf8', 20, 20 + rig.readUInt32LE(12))) as { nodes: { extras?: { felRig?: { from?: string } } }[] };
    expect(g.nodes.find((n) => n.extras?.felRig)?.extras?.felRig?.from).toBe(createHash('sha256').update(read(`${f}.glb`)).digest('hex'));
  });
});
describe('gate 0', () => {
  it('takes both skeletons', () => { for (const f of FILES) for (const x of ['', '.rig']) expect(gateContainerRig(at.get(f + x)!, f + x)).toBe(true); });
  it('turns away an extended skeleton that lost a joint, hangs one from the wrong place, or carries a broken note', () => {
    const c = at.get(FILES[0] + '.rig')!, sk = c.skeletons[0], rig = felRigOf(c.transformNodes)!, find = (n: string) => sk.bones.findIndex((b) => b.name === n);
    const without = { bones: sk.bones.filter((b) => b.name !== 'LeftForeArmTwist2') } as unknown as Skeleton; expect(auditExtras(without, rig).join()).toContain('missing LeftForeArmTwist2');
    const wrong = { bones: sk.bones.map((b, i) => (i === find('RightHandIndex2') ? { name: b.name, getParent: () => sk.bones[find('RightHand')] } : b)) } as unknown as Skeleton; expect(auditExtras(wrong, rig).join()).toContain('RightHandIndex2 hangs from RightHand');
    expect(auditExtras(sk, { ...rig, drive: { ...rig.drive, foreB: undefined as unknown as number } }).join()).toContain('drive.foreB'); expect(auditExtras(sk, { ...rig, v: 9 }).join()).toContain('version 9');
    expect(auditExtras(sk, rig)).toEqual([]); expect(auditExtras(at.get(FILES[0])!.skeletons[0], null)).toEqual([]);
    const name = sk.bones[find('LeftHandThumb2')].name; sk.bones[find('LeftHandThumb2')].name = 'Oops'; expect(() => gateContainerRig(c, 'x')).toThrow(/extended skeleton: missing LeftHandThumb2/); sk.bones[find('Oops')].name = name;
  });
});

describe('the hands', () => {
  const hand = (f: string, s: 'Left' | 'Right') => { const b = spawn(at.get(f + '.rig')!, 9), h = new RigExtras(b.skeleton, felRigOf(b.nodes)!).hand(s); b.root.dispose(); return h; };
  it.each(FILES.flatMap((f) => (['Left', 'Right'] as const).map((s) => [f, s] as const)))('%s %s: no finger goes into a held, dribbled or palmed ball, and the fingertips are on it', (f, s) => {
    const h = hand(f, s);
    for (const n of ['hold', 'dribble', 'palm'] as const) for (const off of [[0, 0, 0], [0.004, 0, -0.004], [-0.004, 0.005, 0]] as V[]) {
      const c: V = [h.ball[0] + off[0], h.ball[1] + off[1], h.ball[2] + off[2]], t = ballThing(c, 0.12), q = seat(h, t), F = wrap(h, q.turn, t, HAND_SHAPES[n]); let on = 0;
      for (let i = 0; i < 5; i++) { const r = fingerRoom(h, q.turn, i, F[i], HAND_SHAPES[n].spread[i], t, i ? 0 : 1); expect(r, `${n} finger ${i}`).toBeGreaterThan(-0.0005); if (i && r < 0.002) on++; }
      expect(on, `${n}: fingers on the ball`).toBeGreaterThanOrEqual(3); expect(Math.abs(q.bend)).toBeLessThan(12);
    }
  });
  it.each(FILES)('%s: the fingers close round the iron and not through it', (f) => {
    const h = hand(f, 'Left'), l = unit(h.knuckles), n = h.palm, tube = 0.0275, near: V = [0, 1, 2].map((i) => h.knuckles[i] + n[i] * (tube + 0.014)) as V, k = n[0] * l[0] + n[1] * l[1] + n[2] * l[2], up = unit([-(n[0] - l[0] * k), -(n[1] - l[1] * k), -(n[2] - l[2] * k)]);
    const t = ringThing([0, 1, 2].map((i) => near[i] + l[i] * 0.2286) as V, up, 0.2286, tube), q = seat(h, t), F = wrap(h, q.turn, t, HAND_SHAPES.rim); let on = 0;
    for (let i = 1; i < 5; i++) { const r = fingerRoom(h, q.turn, i, F[i], HAND_SHAPES.rim.spread[i], t); expect(r).toBeGreaterThan(-0.0005); if (r < 0.002) on++; } expect(on).toBeGreaterThanOrEqual(3);
  });
  it('the ball moves less than 6 cm from where the game carried it', () => { for (const f of FILES) for (const [s, o] of [['Left', [-0.12, -0.04, -0.08]], ['Right', [0.12, -0.04, -0.08]]] as const) expect(len(sub(hand(f, s).ball, o as unknown as V))).toBeLessThan(0.06); });
  it.each(['bball_pullup_gather', 'bball_stepback_gather', 'dunk_charge_gather', 'dunk_gather_one'])('two hands on one ball: in %s the ball leans to the second hand, and that hand lies on it', (clip) => {
    const b = spawn(at.get(FILES[0] + '.rig')!, 10); for (const g of b.groups) g.name = g.name.replace(/_c\d+$/, ''); const an = new CharacterAnimator(scene, b.groups); registerAuthoredClips(an, scene, b.skeleton);
    const g = (an as unknown as { groups: Map<string, import('@babylonjs/core').AnimationGroup> }).groups.get(clip)!, x = new RigExtras(b.skeleton, felRigOf(b.nodes)!), L = x.hand('Left'), R = x.hand('Right'), nodes = [boneNode(b.skeleton, 'LeftHand')!, boneNode(b.skeleton, 'RightHand')!];
    for (const t of g.targetedAnimations) { const v = t.animation.evaluate(g.from + (g.to - g.from) * 0.5) as { clone?: () => unknown } | number; (t.target as Record<string, unknown>)[t.animation.targetProperty] = typeof v === 'object' && v?.clone ? v.clone() : v; }
    for (const n of nodes) { const up: TransformNode[] = []; for (let p: TransformNode | null = n; p; p = p.parent as TransformNode | null) up.push(p); for (const p of up.reverse()) p.computeWorldMatrix(true); }
    const M = nodes[0].getWorldMatrix().multiply(nodes[1].getWorldMatrix().clone().invert()), over = (c: V): V => Vector3.TransformCoordinates(Vector3.FromArray(c), M).asArray() as V;
    const to = leanTo(L, R, over); expect(to.w).toBeGreaterThan(0.9);
    const t = ballThing(over(turn(about(L.fore, (to.deg * Math.PI) / 180), L.ball)), 0.12), q = seat(R, t), room = Math.min(...R.pts.map((p) => t.room(turn(q.turn, p)))), F = wrap(R, q.turn, t, HAND_SHAPES.hold);
    for (const i of [0, 1, 2, 3, 4]) expect(Math.abs(fingerRoom(R, q.turn, i, F[i], HAND_SHAPES.hold.spread[i], t, i ? 0 : 1))).toBeLessThan(0.002);   // every fingertip rests on it
    expect(room).toBeGreaterThan(0); expect(room).toBeLessThan(0.02); b.root.dispose();
  });
  it('in frame time: a ball that arrives inside a hand is out of its skin within 10 frames, and no finger is left in it', () => {
    const b = spawn(at.get(FILES[0] + '.rig')!, 12), x = new RigExtras(b.skeleton, felRigOf(b.nodes)!);
    for (const s of ['Left', 'Right'] as const) { const h = x.hand(s), t = ballThing(turn(about(h.fore, (s === 'Left' ? 1 : -1) * 2), h.ball), 0.12);   // the ball 115 degrees round the forearm from this palm
      x.setHand(s, HAND_SHAPES.loose, null, 0, -1); for (let i = 0; i < 10; i++) x.setHand(s, HAND_SHAPES.dribble, t, 1, 1 / 60, 'k');
      const q = x.handState(s); expect(Math.min(...h.pts.map((p) => t.room(turn(q.turn, p))))).toBeGreaterThan(-0.002);
      for (const f of [1, 2, 3, 4]) expect(fingerRoom(h, q.turn, f, q.flex[f], q.spread[f], t)).toBeGreaterThan(-0.004); }
    b.root.dispose();
  });
  it('the free hand meets a ball that comes to it, and lets go of it: a real gather, frame by frame', () => {      // where the ball was in that hand's frame, read in the 1v1 (desktop, the man)
    const path_ = [[0.381, 0.269, -0.154], [0.381, 0.269, -0.154], [0.339, 0.195, -0.24], [0.319, 0.168, -0.234], [0.351, 0.203, -0.189], [0.382, 0.236, -0.143], [0.41, 0.252, -0.094], [0.43, 0.225, -0.038], [0.425, 0.149, 0.023], [0.335, 0.064, 0.041], [0.254, -0.013, 0.035], [0.205, -0.065, 0.013], [0.171, -0.096, 0.004], [0.149, -0.115, 0.008], [0.132, -0.127, 0.017], [0.129, -0.131, 0.038], [0.143, -0.122, 0.033], [0.142, -0.123, 0.045], [0.143, -0.123, 0.035], [0.149, -0.118, 0.022], [0.172, -0.107, 0.006], [0.225, -0.089, -0.001], [0.261, -0.084, 0.037], [0.247, -0.105, 0.108], [0.199, -0.133, 0.157], [0.189, -0.144, 0.179], [0.193, -0.147, 0.205], [0.193, -0.144, 0.234]] as V[];
    const b = spawn(at.get(FILES[0] + '.rig')!, 13), x = new RigExtras(b.skeleton, felRigOf(b.nodes)!), h = x.hand('Right'), deep: number[] = []; let was = path_[0];
    path_.forEach((c, i) => { const t = ballThing(c, 0.12), gap = Math.max(0, len(sub(c, h.knuckles)) - 0.12), up = (v: number): number => { const k = Math.max(0, Math.min(1, v)); return k * k * (3 - 2 * k); }, near = up((0.21 - gap) / 0.16);
      x.setHand('Right', HAND_SHAPES.dribble, t, near, 1 / 60, String(i), 0, Math.max(near, up((0.5 - gap) / 0.28)), ballThing(c.map((v, k) => v + (v - was[k]) * 1.2) as V, 0.12)); was = c;
      const q = x.handState('Right'); deep.push(-1000 * Math.min(...h.pts.map((p) => t.room(turn(q.turn, p))), ...[0, 1, 2, 3, 4].map((f) => fingerRoom(h, q.turn, f, q.flex[f], q.spread[f], t, f ? 0 : 1)))); });
    const said = deep.map((d) => d.toFixed(0)).join(' ');      // before this was solved where the hand is: 74 and 90 mm, 9 frames over 20
    expect(Math.max(...deep), said).toBeLessThan(30); expect(deep.filter((d) => d > 20).length, said).toBeLessThanOrEqual(1); expect(deep.filter((d) => d > 5).length, said).toBeLessThanOrEqual(5);
    b.root.dispose();
  });
  it('a body with no fingers: the flight and the hang move nothing', () => {
    const b = spawn(at.get(FILES[0])!, 14), ball = new Mesh('b', scene), hips = boneNode(b.skeleton, 'Hips')!; let step = (): void => undefined;
    const add_ = vi.spyOn(scene.onAfterAnimationsObservable, 'add').mockImplementation(((f: () => void) => { step = f; return null; }) as never), reach = mountRimReach({ scene, skeleton: b.skeleton, root: b.root, ball, rim: new Vector3(0, 3.05, 0), ringR: 0.2286 }); add_.mockRestore();
    b.root.position.set(0, 1.3, 0.35); const rest = hips.position.clone(), was = b.root.position.clone(), yaw = b.root.rotation.y; for (let i = 0; i < 20; i++) { reach.fly(0.62); reach.hang(true); step(); }
    expect(hips.position.equals(rest)).toBe(true); expect(b.root.position.equals(was)).toBe(true); expect(b.root.rotation.y).toBe(yaw); expect(reach.fall()).toBe(1); reach.dispose(); ball.dispose(); b.root.dispose();
  });
  it('the iron a hand takes is the one on the screen, not the wider hidden ring or the glow', () => {
    const s = new Scene(new NullEngine()), RIM = new Vector3(0, 3.05, -0.6); expect(seenIron(s, RIM)).toBeNull();
    const far = MeshBuilder.CreateTorus('rim', { diameter: 0.9, thickness: 0.055, tessellation: 32 }, s), rim = MeshBuilder.CreateTorus('rim', { diameter: 0.9, thickness: 0.055, tessellation: 32 }, s); far.position.set(0, 3.05, 20); rim.position.copyFrom(RIM);
    let i = seenIron(s, RIM)!; expect(i.R).toBeCloseTo(0.45, 2); expect(i.at.z).toBeCloseTo(-0.6, 5);      // a court with no scan: its own ring is the one seen
    rim.isVisible = far.isVisible = false; new Mesh('meshy_hoop_0_Mesh_0', s); i = seenIron(s, RIM)!; expect([i.R, i.tube]).toEqual([SCAN_IRON.r, SCAN_IRON.tube]); expect(i.at.y).toBeCloseTo(3.05 + SCAN_IRON.y, 5); s.dispose();
  });
  it.each(FILES.flatMap((f) => [[f, 0], [f, 0.09]] as const))('%s: a rim hang in the game\'s own order, the body moved %s m by the physics after the animations: both hands\' skin lies on the iron, the fingers over the top, and nothing is left behind', (f, falls) => {
    const s = new Scene(new NullEngine()); s.metadata = { felModeId: 'onevone' }; let T = 5000; const now = vi.spyOn(performance, 'now').mockImplementation(() => T), day = vi.spyOn(Date, 'now').mockImplementation(() => T), RIM = new Vector3(0, 3.05, -0.6); vi.spyOn(s.getEngine(), 'getDeltaTime').mockReturnValue(1000 / 60);
    new FreeCamera('c', new Vector3(0, 2, -3), s); setFeelUser(true); setFeelSession(null); setFeelOverride('anim.rigExtras', 1);
    return load(s, `${f}.rig.glb`).then((c) => {
      const rim = MeshBuilder.CreateTorus('rim', { diameter: 0.9, thickness: 0.055 }, s); rim.position.copyFrom(RIM); rim.isVisible = false; new Mesh('meshy_hoop_0_Mesh_0', s);
      const b = spawn(c, 16), n = (x: string): TransformNode => boneNode(b.skeleton, x)!; b.root.scaling.setAll(1); for (const g of b.groups) g.name = g.name.replace(/_c\d+$/, ''); const an = new CharacterAnimator(s, b.groups); registerAuthoredClips(an, s, b.skeleton);
      const ball = MeshBuilder.CreateSphere('b', { diameter: 0.24 }, s), layers = mountMotionLayers({ scene: s, skeleton: b.skeleton, root: b.root, ball, hinge: false });
      const reach = mountRimReach({ scene: s, skeleton: b.skeleton, root: b.root, ball, rim: RIM, ringR: 0.2286 }); layers.mountHinge(); ball.position.set(0, 0.2, 3);
      expect(installRigExtras({ scene: s, root: b.root, skeleton: b.skeleton, clip: () => an.currentGroup?.name ?? '', tier: 'desktop' })).not.toBeNull();
      let k = 0, hold = false; const at0 = new Vector3(), frame = (): void => { b.root.position.set(0, Math.sin(k * Math.PI) * 1.15, -0.6 + 1.6 * (1 - Math.min(1, k / 0.55)) - 0.16 * Math.min(1, k / 0.55)); b.root.rotationQuaternion = null; b.root.rotation.y = Math.PI; reach.fly(k); reach.hang(hold); reach.set(k > 0.45 && k < 0.8 ? 1 : 0, 'Left'); at0.copyFrom(b.root.position); T += 1000 / 60; s.render(); };
      if (falls) s.onBeforeRenderObservable.add(() => { if (k > 0.3) { b.root.position.y = at0.y - falls; b.root.position.z = at0.z - 0.015; } });
      an.play('dunk_score_hang', { loop: false }); for (let i = 0; i < 22; i++) { k = (0.64 * i) / 21; hold = i > 17; frame(); } for (let i = 0; i < 30; i++) frame(); b.skeleton.prepare(true);
      for (const side of ['LeftHand', 'RightHand']) { let least = 9, on = 0, over = 0; const v = new Vector3(), names = b.skeleton.bones.map((q) => q.name.replace(/_c\d+$/, ''));
      for (const m of b.root.getChildMeshes().filter((q) => q.skeleton && /body/i.test(q.name) && !/under/i.test(q.name) && q.getTotalVertices())) { const J = m.getVerticesData('matricesIndices')!, w = m.getVerticesData('matricesWeights')!, P = m.getPositionData(true, true)!, W = m.computeWorldMatrix(true); for (let i = 0; i < J.length / 4; i++) { let h = 0; for (let k = 0; k < 4; k++) if (names[J[i * 4 + k]].startsWith(side)) h += w[i * 4 + k]; if (h < 0.6) continue; Vector3.TransformCoordinatesFromFloatsToRef(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], W, v); const d = Math.hypot(Math.hypot(v.x, v.z + 0.6) - SCAN_IRON.r, v.y - 3.05 - SCAN_IRON.y) - SCAN_IRON.tube; least = Math.min(least, d); if (Math.abs(d) < 0.006) on++; if (v.y > 3.05 + SCAN_IRON.y + SCAN_IRON.tube) over++; } }
      expect(least, `${side} not in the iron`).toBeGreaterThan(-0.004); expect(least, `${side} on it`).toBeLessThan(0.004); expect(on).toBeGreaterThan(15); expect(over, 'fingers over the top').toBeGreaterThan(50); }
      expect(reach.fall()).toBe(1); hold = false; reach.hang(false); expect(reach.fall()).toBeLessThan(1); while (k < 1) { k = Math.min(1, k + 0.02); frame(); }
      const plain = n('Hips').position.clone(); for (let i = 0; i < 40; i++) { reach.set(0); T += 1000 / 60; s.render(); } an.play('dunk_score_hang', { loop: false }); expect(Math.hypot(plain.x - n('Hips').position.x, plain.z - n('Hips').position.z), 'the hips are the clip\'s own again').toBeLessThan(0.02);
      setFeelOverride('anim.rigExtras', 0); setFeelSession('UNKNOWN'); setFeelUser(false); now.mockRestore(); day.mockRestore(); s.dispose();
    });
  }, 60_000);
  it('the polish leaves a dribbling hand with its own palm to the carry, and any other body as before', () => {
    const b = spawn(at.get(FILES[0] + '.rig')!, 17), hand = boneNode(b.skeleton, 'LeftHand')!; hand.metadata = null; expect(polishDribbleHand(b.skeleton, 'LeftHand')).toBe('LeftHand'); expect(polishDribbleHand(b.skeleton, null)).toBeNull();
    hand.metadata = { felPalmAt: { along: 0.1, off: 0.1 } }; expect(polishDribbleHand(b.skeleton, 'LeftHand')).toBeNull(); b.root.dispose();
    for (const f of ['OneVOne', 'ThreeVThree', 'ThreePoint', 'Dunk']) { const src = readFileSync(path.resolve(__dirname, `../modes/${f}Mode.ts`), 'utf8'), all = src.match(/dribbleHand: /g)!.length; expect(src.match(/polishDribbleHand\(/g)!.length, f).toBe(all); }
  });
  it('a live dribble: the wrist stands behind the ball by the palm\'s own place, and any other body\'s target is not touched', () => {
    const b = spawn(at.get(FILES[0] + '.rig')!, 15), f = felRigOf(b.nodes)!.hands.Left, hand = boneNode(b.skeleton, 'LeftHand')!, elbow = boneNode(b.skeleton, 'LeftForeArm')!, c = elbow.computeWorldMatrix(true) && elbow.getAbsolutePosition().add(new Vector3(0.1, -0.12, 0.25));
    const arm = armChain(b.skeleton, 'Left')!, pole = new Vector3(-0.2, -0.3, -1), t = c.add(new Vector3(0, 0.12, 0)); hand.metadata = null; const was = t.clone(), P = { palmY: 1.1 }; wristForPalm(arm, t, 0.12, pole); expect(t.equals(was)).toBe(true); expect(lowerForPalm(hand, P)).toBe(P);
    const along = f.ball.reduce((s, v, i) => s + v * f.fore[i], 0), off = Math.hypot(...f.ball.map((v, i) => v - f.fore[i] * along)); hand.metadata = { felPalmAt: { along, off, fore: Vector3.FromArray(f.fore) } }; expect(lowerForPalm(hand, P).palmY).toBeLessThan(1.1);
    wristForPalm(arm, t, 0.12, pole); expect(Vector3.Distance(t, c)).toBeCloseTo(Math.hypot(...f.ball), 2); expect(t.y).toBeGreaterThan(c.y);
    // the elbow it counted on is the one the solve gives: the ball then lies where the palm holds it, along the hand and off it
    const sh = shapeReach(arm.shoulder.getAbsolutePosition(), elbow.getAbsolutePosition(), hand.getAbsolutePosition(), t, pole); reachArm(arm, sh.target, sh.pole); for (const q of [arm.shoulder, elbow, hand]) q.computeWorldMatrix(true); const got = Vector3.TransformCoordinates(c, hand.getWorldMatrix().clone().invert()), a = Vector3.Dot(got, Vector3.FromArray(f.fore)); expect(Math.abs(a - along), 'along the hand').toBeLessThan(0.02);
    b.root.dispose();
  });
  it.each(FILES)('%s: whole bounces with the polish on: the palm meets the ball at the top, lets it go to the floor, and never jumps', async (f) => {
    const s = new Scene(new NullEngine()); s.metadata = { felModeId: 'onevone' }; let T = 5000; const now = vi.spyOn(performance, 'now').mockImplementation(() => T), day = vi.spyOn(Date, 'now').mockImplementation(() => T); vi.spyOn(s.getEngine(), 'getDeltaTime').mockReturnValue(1000 / 60); new FreeCamera('c', new Vector3(0, 1, -3), s);
    setFeelUser(true); setFeelSession(null); setFeelOverride('anim.rigExtras', 1);
    const b = spawn(await load(s, `${f}.rig.glb`), 18), hand = boneNode(b.skeleton, 'LeftHand')!; b.root.scaling.setAll(1); for (const g of b.groups) g.name = g.name.replace(/_c\d+$/, ''); const an = new CharacterAnimator(s, b.groups); registerAuthoredClips(an, s, b.skeleton);
    installRigExtras({ scene: s, root: b.root, skeleton: b.skeleton, clip: () => an.currentGroup?.name ?? '', tier: 'desktop' }); const ball = MeshBuilder.CreateSphere('b', { diameter: 0.24 }, s); ball.metadata = { felPalmMirrorLeft: true }; attachBallToHand(ball, b.skeleton, 'LeftHand');
    const layers = mountMotionLayers({ scene: s, skeleton: b.skeleton, root: b.root, ball, hinge: false }), carry = mountBallCarry({ scene: s, ball, root: b.root, skeleton: b.skeleton, hoops: true }); layers.setContactHands(() => carry.move?.contactRig ?? []); layers.mountHinge();
    mountAnimPolish({ scene: s, skeleton: b.skeleton, root: b.root, ball, tag: 'me', role: () => 'carrier', onBall: () => true, dribbleHand: () => polishDribbleHand(b.skeleton, carry.active ? (carry.crossing ? 'both' : carry.handBone) : null) } as unknown as AnimPolishOpts);
    const names = b.skeleton.bones.map((q) => q.name.replace(/_c\d+$/, '')), skins = b.root.getChildMeshes().filter((q) => q.skeleton && /body/i.test(q.name) && !/under/i.test(q.name) && q.getTotalVertices()).map((q) => { const J = q.getVerticesData('matricesIndices')!, w = q.getVerticesData('matricesWeights')!, own: number[] = []; for (let i = 0; i < J.length / 4; i++) { let h = 0; for (let k = 0; k < 4; k++) if (names[J[i * 4 + k]].startsWith('LeftHand')) h += w[i * 4 + k]; if (h > 0.6) own.push(i); } return { m: q as Mesh, own }; });
    const rows: { y: number; gap: number; w: Vector3 }[] = []; let rec = false; s.onAfterCameraRenderObservable.add(() => { if (!rec) return; const at_ = ball.getAbsolutePosition(), v = new Vector3(); let gap = 9; for (const { m, own } of skins) { const P = m.getPositionData(true, true)!, W = m.getWorldMatrix(); for (const i of own) { Vector3.TransformCoordinatesFromFloatsToRef(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], W, v); gap = Math.min(gap, Vector3.Distance(v, at_) - 0.12); } } rows.push({ y: at_.y, gap, w: hand.getAbsolutePosition().clone() }); });
    an.play('bball_dribble_idle', { loop: true }); for (let k = 0; k < 250; k++) { T += 1000 / 60; rec = k > 80; carry.update(1 / 60, 0, true); s.render(); }
    const mid = rows.slice(1, -1), tops = mid.filter((r, k) => r.y > rows[k].y && r.y >= rows[k + 2].y), lows = mid.filter((r, k) => r.y < rows[k].y && r.y <= rows[k + 2].y); expect(tops.length).toBeGreaterThan(3); expect(lows.length).toBeGreaterThan(3);
    for (const r of tops) expect(Math.abs(r.gap), 'the palm is on the ball at the top').toBeLessThan(0.013);   // (0.006 before anim.polishCarryOn went on, 2026-12-30: an arm that jumps is brought there over a tenth of a second, so the palm is 4 to 12 mm off the ball at the top; without it 0 to 3)
    for (const r of lows) expect(r.gap, 'the hand is away from it at the floor').toBeGreaterThan(0.4);
    expect(rows.filter((r) => r.gap < -0.005).length, 'frames with the hand in the ball').toBeLessThan(10); expect(Math.min(...rows.map((r) => r.gap))).toBeGreaterThan(-0.02); expect(Math.max(...mid.map((r, k) => Vector3.Distance(r.w, rows[k].w))), 'the wrist never jumps').toBeLessThan(0.065);
    setFeelOverride('anim.rigExtras', 0); setFeelSession('UNKNOWN'); setFeelUser(false); now.mockRestore(); day.mockRestore(); s.dispose();
  }, 60_000);
  it('after a shot the wrist is bent down over the fingers, by no more than the clip lacks', () => {
    const b = spawn(at.get(FILES[0] + '.rig')!, 11), x = new RigExtras(b.skeleton, felRigOf(b.nodes)!);
    for (const s of ['Left', 'Right'] as const) { expect(Math.abs(x.bentNow(s))).toBeLessThan(0.02); x.setHand(s, HAND_SHAPES.release, null, 0, -1, '', 40); const h = x.hand(s), tips = turn(x.handState(s).turn, h.fore); expect((Math.acos(Math.min(1, tips[0] * h.fore[0] + tips[1] * h.fore[1] + tips[2] * h.fore[2])) * 180) / Math.PI).toBeCloseTo(40, 0); expect(tips[0] * h.palm[0] + tips[1] * h.palm[1] + tips[2] * h.palm[2]).toBeGreaterThan(h.fore[0] * h.palm[0] + h.fore[1] * h.palm[1] + h.fore[2] * h.palm[2]); }
    expect(SNAP.most).toBeLessThan(SNAP.deg); b.root.dispose();
  });
  it.each(FILES)('%s: a hand that has let go of the rim does not turn its palm back to it', async (f) => {
    const s = new Scene(new NullEngine()); s.metadata = { felModeId: 'onevone' }; setFeelUser(true); setFeelSession(null); setFeelOverride('anim.rigExtras', 1); new FreeCamera('c', new Vector3(0, 1, -3), s);
    const b = spawn(await load(s, `${f}.rig.glb`), 21), rim = MeshBuilder.CreateTorus('rim', { diameter: 0.9, thickness: 0.055 }, s); rim.isVisible = false; new Mesh('meshy_hoop_0_Mesh_0', s); b.root.scaling.setAll(1); b.root.computeWorldMatrix(true);
    const x = installRigExtras({ scene: s, root: b.root, skeleton: b.skeleton, clip: () => '', tier: 'desktop' })!, hand = boneNode(b.skeleton, 'LeftHand')!, h = x.extras.hand('Left'); let q: TransformNode | null = hand; const up: TransformNode[] = []; while (q) { up.unshift(q); q = q.parent as TransformNode | null; } for (const n of up) n.computeWorldMatrix(true);
    // the bar passes behind the back of the hand, 5 cm off it, and he falls past it
    const back = Vector3.TransformNormal(Vector3.FromArray(h.palm), hand.getWorldMatrix()).normalize().scale(-1); back.y = 0; back.normalize(); const k = Vector3.TransformCoordinates(Vector3.FromArray(h.knuckles), hand.getWorldMatrix()), most = (word: true | 'off'): number => {
      (hand.metadata as { felOnIron?: unknown }).felOnIron = word; let far = 0; for (let i = 0; i < 40; i++) { rim.position.copyFrom(k).addInPlace(back.scale(0.05 + SCAN_IRON.r)); rim.position.y += -0.1 + i * 0.005; rim.computeWorldMatrix(true); x.step(1 / 60); const T = x.extras.handState('Left').turn; far = Math.max(far, 2 * Math.acos(Math.min(1, Math.abs(T[3]))) * 180 / Math.PI); } for (let i = 0; i < 60; i++) { rim.position.y = 50; rim.computeWorldMatrix(true); x.step(1 / 60); } return far; };
    const holds = most(true), leaves = most('off'); expect(holds, 'the control: a hand on its way to the bar does turn').toBeGreaterThan(40); expect(leaves).toBeLessThan(8);
    setFeelOverride('anim.rigExtras', 0); setFeelSession('UNKNOWN'); setFeelUser(false); s.dispose();
  });
  it('a clip name picks a hand', () => { expect(shapeForClip('bball_defend_stance')).toBe('open'); expect(shapeForClip('boxing_jab')).toBe('fist'); expect(shapeForClip('run')).toBe('loose'); expect(shapeForClip('jumpshot')).toBe('loose'); for (const s of Object.values(HAND_SHAPES)) { expect(s.flex.length).toBe(5); expect(s.spread.length).toBe(5); } });
});

describe('small sums', () => {
  it('the twist follows past the half turn instead of flipping', () => { const z: V = [0, 0, 1], q = (a: number): Q => [0, 0, Math.sin(a / 2), Math.cos(a / 2)]; expect(swingTwist(q(3.3), z, 3.0).twist).toBeCloseTo(3.3, 5); expect(swingTwist(q(-3.3), z, -3.0).twist).toBeCloseTo(-3.3, 5); expect(swingTwist(q(0.4), z, 0).twist).toBeCloseTo(0.4, 5); });
  it('the file a body loads: only the finished players, only with the knob on', () => { const u = '/models/players/hero-one/hero-one.mobile.glb'; expect(rigFileFor(u, 0)).toBe(u); expect(rigFileFor(u, 1)).toBe('/models/players/hero-one/hero-one.mobile.rig.glb'); expect(rigFileFor('/models/elijah-hero.glb', 1)).toBe('/models/elijah-hero.glb'); });
  it('the knob answers in 1v1 and 3v3 only: never in a locked mode, the Closet or a scene with no mode', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('anim.rigExtras', 1);
    try { const at = (m?: string): number => readRigExtras({ metadata: m ? { felModeId: m } : null }); expect([at('onevone'), at('threevthree')]).toEqual([1, 1]); for (const m of ['dunk', 'dunkduel', 'karate', 'karate-vs', 'physics-arena', 'threepoint', undefined]) expect(at(m), String(m)).toBe(0); }
    finally { setFeelOverride('anim.rigExtras', 0); setFeelSession('UNKNOWN'); setFeelUser(false); }
  });
  it('folding leaves another body alone', () => { const I = [0, 1, 0, 0], W = [0.5, 0.5, 0, 0], r = foldWeights([{ name: 'LeftHand' }, { name: 'LeftHandThumb1' }], I, W); expect(r.idx).toBe(I); expect(r.w).toBe(W); });
});
