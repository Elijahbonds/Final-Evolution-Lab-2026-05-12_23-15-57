// CROWD-FORGE-IDLE-1 v4 set + SEATDROP-SPEC (3D Art, sha1 93247ed5): per-body seat drop AND leg + foot keys for the shared seated clips.
// New file; no existing test is edited. It pins the four tables to the spec, where each table lands in each clip (seated vs perch keys, the rise / sit_down
// mid keys), that the standing clips, the default build and every body without a table are untouched, and that a real bake (NullEngine) puts each rival's
// hips where the spec measured them. The Meshy back row stays at SEAT_DROP 0.42 with the old legs.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LoadAssetContainerAsync, Matrix, NullEngine, Scene } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { gateContainerRig } from '../../anim/rigNormalize';
import { findBone } from '../../anim/boneLookup';
import type { Deg3 } from '../../anim/poseClip';
import { CROWD_FRONT_KEYS, CROWD_FRONT_URLS } from './crowdFront';
import { SEAT_DROP, SEAT_DROP_BY_BODY, SEAT_TOP_M, SEAT_TUNING, crowdClipKeys, seatDropFor, seatTuningFor } from './crowdClips';
import { bakeBody } from './crowdBake';
import { CROWD_CLIPS, layoutClips, type CrowdClipName } from './crowdVat';

const APP = join(__dirname, '..', '..', '..', '..');
const src = (rel: string): string => readFileSync(join(APP, rel), 'utf8');
const BODIES = ['halo', 'quill', 'sol', 'yara'] as const;
type L = readonly [number, number, number, number];   // [UpLeg X, UpLeg Z, Leg X, Foot X] for one side, as the spec tabulates
const spec = (lx: L, rx: L, lLeg: number, rLeg: number, lFoot: number, rFoot: number): Record<string, Deg3> => ({
  LeftUpLeg: [lx[0], 0, lx[1]], RightUpLeg: [rx[0], 0, rx[1]], LeftLeg: [lLeg, 0, 0], RightLeg: [rLeg, 0, 0], LeftFoot: [lFoot, 0, 0], RightFoot: [rFoot, 0, 0],
});
// SEATDROP-SPEC §3, verbatim
const SPEC: Record<(typeof BODIES)[number], { drop: number; seated: Record<string, Deg3>; perch: Record<string, Deg3> }> = {
  halo: { drop: 0.3533, seated: spec([-78.92, 9.85, 0, 0], [-78.89, -9.9, 0, 0], 76.25, 76.37, -1.3, -1.35), perch: spec([-43.23, 7.85, 0, 0], [-43.19, -7.88, 0, 0], 41.72, 41.79, 5.63, 5.52) },
  quill: { drop: 0.3558, seated: spec([-79.57, 9.92, 0, 0], [-79.45, -8.83, 0, 0], 77.02, 81.05, -3.04, -7.15), perch: spec([-44.09, 7.9, 0, 0], [-43.92, -6.99, 0, 0], 43.19, 46.97, 5.02, 1) },
  sol: { drop: 0.3766, seated: spec([-83.58, 11.64, 0, 0], [-83.18, -12.72, 0, 0], 81.19, 86.99, -4.98, -14.74), perch: spec([-48.91, 9.17, 0, 0], [-47.93, -9.52, 0, 0], 50.99, 55.69, 2.13, -3.52) },
  yara: { drop: 0.345, seated: spec([-79.45, 7.23, 0, 0], [-79.77, -10.04, 0, 0], 70.6, 77.34, 4.42, -1.44), perch: spec([-44.34, 6.24, 0, 0], [-44.34, -7.99, 0, 0], 37.19, 43.69, 11.16, 4.78) },
};
const LEG_KEYS = ['LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'];
const legsOf = (bones: Record<string, Deg3>): Record<string, Deg3> => Object.fromEntries(LEG_KEYS.filter((k) => k in bones).map((k) => [k, bones[k]]));
const OLD_SEATED = { LeftUpLeg: [-86, 0, 7], RightUpLeg: [-86, 0, -7], LeftLeg: [84, 0, 0], RightLeg: [84, 0, 0] };
const OLD_PERCH = { LeftUpLeg: [-52, 0, 6], RightUpLeg: [-52, 0, -6], LeftLeg: [56, 0, 0], RightLeg: [56, 0, 0] };
const SEATED_CLIPS = ['sit_idle', 'sit_clap', 'sit_cheer', 'sit_groan', 'rise', 'sit_down'] as const;
const STANDING_CLIPS = ['stand_idle', 'stand_clap', 'stand_cheer', 'stand_groan'] as const;
const j = (v: unknown): string => JSON.stringify(v);

