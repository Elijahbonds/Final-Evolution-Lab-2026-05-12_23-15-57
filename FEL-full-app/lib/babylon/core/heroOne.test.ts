// lane/hero-one: the finished 1v1 player (heroOne.ts) — the switch reaches one body only, and the two files are what the engine and the
// budgets need: Gate 0's 22 joints exactly where the kit's are, at most four influences, no torn skin over the clips 1v1 plays.
import { readFileSync, statSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, PBRMaterial, Quaternion, Scene, SceneLoader, TransformNode, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, AssetContainer, Skeleton } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { CharacterAnimator } from '../anim/CharacterAnimator';
import { buildAuthoredClip, registerAuthoredClips } from '../anim/authored';
import { scopeForMode } from '../anim/clipScope';
import { gateContainerRig } from '../anim/rigNormalize';
import { KIT_BODY_MOBILE_URL, KIT_BODY_URL } from './heroBody';
import { faceOutward, finishHeroOne, HERO_ONE, HERO_ONE_MOBILE_URL, HERO_ONE_URL, heroOneUrl, isFinishedBody, isHeroOneUrl, markFinished, roughOver } from './heroOne';
import { SKIN_DRY } from './skinShading';
import { CAST_ONE_MOBILE_URL, CAST_ONE_URL } from './castOne';

const pub = (u: string): string => `public${u}`;
interface Gltf { nodes: { name?: string; mesh?: number }[]; meshes: { name: string; extras?: { targetNames?: string[] }; primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[]; materials: { name: string; normalTexture?: unknown }[]; accessors: { count: number }[] }
const gltfOf = (u: string): Gltf => { const b = readFileSync(pub(u)); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) as Gltf; };
const tris = (g: Gltf): number => g.meshes.reduce((a, m) => a + m.primitives.reduce((s, p) => s + g.accessors[p.indices].count / 3, 0), 0);

/** How much of a part's triangles face against its own surface directions. */
function against(m: AbstractMesh): number {
  const P = m.getVerticesData('position')!, N = m.getVerticesData('normal')!, I = m.getIndices()!, v = (A: ArrayLike<number>, i: number) => new Vector3(A[i * 3], A[i * 3 + 1], A[i * 3 + 2]); let bad = 0;
  for (let t = 0; t < I.length; t += 3) { const a = v(P, I[t]), n = v(N, I[t]).add(v(N, I[t + 1])).add(v(N, I[t + 2])); if (Vector3.Dot(Vector3.Cross(v(P, I[t + 1]).subtract(a), v(P, I[t + 2]).subtract(a)), n) < 0) bad++; }
  return bad / (I.length / 3);
}
describe('no part is drawn inside out', () => {
  it('her braids, listed the wrong way round in both files, are turned once; every other part is left as the file has it', async () => {
    for (const [u, tier] of [[CAST_ONE_URL, 'desktop'], [CAST_ONE_MOBILE_URL, 'mobile'], [HERO_ONE_URL, 'desktop'], [HERO_ONE_MOBILE_URL, 'mobile']] as const) {
      const r = await up(pub(u)), was = new Map(r.meshes.map((m) => [m, [...m.getIndices()!].join()]));
      const wrong = r.meshes.filter((m) => m.material?.backFaceCulling === false && against(m) > 0.5); expect(wrong.length, u).toBeLessThanOrEqual(1);
      finishHeroOne(r.meshes, r.scene, tier);
      for (const m of r.meshes) { expect(against(m), `${u} ${m.name}`).toBeLessThan(0.25); if (!wrong.includes(m)) expect([...m.getIndices()!].join(), m.name).toBe(was.get(m)); expect(m.subMeshes.length).toBe(1); expect(faceOutward(m), m.name).toBe(false); }
      r.scene.dispose();
    }
  }, 240_000);
});

