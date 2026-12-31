// A T-shirt's shoulder is set with the arms out, and the skin under it is cut there (lane/cloth-bar, 2026-12-29): measured in the batting stance, the arm pit stayed drawn and showed as a hole.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Bone, Matrix, Mesh, NullEngine, Scene, Skeleton, VertexData } from '@babylonjs/core';
import { armsOutPose, setArmsOut } from './armsOut';
import { computeBodyMask, coverAgain, skinnedWorld } from './bodyMask';
import { parseGarmentSet } from './kitGarmentSet';

const SETS = 'public/models/kits/sets', read = (f: string) => { const b = readFileSync(`${SETS}/${f}`); return parseGarmentSet(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); };
/** One square metre of cloth or skin on one bone, bound at `units` to the metre. */
function sheet(scene: Scene, name: string, units: number, y: number): Mesh {
  const sk = new Skeleton(name, name, scene), at = Matrix.Scaling(units, units, units).multiply(Matrix.Translation(0, 0.4 * units, 0)); new Bone('Hips', sk, null, at.clone(), null, at.clone());
  const m = new Mesh(name, scene), v = new VertexData(); v.positions = [-1, y, -1, 1, y, -1, 1, y, 1, -1, y, 1].map((q) => q * units); v.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]; v.indices = [0, 1, 2, 0, 2, 3];
  v.matricesIndices = new Array(16).fill(0); v.matricesWeights = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]; v.applyToMesh(m); m.skeleton = sk; return m;
}

describe('the arms-out shoulder', () => {
  it('every T-shirt of the tailor says so, for him and her, on phones and computers and on the rivals; a jersey and shorts do not', () => {
    for (const who of ['male', 'female']) for (const tier of ['', '.mobile']) {
      const set = read(`fel-kit-${who}.tailored${tier}.glb`); expect(set.map((g) => [g.items[0], !!g.tailored?.armsOut])).toEqual(expect.arrayContaining([['top_lab', true], ['top_basketball', false], ['shorts_court', false]]));
      expect(read(`fel-kit-${who}.uniforms.tailored${tier}.glb`).map((g) => !!g.tailored?.armsOut)).toEqual([true, true]);
    }
    const rivals = readdirSync(`${SETS}/rivals`).filter((f) => /^[a-z]+\.tailored(\.mobile)?\.glb$/.test(f)); expect(rivals).toHaveLength(48);
    for (const f of rivals) for (const g of read(`rivals/${f}`)) expect(!!g.tailored?.armsOut, `${f} ${g.name}`).toBe(g.tailored?.cloth === 'tee');
  });
  it('is read off the mesh the set was put on', () => { expect(setArmsOut({ metadata: { felTailored: { armsOut: true } } })).toBe(true); expect(setArmsOut({ metadata: { felTailored: { cloth: 'jersey' } } })).toBe(false); expect(setArmsOut(null)).toBe(false); });
  it('puts cloth bound in other units back over the skin it was made over', () => {
    const scene = new Scene(new NullEngine()), body = sheet(scene, 'Body', 1, 0), top = sheet(scene, 'Kit_tops_x', 3, 0.02), a = armsOutPose(body, body)!, b = armsOutPose(top, body)!; expect(a && b).toBeTruthy();
    const skin = skinnedWorld(body, undefined, a)!, cloth = skinnedWorld(top, undefined, b)!; for (let v = 0; v < 4; v++) { expect(cloth.P[v * 3]).toBeCloseTo(skin.P[v * 3], 4); expect(cloth.P[v * 3 + 1] - skin.P[v * 3 + 1]).toBeCloseTo(0.02, 4); }
    expect(armsOutPose(new Mesh('no bones', scene), body)).toBeNull();
  });
  it('hides that skin as well, counts it to the top and drops its triangles', () => {
    const P = [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1], N = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], ind = [0, 1, 2, 0, 2, 3], res = computeBodyMask({ bodyP: P, bodyN: N, bodyInd: ind, slots: [] }); expect(res.indices).toEqual(ind);
    coverAgain(res, new Uint8Array([1, 1, 1, 0])); expect(res.indices).toEqual([0, 2, 3]); expect(res.trisAfter).toBe(1); expect(res.hiddenBySlot.tops).toBe(3);
    const before = [...res.indices]; coverAgain(res, new Uint8Array(4)); expect(res.indices).toEqual(before);
  });
  it('the tailor knows the other sports now, and the hoops poses still come first', () => {
    const q = Object.keys(JSON.parse(readFileSync('scripts/avatar/tailor/poses.json', 'utf8'))); expect(q.length).toBeGreaterThanOrEqual(184); expect(q[0]).toBe('bball_idle_stand@0.2'); expect(q.slice(0, 112).every((k) => /^(bball_|dunk_|run@|jumpshot@|live_(dunk|onevone)@)/.test(k))).toBe(true);
    for (const s of ['baseball_swing', 'golf_swing', 'karate_', 'football_throw', 'keeper_', 'volleyball_spike', 'skate_', 'freerun_']) expect(q.some((k) => k.startsWith(s)), s).toBe(true);
  });
});
