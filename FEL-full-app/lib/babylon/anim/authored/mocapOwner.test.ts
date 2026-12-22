// The owner's captures in the game's slots (2026-12-22): each keeps the slot's length, keeps the ball where the mode hands it over, and is
// played by the slot it stands in for — and only there.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Quaternion, Scene, SceneLoader, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, Skeleton, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { boneNode } from '../boneLookup';
import { scopeAllows, scopeForMode } from '../clipScope';
import { HERO_CAPTURE, OWNER_VARIANTS, variantFor } from '../opponentMotion';
import { OWNER_CLIPS, buildOwnerClip } from './mocapOwner';
import { BETWEEN_LEGS_HANDOFF, BETWEEN_LEGS_SEC, CLUTCH_SEC, DOUBLE_EASTBAY_FIRST, DOUBLE_EASTBAY_SEC, DOUBLE_EASTBAY_SECOND, FRONT_SWAP_AT, SPIN_SEC, WINDMILL_360_SEC } from './dunkTricks';
import { GOLF_CONTACT_SEC } from './golf';
import { BAT_SWING_SEC } from './baseball';

const BODIES = { 'kit-male': 'public/models/candidates/fel-kit-male.glb', 'kit-female': 'public/models/candidates/fel-kit-female.glb', scan: 'public/models/elijah-meshy.glb' } as const;
const clip = (n: string) => OWNER_CLIPS.find((c) => c.name === n)!;
const DUNKS = OWNER_CLIPS.filter((c) => c.name.startsWith('dunk_'));

describe('the owner clips and their slots', () => {
  it('every clip has the length of the slot it stands in for', () => {
    const sec: Record<string, number> = { dunk_own_360_spin: SPIN_SEC, dunk_own_360_windmill: WINDMILL_360_SEC, dunk_own_between_legs: BETWEEN_LEGS_SEC, dunk_own_double_eastbay: DOUBLE_EASTBAY_SEC, dunk_own_double_clutch: CLUTCH_SEC, baseball_own_swing: BAT_SWING_SEC };
    for (const [n, s] of Object.entries(sec)) expect(clip(n).duration, n).toBeCloseTo(s, 5);
    for (const c of OWNER_CLIPS) { expect(c.keys[0].t, c.name).toBe(0); expect(c.keys[c.keys.length - 1].t, c.name).toBeCloseTo(c.duration, 3); }
    expect(new Set(OWNER_CLIPS.map((c) => c.replaces)).size).toBe(OWNER_CLIPS.length);
  });
  it('a request plays the owner capture when the body owns it, and what it played before when it does not', () => {
    expect(variantFor('dunk_360_spin', new Set(['dunk_360_spin', 'dunk_own_360_spin']))).toBe('dunk_own_360_spin');
    expect(variantFor('dunk_360_scoop', new Set(['dunk_360_spin', 'dunk_own_360_spin']))).toBe('dunk_own_360_spin');   // the contest's 360 asks by its alias
    expect(variantFor('dunk_360_spin', new Set(['dunk_360_spin']))).toBe('dunk_360_spin');
    expect(variantFor('bball_dribble_idle', new Set(['bball_mc_dribble_idle']))).toBe('bball_mc_dribble_idle');
    for (const [slot, own] of OWNER_VARIANTS) expect(HERO_CAPTURE(own), slot).toBe(true);
  });
  it('each is in scope where its slot is; the court shooter\'s three stay on the street courts', () => {
    for (const m of ['dunk', 'dunkduel', 'onevone', 'threevthree']) for (const c of DUNKS) expect(scopeAllows(scopeForMode(m), c.name), `${m} ${c.name}`).toBe(true);
    expect(scopeAllows(scopeForMode('tennis'), 'tennis_own_serve')).toBe(true);
    expect(scopeAllows(scopeForMode('tennis'), 'baseball_own_swing')).toBe(false);
    for (const c of OWNER_CLIPS.filter((x) => x.name.startsWith('bball_'))) {
      expect(c.modes, c.name).toEqual(['venice_hub', 'city']);
      for (const m of c.modes!) expect(scopeAllows(scopeForMode(m), c.name), `${m} ${c.name}`).toBe(true);
    }
  });
});