describe('the switch', () => {
  it('ships 0, and at 0 names no file for any mode', () => {
    expect(HERO_ONE).toBe(0);
    for (const m of ['onevone', 'dunk', 'threevthree', null]) for (const t of ['mobile', 'desktop', 'high']) expect(heroOneUrl(m, t, 0)).toBeNull();
  });
  it('on, it reaches 1v1 only, with the phone file on a phone', () => {
    expect([heroOneUrl('onevone', 'desktop', 1), heroOneUrl('onevone', 'mobile', 1)]).toEqual([HERO_ONE_URL, HERO_ONE_MOBILE_URL]);
    for (const m of ['dunk', 'dunkduel', 'threevthree', 'threepoint', 'library', '', undefined]) expect(heroOneUrl(m, 'desktop', 1), String(m)).toBeNull();
    expect([isHeroOneUrl(HERO_ONE_URL), isHeroOneUrl(HERO_ONE_MOBILE_URL), isHeroOneUrl(KIT_BODY_URL.male), isHeroOneUrl(null)]).toEqual([true, true, false, false]);
  });
  it('the library asks for it only for the player and falls back to the body it replaced; the Closet leaves a finished body alone', () => {
    const lib = readFileSync('lib/babylon/core/CharacterLibrary.ts', 'utf8');
    // (lane/hero-closet: the question moved out of the spawn into playerBody.ts, which every door asks; playerBody.test.ts holds the answer)
    expect(lib).toContain("const body = answerFor(scene, id, { live: !!opts.wears, today: role !== 'player' || mirror || opts.todayBody });");
    expect(lib).toContain('url = body.url; playerFallback = body.fallback;');
    expect(readFileSync('lib/babylon/core/characterPipeline.ts', 'utf8')).toMatch(/if \(isFinishedBody\(spawn\.root\)\) return spawn;[\s\S]*applyIdentity\(spawn, id\)/);
    const sc = new Scene(new NullEngine()), n = new TransformNode('n', sc); expect(isFinishedBody(n)).toBe(false); markFinished(n); expect(isFinishedBody(n)).toBe(true); expect(isFinishedBody(null)).toBe(false);
  });
  it('sweat still reaches a skin whose roughness is a map: dry is the map as painted, wet is shinier; a flat material is written as before', () => {
    expect(roughOver({ metadata: { felFinished: true } }, SKIN_DRY.roughness, SKIN_DRY.roughness)).toBe(1);
    expect(roughOver({ metadata: { felFinished: true } }, 0.34, SKIN_DRY.roughness)).toBeCloseTo(0.586, 2);
    expect([roughOver({ metadata: { felShaded: true } }, 0.34, 0.58), roughOver({}, 0.5, 0.58)]).toEqual([0.34, 0.5]);
  });
});