describe('the tables are 3D Art\'s SEATDROP-SPEC, as written', () => {
  it('SEAT_DROP stays exported at 0.42 (crowdClips.test.ts and the Meshy back row use it); the four per-body drops are the measured ones, not the old estimates', () => {
    expect(SEAT_DROP).toBe(0.42);
    expect(SEAT_TOP_M).toBe(0.45);
    expect(SEAT_DROP_BY_BODY).toEqual({ halo: 0.3533, quill: 0.3558, sol: 0.3766, yara: 0.345 });
    for (const old of [0.3897, 0.3969, 0.4365, 0.4123, 0.356, 0.357, 0.376, 0.347]) expect(Object.values(SEAT_DROP_BY_BODY)).not.toContain(old);
  });
  it.each(BODIES)('%s: drop, seated and perch leg + foot keys equal the spec to the last digit', (b) => {
    expect(SEAT_TUNING[b].drop).toBe(SPEC[b].drop);
    expect(SEAT_TUNING[b].seated).toEqual(SPEC[b].seated);
    expect(SEAT_TUNING[b].perch).toEqual(SPEC[b].perch);
    expect(seatDropFor(b)).toBe(SPEC[b].drop);
    expect(seatTuningFor(b)).toBe(SEAT_TUNING[b]);
  });
  it('every table carries the six leg and foot keys (LeftFoot / RightFoot are new), in degrees [x, 0, z]: UpLeg Z is the abduction roll, Left positive, Right negative; Leg and Foot only pitch', () => {
    expect(Object.keys(SEAT_TUNING).sort()).toEqual([...BODIES].sort());
    for (const b of BODIES) for (const t of [SEAT_TUNING[b].seated, SEAT_TUNING[b].perch]) {
      expect(Object.keys(t).sort()).toEqual([...LEG_KEYS].sort());
      for (const k of LEG_KEYS) expect(t[k][1], `${b} ${k} y`).toBe(0);
      expect(t.LeftUpLeg[2]).toBeGreaterThan(0);
      expect(t.RightUpLeg[2]).toBeLessThan(0);
      for (const k of ['LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot']) expect(t[k][2], `${b} ${k} z`).toBe(0);
      expect(t.LeftUpLeg[0]).toBeLessThan(0);   // a negative UpLeg X raises the thigh
      expect(t.LeftLeg[0]).toBeGreaterThan(0);  // a positive Leg X bends the knee
    }
  });
  it('left and right are NOT symmetrised (they match v4\'s own planted feet): sol\'s seated feet are -4.98 / -14.74', () => {
    expect(SEAT_TUNING.sol.seated.LeftFoot[0]).toBe(-4.98);
    expect(SEAT_TUNING.sol.seated.RightFoot[0]).toBe(-14.74);
    for (const b of BODIES) expect(j(SEAT_TUNING[b].seated.LeftLeg) === j(SEAT_TUNING[b].seated.RightLeg) && b !== 'halo').toBe(false);
  });
  it('a body with no table (the Meshy back row, a cast fan, anything inherited) has none: 0.42 and the old legs', () => {
    for (const k of ['scout', 'rook', '', 'constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      expect(seatTuningFor(k), k).toBeUndefined();
      expect(seatDropFor(k), k).toBe(SEAT_DROP);
    }
    expect(seatTuningFor(undefined)).toBeUndefined();
    expect(seatDropFor(undefined)).toBe(SEAT_DROP);
  });
});

describe('where the tables land in each clip', () => {
  const seatedOf = (b: (typeof BODIES)[number]) => SPEC[b].seated;
  it.each(BODIES)('%s: sit_idle, sit_clap and sit_groan are seated on every key, hips at -drop (plus only their own small bob)', (b) => {
    const t = SEAT_TUNING[b];
    for (const n of ['sit_idle', 'sit_clap', 'sit_groan'] as const) {
      for (const k of crowdClipKeys(n, SEAT_DROP, t)) {
        expect(legsOf(k.bones as Record<string, Deg3>), `${n}@${k.t}`).toEqual(seatedOf(b));
        expect(Math.abs((k.hipsY ?? 0) + t.drop), `${n}@${k.t}`).toBeLessThan(0.02);
      }
    }
    expect(crowdClipKeys('sit_idle', SEAT_DROP, t)[0].hipsY).toBeCloseTo(-t.drop, 6);
  });
  it.each(BODIES)('%s: sit_cheer is seated at its start, 1.38 and 1.6 and on the perch legs for 0.16 to 1.12, at -drop plus 0.2 / 0.27 / 0.2 / 0.27 / 0.18', (b) => {
    const t = SEAT_TUNING[b];
    const ks = crowdClipKeys('sit_cheer', SEAT_DROP, t);
    expect(ks.map((k) => k.t)).toEqual([0, 0.16, 0.34, 0.58, 0.82, 1.12, 1.38, 1.6]);
    [0, 6, 7].forEach((i) => expect(legsOf(ks[i].bones as Record<string, Deg3>), `seated @${ks[i].t}`).toEqual(SPEC[b].seated));
    [1, 2, 3, 4, 5].forEach((i) => expect(legsOf(ks[i].bones as Record<string, Deg3>), `perch @${ks[i].t}`).toEqual(SPEC[b].perch));
    [0.2, 0.27, 0.2, 0.27, 0.18].forEach((y, n) => expect(ks[n + 1].hipsY).toBeCloseTo(-t.drop + y, 6));   // the y offsets are unchanged
    expect(ks[0].hipsY).toBeCloseTo(-t.drop, 6);
    expect(ks[7].hipsY).toBeCloseTo(-t.drop, 6);
  });
  it.each(BODIES)('%s: the rise 0.28 and sit_down 0.3 mid keys are the perch legs at -drop + 0.2, the same height as the cheer\'s first perch key; the seated ends are seated', (b) => {
    const t = SEAT_TUNING[b];
    const rise = crowdClipKeys('rise', SEAT_DROP, t), down = crowdClipKeys('sit_down', SEAT_DROP, t), cheer = crowdClipKeys('sit_cheer', SEAT_DROP, t);
    expect(rise.map((k) => k.t)).toEqual([0, 0.28, 0.6]);
    expect(down.map((k) => k.t)).toEqual([0, 0.3, 0.6]);
    expect(rise[1].hipsY).toBeCloseTo(-t.drop + 0.2, 6);
    expect(down[1].hipsY).toBeCloseTo(-t.drop + 0.2, 6);
    expect(rise[1].hipsY).toBeCloseTo(cheer[1].hipsY!, 6);
    expect(legsOf(rise[1].bones as Record<string, Deg3>)).toEqual(SPEC[b].perch);
    expect(legsOf(down[1].bones as Record<string, Deg3>)).toEqual(SPEC[b].perch);
    expect(legsOf(rise[0].bones as Record<string, Deg3>)).toEqual(SPEC[b].seated);
    expect(legsOf(down[2].bones as Record<string, Deg3>)).toEqual(SPEC[b].seated);
    expect(rise[0].hipsY).toBeCloseTo(-t.drop, 6);
    expect(down[2].hipsY).toBeCloseTo(-t.drop, 6);
    // the standing ends are the standing keys, untouched
    expect(rise[2].hipsY).toBe(0);
    expect(down[0].hipsY).toBe(0);
  });
  it('a table\'s own drop wins over a drop argument, and the arm, spine and neck keys are the same as without it', () => {
    const t = SEAT_TUNING.sol;
    expect(j(crowdClipKeys('sit_cheer', 0.2, t))).toBe(j(crowdClipKeys('sit_cheer', t.drop, t)));
    for (const n of SEATED_CLIPS) {
      const a = crowdClipKeys(n, t.drop), b = crowdClipKeys(n, SEAT_DROP, t);
      expect(a.length).toBe(b.length);
      a.forEach((k, i) => {
        const { LeftUpLeg, RightUpLeg, LeftLeg, RightLeg, LeftFoot, RightFoot, ...rest } = b[i].bones as Record<string, Deg3>;
        void LeftUpLeg; void RightUpLeg; void LeftLeg; void RightLeg; void LeftFoot; void RightFoot;
        const { LeftUpLeg: _a, RightUpLeg: _b, LeftLeg: _c, RightLeg: _d, ...restA } = k.bones as Record<string, Deg3>;
        void _a; void _b; void _c; void _d;
        expect(rest, `${n}@${k.t}`).toEqual(restA);
        expect(b[i].t).toBe(k.t);
      });
    }
  });
});

describe('everything else is untouched', () => {
  it('without a table the keys are the old ones: SEAT_DROP, the old SEATED / PERCH legs, no Foot key, and the rise / sit_down mid key at the old -0.22', () => {
    for (const n of SEATED_CLIPS) {
      for (const k of crowdClipKeys(n)) {
        const b = k.bones as Record<string, Deg3>;
        expect(b.LeftFoot, `${n}@${k.t}`).toBeUndefined();
        expect(b.RightFoot, `${n}@${k.t}`).toBeUndefined();
      }
    }
    expect(legsOf(crowdClipKeys('sit_idle')[0].bones as Record<string, Deg3>)).toEqual(OLD_SEATED);
    expect(legsOf(crowdClipKeys('sit_cheer')[1].bones as Record<string, Deg3>)).toEqual(OLD_PERCH);
    expect(legsOf(crowdClipKeys('rise')[1].bones as Record<string, Deg3>)).toEqual(OLD_PERCH);
    expect(crowdClipKeys('rise')[1].hipsY).toBeCloseTo(-0.22, 12);
    expect(crowdClipKeys('sit_down')[1].hipsY).toBeCloseTo(-0.22, 12);
    expect(crowdClipKeys('sit_idle')[0].hipsY).toBe(-SEAT_DROP);
    expect(j(crowdClipKeys('sit_idle', SEAT_DROP))).toBe(j(crowdClipKeys('sit_idle')));
  });
  it.each(BODIES)('%s: the standing clips are bit-for-bit the same with the table as without', (b) => {
    for (const n of STANDING_CLIPS) expect(j(crowdClipKeys(n, SEAT_DROP, SEAT_TUNING[b])), n).toBe(j(crowdClipKeys(n)));
  });
  it('a table does not leak: after every body\'s keys are built the next default build is the old one', () => {
    const before = CROWD_CLIPS.map((c) => j(crowdClipKeys(c.name)));
    for (const b of BODIES) for (const c of CROWD_CLIPS) crowdClipKeys(c.name, SEAT_DROP, SEAT_TUNING[b]);
    expect(CROWD_CLIPS.map((c) => j(crowdClipKeys(c.name)))).toEqual(before);
  });
  it('the shared SEAT_TUNING table is not mutated by building keys from it', () => {
    const before = j(SEAT_TUNING);
    for (const b of BODIES) for (const c of CROWD_CLIPS) crowdClipKeys(c.name, SEAT_DROP, SEAT_TUNING[b]);
    expect(j(SEAT_TUNING)).toBe(before);
  });
  it('the keys of a body\'s tuned seated clip differ from the shared ones only in the hips drop, the legs and the feet', () => {
    for (const b of BODIES) {
      const a = crowdClipKeys('sit_idle'), t = crowdClipKeys('sit_idle', SEAT_DROP, SEAT_TUNING[b]);
      expect(t.length).toBe(a.length);
      expect(t.map((k) => k.t)).toEqual(a.map((k) => k.t));
      expect(t.map((k) => (k.bones as Record<string, Deg3>).Spine)).toEqual(a.map((k) => (k.bones as Record<string, Deg3>).Spine));
      expect(t.map((k) => (k.bones as Record<string, Deg3>).Neck)).toEqual(a.map((k) => (k.bones as Record<string, Deg3>).Neck));
    }
  });
});

describe('the wiring: the front row bakes with its table, the back row without', () => {
  const bake = src('lib/babylon/visual/crowd/crowdBake.ts').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
  it('bakeFront picks each body\'s table by its key and hands it to both of its bakeBody calls; bakeBody forwards it to buildCrowdClip', () => {
    expect(bake).toMatch(/seatTuningFor\(CROWD_FRONT_KEYS\[i\]\)/);
    expect(bake.match(/seatDrop, seatTune \}/g)?.length).toBe(2);
    expect(bake).toMatch(/buildCrowdClip\(scene, sk, spec\.name, spec\.seconds, over\?\.seatDrop, over\?\.seatTune\)/);
  });
  it('the Meshy back row\'s bake call passes no table', () => {
    const calls = bake.split('\n').filter((l) => /bakeBody\(/.test(l) && !/export function bakeBody/.test(l));
    expect(calls.length).toBeGreaterThanOrEqual(3);
    for (const l of calls.filter((x) => !/seatTune/.test(x))) expect(l).not.toMatch(/SEAT_TUNING|seatTuningFor/);
  });
  it('the order of CROWD_FRONT_KEYS is the one the loop index relies on', () => {
    expect([...CROWD_FRONT_KEYS]).toEqual(['halo', 'quill', 'sol', 'yara']);
  });
});

describe('a real bake (NullEngine, the real v4 body files): the seated hips land where the spec measured them', () => {
  const data = (p: string): string => 'data:model/gltf-binary;base64,' + readFileSync(p).toString('base64');
  // SEATDROP-SPEC §2 "Hips Y at rest" (cm), measured at sit_cheer t=0 etc.; tolerance 0.5 cm
  const HIPS_REST_CM: Record<(typeof BODIES)[number], number> = { halo: 53.53, quill: 53.66, sol: 57.97, yara: 53.18 };
  // the game scales each body by its Human.rig scale (SEATDROP-SPEC §1: 1.055 / 1.061 / 1.08 / 1.099); the skeleton in a test carries none, so the world height is this times it
  const RIG_SCALE: Record<(typeof BODIES)[number], number> = { halo: 1.055, quill: 1.061, sol: 1.08, yara: 1.099 };
  it.each(CROWD_FRONT_KEYS.map((k, i) => [k, i] as const))('%s: with the table, sit_idle row 0 has the hips at the spec\'s rest height; the standing clips and the back-row bake are unchanged; the legs and feet move', async (key, i) => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const url = CROWD_FRONT_URLS[i];
    const c = await LoadAssetContainerAsync(data(join(APP, 'public', url)), scene, { pluginExtension: '.glb' });
    gateContainerRig(c, url);
    c.addAllToScene();
    const sk = c.skeletons[0];
    const mesh = c.meshes.find((m) => !!m.skeleton && m.getTotalVertices() > 0)!;
    const shared = layoutClips();
    const plain = bakeBody(scene, sk, mesh, shared.ranges, shared.rows);
    const dropOnly = bakeBody(scene, sk, mesh, shared.ranges, shared.rows, { specs: CROWD_CLIPS, seatDrop: seatDropFor(key) });
    const tuned = bakeBody(scene, sk, mesh, shared.ranges, shared.rows, { specs: CROWD_CLIPS, seatDrop: seatDropFor(key), seatTune: seatTuningFor(key) });
    const stride = (sk.bones.length + 1) * 16;
    const bone = (n: string): number => sk.bones.indexOf(findBone(sk, n)!);
    const rowOf = (d: Float32Array, n: CrowdClipName, k = 0): Float32Array => d.subarray((shared.ranges[n].start + 1 + k) * stride, (shared.ranges[n].start + 2 + k) * stride);
    const hips = bone('Hips');
    const bindWorld = sk.bones[hips].getAbsoluteInverseBindMatrix().clone().invert();
    const hipY = (d: Float32Array, n: CrowdClipName, k = 0): number => bindWorld.multiply(Matrix.FromArray(rowOf(d, n, k), hips * 16)).m[13];
    // the hips at rest, in cm at the game's scale, against the spec's measured column (the drop lands as the spec says); sit_cheer t=0 is the same row's pose
    expect(hipY(tuned, 'sit_cheer')).toBeCloseTo(hipY(tuned, 'sit_idle'), 4);
    expect(Math.abs(hipY(tuned, 'sit_idle') * RIG_SCALE[key] * 100 - HIPS_REST_CM[key]), `${key} hips at rest (cm)`).toBeLessThanOrEqual(0.5);
    expect(hipY(tuned, 'sit_idle')).toBeCloseTo(hipY(dropOnly, 'sit_idle'), 6);   // the legs do not move the hips
    // the old 0.42 bake sits that body lower than the line, by the spec's measured error (4.8 to 8.3 cm of pelvis; the hips matrix moves by the drop difference)
    expect(hipY(plain, 'sit_idle') - hipY(tuned, 'sit_idle')).toBeLessThan(0);
    // the standing clips are identical in all three bakes
    for (const n of ['stand_idle', 'stand_clap', 'stand_cheer', 'stand_groan'] as const) {
      for (const k of [0, 5, shared.ranges[n].frames - 1]) {
        expect(Buffer.from(rowOf(tuned, n, k).buffer, rowOf(tuned, n, k).byteOffset, stride * 4).equals(Buffer.from(rowOf(plain, n, k).buffer, rowOf(plain, n, k).byteOffset, stride * 4)), `${n}@${k}`).toBe(true);
      }
    }
    // the leg and foot matrices of a seated row change with the table (the hips are the same in both bakes)
    const sub = (d: Float32Array, n: CrowdClipName, b: string): number[] => Array.from(rowOf(d, n).subarray(bone(b) * 16, bone(b) * 16 + 16));
    for (const b of ['LeftFoot', 'RightFoot', 'LeftLeg', 'RightLeg', 'LeftUpLeg', 'RightUpLeg']) {
      expect(sub(tuned, 'sit_idle', b), `${key} ${b}`).not.toEqual(sub(dropOnly, 'sit_idle', b));
    }
    expect(tuned.every(Number.isFinite)).toBe(true);
    scene.dispose(); engine.dispose();
  }, 120000);
});