for (const [body, file] of Object.entries(BODIES)) {
  describe(`the owner clips on the ${body} body`, () => {
    let scene: Scene, sk: Skeleton; const bind = new Map<TransformNode, { p: Vector3; q: Quaternion }>(); const built = new Map<string, AnimationGroup>();
    const rest = () => { for (const [n, t] of bind) { n.position.copyFrom(t.p); n.rotationQuaternion = t.q.clone(); } };
    beforeAll(async () => {
      scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene);
      const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + readFileSync(file).toString('base64'), scene, undefined, '.glb');
      for (const g of r.animationGroups) g.stop(); sk = r.skeletons[0];
      for (const b of sk.bones) { const n = b.getTransformNode(); if (n) bind.set(n, { p: n.position.clone(), q: (n.rotationQuaternion ?? Quaternion.Identity()).clone() }); }
      for (const c of OWNER_CLIPS) { rest(); built.set(c.name, buildOwnerClip(scene, sk, c)!); }
    }, 120_000);
    const at = (name: string, sec: number) => {
      for (const x of scene.animationGroups) x.stop(); rest();
      const g = built.get(name)!; g.start(false, 1, g.from, g.to, false); g.goToFrame(Math.min(g.to, g.from + sec / clip(name).duration * (g.to - g.from))); scene.render();
      return (b: string) => { const n = boneNode(sk, b)!; n.computeWorldMatrix(true); return n.getAbsolutePosition().clone(); };
    };
    const gap = (name: string, sec: number) => { const p = at(name, sec); return Vector3.Distance(p('LeftHand'), p('RightHand')); };

    it('the hands MEET on every pass, so the ball never jumps a gap', () => {
      const read = { swap: gap('dunk_own_between_legs', FRONT_SWAP_AT), under: gap('dunk_own_between_legs', BETWEEN_LEGS_HANDOFF), one: gap('dunk_own_double_eastbay', DOUBLE_EASTBAY_FIRST), two: gap('dunk_own_double_eastbay', DOUBLE_EASTBAY_SECOND) };
      console.log(`OWNER ${body} palms on the passes`, Object.entries(read).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(' '));
      for (const [k, v] of Object.entries(read)) expect(v, k).toBeLessThan(0.36);
    });
    it('between the legs really goes under a lifted thigh, and the double lifts the other leg for its second pass', () => {
      const lift = (name: string, sec: number, side: string) => { const p = at(name, sec); return p(`${side}Leg`).y - p(`${side}UpLeg`).y; };   // the knee over the hip joint
      const under = (name: string, sec: number, side: string) => { const p = at(name, sec); return (p(`${side}Leg`).y + p(`${side}UpLeg`).y) / 2 - Math.min(p('LeftHand').y, p('RightHand').y); };
      expect(lift('dunk_own_between_legs', BETWEEN_LEGS_HANDOFF, 'Left')).toBeGreaterThan(-0.05);
      expect(under('dunk_own_between_legs', BETWEEN_LEGS_HANDOFF, 'Left')).toBeGreaterThan(0);
      expect(lift('dunk_own_double_eastbay', DOUBLE_EASTBAY_FIRST, 'Left')).toBeGreaterThan(-0.05);
      expect(lift('dunk_own_double_eastbay', DOUBLE_EASTBAY_SECOND, 'Right')).toBeGreaterThan(-0.05);
      expect(lift('dunk_own_double_eastbay', DOUBLE_EASTBAY_SECOND, 'Left')).toBeLessThan(-0.2);
    });
    it('every dunk ends with the right hand up at the rim', () => {
      for (const c of DUNKS) { const p = at(c.name, c.duration); expect(p('RightHand').y - p('Head').y, c.name).toBeGreaterThan(0.15); }
    });
    it('no bone jumps: nothing in a clip moves faster than a swung arm', () => {
      for (const c of OWNER_CLIPS) {
        let prev: Vector3[] | null = null, worst = 0;
        for (let t = 0; t <= c.duration + 1e-6; t += 1 / 60) {
          const p = at(c.name, t), hip = p('Hips'), now = ['LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'].map((b) => p(b).subtract(hip));
          if (prev) now.forEach((v, i) => { worst = Math.max(worst, Vector3.Distance(v, prev![i])); }); prev = now;
        }
        expect(worst, `${c.name}: metres in a frame`).toBeLessThan(0.32);
      }
    });
    it('the fists stay on the club and the bat, and meet the ball in front', () => {
      for (const [n, sec] of [['golf_own_swing_full', GOLF_CONTACT_SEC.golf_swing_full], ['baseball_own_swing', 0.3]] as const) {
        for (let u = 0; u <= 1; u += 0.1) expect(gap(n, u * clip(n).duration), `${n} @${u.toFixed(1)}`).toBeLessThan(0.2);
        const p = at(n, sec); expect(p('RightHand').subtract(p('Hips')).length(), n).toBeLessThan(0.75);
      }
    });
    it('a body spawned for the dunk contest installs the five and its 360 press plays the owner', async () => {
      const { CharacterAnimator } = await import('../CharacterAnimator');
      const { installOpponentMotion } = await import('../opponentMotion');
      const { buildAuthoredClip } = await import('./index');
      rest(); const a = new CharacterAnimator(scene, []); buildAuthoredClip(a, scene, sk, 'dunk_360_spin'); installOpponentMotion(a, scene, sk, scopeForMode('dunk'), HERO_CAPTURE);
      expect([...a.clipNames].filter((n) => n.includes('_own_')).sort()).toEqual(DUNKS.map((c) => c.name).sort());
      expect(a.play('dunk_360_scoop', {})?.name).toBe('dunk_own_360_spin');
      expect(a.durationOf('dunk_360_scoop')).toBeCloseTo(SPIN_SEC, 1);
    });
    it('the court dribble loops', () => {
      const a = at('bball_own_dribble_idle', 0), pa = ['LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'].map(a); const b = at('bball_own_dribble_idle', clip('bball_own_dribble_idle').duration), pb = ['LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'].map(b);
      pa.forEach((v, i) => expect(Vector3.Distance(v, pb[i])).toBeLessThan(0.04));
    });
  });
}