/** The torn-skin read (app/dev/model's stretch(), RETIRED_ATHLETES' measure) of one mesh as it stands. */
function torn(m: AbstractMesh): { cm: number; over20: number; nan: number } {
  const rest = m.getVerticesData('position')!, posed = m.getPositionData(true, true)!, idx = m.getIndices()!;
  const len = (a: ArrayLike<number>, i: number, j: number) => Math.hypot(a[i * 3] - a[j * 3], a[i * 3 + 1] - a[j * 3 + 1], a[i * 3 + 2] - a[j * 3 + 2]);
  const rs: number[] = []; for (let t = 0; t < idx.length; t += 9) { const r0 = len(rest, idx[t], idx[t + 1]); if (r0 > 1e-3) rs.push(len(posed, idx[t], idx[t + 1]) / r0); }
  rs.sort((x, y) => x - y); const k = rs[rs.length >> 1] || 1; let cm = 0, over20 = 0, nan = 0;
  for (let v = 0; v < posed.length; v++) if (!Number.isFinite(posed[v])) nan++;
  for (let t = 0; t < idx.length; t += 3) for (const [a, b] of [[idx[t], idx[t + 1]], [idx[t + 1], idx[t + 2]], [idx[t + 2], idx[t]]]) { const g = len(posed, a, b) - k * len(rest, a, b); if (g > cm) cm = g; if (g > 0.2) over20++; }
  return { cm: cm * 100, over20, nan };
}
const CLIPS = ['idle_stand', 'run', 'jumpshot', 'dunk_finish_tomahawk', 'dunk_flush_two', 'dunk_land_absorb_deep', 'bball_finger_roll', 'bball_layup_gather', 'bball_crossover_left', 'bball_defend_slide_left', 'bball_def_lunge_left', 'bball_ankle_slip'];
interface RigUp { scene: Scene; c: AssetContainer; sk: Skeleton; meshes: AbstractMesh[]; animator: CharacterAnimator; bind: Map<TransformNode, { p: Vector3; q: Quaternion }> }
async function up(file: string): Promise<RigUp> {
  const scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene); (scene.metadata ??= {}).felModeId = 'onevone';
  const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(file).toString('base64'), scene, undefined, '.glb');
  gateContainerRig(c, file); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
  const sk = c.skeletons[0], bind = new Map<TransformNode, { p: Vector3; q: Quaternion }>();
  for (const b of sk.bones) { const n = b.getTransformNode(); if (n) bind.set(n, { p: n.position.clone(), q: (n.rotationQuaternion ?? Quaternion.Identity()).clone() }); }
  const animator = new CharacterAnimator(scene, c.animationGroups); registerAuthoredClips(animator, scene, sk, scopeForMode('onevone'));
  return { scene, c, sk, meshes: c.meshes.filter((m) => !!m.skeleton && m.getTotalVertices() > 0), animator, bind };
}
const DEBUG = !!process.env.DBG;
function worst(r: RigUp): { cm: number; over20: number; nan: number; clips: number; at: string } {
  const out = { cm: 0, over20: 0, nan: 0, clips: 0, at: '' };
  for (const clip of CLIPS) {
    let g = r.scene.animationGroups.find((x) => x.name === clip);
    if (!g) { buildAuthoredClip(r.animator, r.scene, r.sk, clip); g = r.scene.animationGroups.find((x) => x.name === clip); }
    if (!g?.targetedAnimations.length) continue; out.clips++;
    for (let i = 0; i < 6; i++) {
      for (const [n, t] of r.bind) { n.position.copyFrom(t.p); n.rotationQuaternion = t.q.clone(); }
      const at = g.from + ((g.to - g.from) * i) / 5;
      for (const ta of g.targetedAnimations) if (ta.animation.targetProperty === 'rotationQuaternion') (ta.target as TransformNode).rotationQuaternion = (ta.animation.evaluate(at) as Quaternion).clone();
      for (const n of r.bind.keys()) n.computeWorldMatrix(true); for (const k of r.c.skeletons) k.prepare(true);   // the kit file carries one skeleton a part
      for (const m of r.meshes) { const s = torn(m); if (s.cm > out.cm) { out.cm = s.cm; out.at = `${m.name} in ${clip}`; } out.over20 = Math.max(out.over20, s.over20); out.nan += s.nan; }
    }
  }
  return out;
}

// a retired body out of git history, to check the measure on a body the eye retired: TORN_GLB=<file> npx vitest run …/heroOne.test.ts
it.runIf(!!process.env.TORN_GLB)('the measure retires a body the eye retired', async () => { const w = worst(await up(process.env.TORN_GLB!)); console.info('torn', JSON.stringify(w)); expect(w.over20).toBeGreaterThan(300); }, 240_000);

describe('the files', () => {
  const both = [HERO_ONE_URL, HERO_ONE_MOBILE_URL, CAST_ONE_URL, CAST_ONE_MOBILE_URL];   // him and her: one builder, one set of rules
  const rigs: Record<string, RigUp> = {};
  beforeAll(async () => { for (const u of [...both, KIT_BODY_URL.male]) rigs[u] = await up(pub(u)); }, 240_000);

  it('stand on the kit male’s 22 joints, each within a tenth of a millimetre', () => {
    const at = (r: RigUp) => new Map(r.sk.bones.map((b) => { const n = b.getTransformNode()!; n.computeWorldMatrix(true); return [b.name, n.getAbsolutePosition().clone()] as const; }));   // where the file stands them (an inverse bind also carries the kit's packing)
    for (const r of Object.values(rigs)) for (const [n, t] of r.bind) { n.position.copyFrom(t.p); n.rotationQuaternion = t.q.clone(); }
    const kit = at(rigs[KIT_BODY_URL.male]);
    for (const u of both) { const mine = at(rigs[u]); expect([...mine.keys()].sort()).toEqual([...kit.keys()].sort()); expect(mine.size).toBe(22); for (const [n, p] of mine) expect(Vector3.Distance(p, kit.get(n)!), `${u} ${n}`).toBeLessThan(1e-4); }
  });
  it('carry at most four influences a vertex, and no bone’s name on a mesh', () => {
    const bones = new Set(rigs[KIT_BODY_URL.male].sk.bones.map((b) => b.name));
    for (const u of both) for (const m of gltfOf(u).meshes) { expect(bones.has(m.name), m.name).toBe(false); for (const p of m.primitives) expect(Object.keys(p.attributes).filter((k) => /JOINTS|WEIGHTS/.test(k)).sort()).toEqual(['JOINTS_0', 'WEIGHTS_0']); }
  });
  it('hold their budgets: the console bar’s rows on desktop, part by part; on a phone no more than today’s phone body, in its file size too', () => {
    // docs/ART-BRIEF-CONSOLE-GRADE.md section 1. This was 45,000 to 60,000 for the whole of him before the bar went up (lane/cast-one): the rows add up to more than that.
    for (const u of [HERO_ONE_URL, CAST_ONE_URL]) {
      const g = gltfOf(u), of = (re: RegExp): number => g.meshes.filter((m) => re.test(m.name)).reduce((a, m) => a + m.primitives.reduce((q, p) => q + g.accessors[p.indices].count / 3, 0), 0);
      const rows: [string, RegExp, number, number][] = [['head', /^Body_face$/, 12_000, 20_000], ['head and body', /^Body(_face)?$/, 35_000, 45_000], ['hair', /^Hair_(?!lashes)/, 12_000, 20_000], ['jersey', /^Kit_tops/, 4_000, 8_000], ['shorts', /^Kit_shorts/, 3_000, 6_000], ['shoes', /^Kit_shoes/, 4_000, 8_000], ['eyes', /^eyes$/, 500, 1_000]];
      for (const [n, re, lo, hi] of rows) { expect(of(re), `${u} ${n}`).toBeGreaterThanOrEqual(lo); expect(of(re), `${u} ${n}`).toBeLessThanOrEqual(hi); }
      expect(tris(g), u).toBeLessThanOrEqual(80_000);
    }
    // what today's phone body draws: its body, eyes, one shirt, one pair of shorts and one pair of shoes (the kit file holds them all)
    const kit = gltfOf(KIT_BODY_MOBILE_URL.male), part = (n: string) => { const m = kit.nodes.find((x) => x.name === n && x.mesh !== undefined)!; return kit.meshes[m.mesh!].primitives.reduce((a, p) => a + kit.accessors[p.indices].count / 3, 0); };
    const today = ['Body', 'eyes', 'Kit_tops_top_lab', 'Kit_shorts_shorts_court', 'Kit_shoes_shoes_evo'].reduce((a, n) => a + part(n), 0); expect(today).toBe(29_062);
    for (const u of [HERO_ONE_MOBILE_URL, CAST_ONE_MOBILE_URL]) { expect(tris(gltfOf(u)), u).toBeLessThanOrEqual(today); expect(statSync(pub(u)).size, u).toBeLessThanOrEqual(statSync(pub(KIT_BODY_MOBILE_URL.male)).size); }
  });
  it('every part but the eyes, teeth and lashes has a normal map; the names the engine tints by are there', () => {
    for (const u of both) { const g = gltfOf(u); for (const m of g.materials) if (!/^(eyes|teeth|hair\.brows)$/.test(m.name)) expect(m.normalTexture, `${u} ${m.name}`).toBeTruthy(); const names = g.materials.map((m) => m.name); expect(names.some((n) => n.startsWith('skin'))).toBe(true); expect(names).toContain('eyes'); expect(names.some((n) => n.startsWith('jersey.'))).toBe(true); }
  });
  it('carry the face’s blink, brow and mouth shapes', () => {
    for (const u of both) { const t = gltfOf(u).meshes.flatMap((m) => m.extras?.targetNames ?? []); for (const n of ['eyeBlinkLeft', 'eyeBlinkRight', 'browDownLeft', 'mouthSmileRight', 'mouthPressLeft']) expect(t, `${u} ${n}`).toContain(n); }
  });
  it('do not tear: no edge past 20 cm over the clips 1v1 plays (and the measure does find a torn body)', () => {
    for (const u of both) { const w = worst(rigs[u]); if (DEBUG) console.log(u, JSON.stringify(w)); expect(w.clips).toBeGreaterThanOrEqual(11); expect(w, `${u} ${JSON.stringify(w)}`).toMatchObject({ over20: 0, nan: 0 }); }
    const kit = worst(rigs[KIT_BODY_URL.male]); if (DEBUG) console.log('KIT', JSON.stringify(kit), rigs[KIT_BODY_URL.male].meshes.map((m) => m.name + m.getTotalVertices()).join(' ')); expect(kit.over20, JSON.stringify(kit)).toBe(0);
    // the known-bad: the same kit body with every fortieth vertex tied to the wrong hand
    const bad = rigs[KIT_BODY_URL.male], body = bad.meshes.find((m) => m.name === 'Body') ?? bad.meshes[0], j = Float32Array.from(body.getVerticesData('matricesIndices')!), w = Float32Array.from(body.getVerticesData('matricesWeights')!), hand = bad.sk.bones.findIndex((b) => b.name === 'RightHand');
    for (let v = 0; v < j.length / 4; v += 40) { j.set([hand, 0, 0, 0], v * 4); w.set([1, 0, 0, 0], v * 4); }
    body.setVerticesData('matricesIndices', j); body.setVerticesData('matricesWeights', w); expect(worst(bad).over20).toBeGreaterThan(300);
  }, 240_000);
  it('the finishing pass keeps the file’s own maps', async () => {
    const r = rigs[HERO_ONE_URL]; const n = finishHeroOne(r.meshes, r.scene, 'desktop'); expect(n).toBe(gltfOf(HERO_ONE_URL).materials.length);
    { const { applyHairFlow } = await import('../creator/hair/hairFlow'); const hair = r.meshes.map((m) => m.material as PBRMaterial).filter((m) => m?.name.toLowerCase().startsWith('hair')); const was = hair.map((m) => m.roughness); expect(hair.length).toBeGreaterThan(0); applyHairFlow(r.meshes, r.scene, 'high'); expect(hair.map((m) => m.roughness)).toEqual(was); for (const m of hair) expect(m.anisotropy.isEnabled).toBe(false); }
    for (const m of new Set(r.meshes.map((q) => q.material as PBRMaterial).filter(Boolean))) { expect(m.environmentIntensity, m.name).toBe(1); expect(m.directIntensity, m.name).toBe(1); }   // the venue's light is taken as every body takes it
    for (const m of r.meshes) { expect(m.renderOutline).toBe(false); expect((m.metadata as { felNoInk?: boolean }).felNoInk).toBe(true); }
    // no part is ever culled: groundSnap measures each part's own box after this, so a box put right here would not last (his head left the defence stance)
    for (const m of r.meshes) { m.refreshBoundingInfo(true, true); expect(m.alwaysSelectAsActiveMesh, m.name).toBe(true); }
    for (const m of r.meshes) { const mat = m.material as PBRMaterial; if (/^skin/.test(mat.name)) { expect(mat.bumpTexture).toBeTruthy(); expect((mat.metadata as { felFinished?: boolean }).felFinished).toBe(true); expect(mat.roughness).toBe(1); }
      if (/^(jersey|shorts|shoes)/.test(mat.name)) { expect(mat.emissiveTexture, mat.name).toBe(mat.albedoTexture); expect(mat.emissiveColor.r, mat.name).toBeGreaterThan(0); }   // its own floor, so the light rig adds no white to the lettering
else if (/^skin/.test(mat.name)) { expect(mat.emissiveTexture, mat.name).toBeNull(); expect(mat.emissiveColor.r, mat.name).toBe(0); } }   // the rig's floor, as every body's
  });
});
