/** lane/travel, travel.moves: the shapes, read off the posed hero, and when the body plays them. */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Quaternion, Scene, SceneLoader, TransformNode, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, Skeleton } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave } from '@/lib/babylon/adventure/contracts';
import { moveClip } from '@/lib/babylon/adventure/movement/look';
import { bindMovementView } from '@/lib/babylon/adventure/movement/view';
import { FLIGHT_CLIPS } from '@/lib/babylon/anim/authored/flight';
import { boneNode } from '@/lib/babylon/anim/boneLookup';
import { mountRideView } from '@/lib/adventure/city/cityRideView';
import { rideUi } from '@/lib/adventure/city/cityVehicles';
import { resetFeelForTests } from '@/lib/feel-panel/feel';
import { Travel } from './travel';
import { buildTravelClip, TRAVEL_CLIP_NAMES, TRAVEL_CLIPS } from './travelClips';
import { BOARD_OUT, boardOut, boardPath, FLARE, TravelMoves } from './travelMoves';
import { TRAVEL_MOVES, travelMovesOn } from './travelTune';
import { Wing } from './wing';

afterEach(() => { resetFeelForTests(); rideUi.reset(); });
it('ships on (the owner, 2026-12-31)', () => { expect(TRAVEL_MOVES).toBe(1); expect(travelMovesOn()).toBe(true); });

describe('the shapes', () => {
  let scene: Scene, sk: Skeleton, facing = 1; const clips = new Map<string, AnimationGroup>(), bind = new Map<TransformNode, { p: Vector3; q: Quaternion }>();
  const pos = (n: string) => { const b = boneNode(sk, n)!; b.computeWorldMatrix(true); return b.getAbsolutePosition().clone(); };
  const reset = () => { for (const g of scene.animationGroups) g.stop(); for (const [n, t] of bind) { n.position.copyFrom(t.p); n.rotationQuaternion = t.q.clone(); } };
  const at = (name: string, sec: number) => { const g = clips.get(name)!, len = (g.to - g.from) / 30; reset(); g.start(false, 1, g.from, g.to, false); g.goToFrame(g.from + (g.to - g.from) * Math.min(1, sec / len)); scene.render(); };
  beforeAll(async () => {
    scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene);
    const r = await SceneLoader.ImportMeshAsync('', '', 'data:model/gltf-binary;base64,' + readFileSync(process.env.FEL_HERO_GLB ?? 'public/models/fel-hero.glb').toString('base64'), scene, undefined, '.glb');
    for (const g of r.animationGroups) g.stop();
    sk = r.skeletons[0];
    for (const b of sk.bones) { const n = b.getTransformNode(); if (n) bind.set(n, { p: n.position.clone(), q: (n.rotationQuaternion ?? Quaternion.Identity()).clone() }); }
    scene.render(); facing = Math.sign(pos('LeftToeBase').z - pos('LeftFoot').z) || 1;
    for (const n of TRAVEL_CLIP_NAMES) { reset(); clips.set(n, buildTravelClip(scene, sk, n)!); }
    for (const [n, b] of FLIGHT_CLIPS) { reset(); clips.set(n, b(scene, sk)!); }
  }, 120_000);
  const PARTS = ['LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'Head'];
  const gap = (a: Vector3[], b: Vector3[]) => Math.max(...a.map((p, i) => Vector3.Distance(p, b[i])));

  it('no hand or foot is flung (under 9 m/s), and no elbow or knee folds the wrong way or locks', () => {
    for (const n of TRAVEL_CLIP_NAMES) {
      const sec = TRAVEL_CLIPS[n].sec; at(n, 0); let prev = PARTS.map(pos);
      for (let t = 1 / 60; t <= sec; t += 1 / 60) {
        at(n, t); const now = PARTS.map(pos); expect(gap(now, prev) * 60, `${n} ${t.toFixed(2)}`).toBeLessThan(9); prev = now;
        for (const k of ['Left', 'Right']) {
          const K = pos(`${k}Leg`), H = pos(`${k}UpLeg`), F = pos(`${k}Foot`), mid = H.z + ((F.z - H.z) * (K.y - H.y)) / (F.y - H.y || -1); expect((K.z - mid) * facing, `${n} ${k} knee ${t.toFixed(2)}`).toBeGreaterThan(-0.03);
          const E = pos(`${k}ForeArm`), a = pos(`${k}Arm`).subtract(E).normalize(), b = pos(`${k}Hand`).subtract(E).normalize(), deg = (Math.acos(Vector3.Dot(a, b)) * 180) / Math.PI; expect(deg, `${n} ${k} elbow ${t.toFixed(2)}`).toBeGreaterThan(20); expect(deg).toBeLessThan(179);
        }
      }
    }
  });
  it('the take-off ends in the hover, the whistles begin and end in the way he was flying, the flare has no seam', () => {
    const same = (a: string, ta: number, b: string, tb: number) => { at(a, ta); const p = PARTS.map(pos); at(b, tb); return gap(p, PARTS.map(pos)); };
    expect(same('travel_fly_takeoff', 0.55, 'freerun_fly_hover', 0)).toBeLessThan(0.02);
    for (const [w, f] of [['travel_whistle', 'freerun_fly_hover'], ['travel_whistle_cruise', 'freerun_fly_cruise']]) { expect(same(w, 0, f, 0)).toBeLessThan(0.02); expect(same(w, 0.75, f, 0)).toBeLessThan(0.02); }
    expect(same('travel_fly_flare', 0, 'travel_fly_flare', 1)).toBeLessThan(0.005);
  });
  it('they read as what they are', () => {
    for (const w of ['travel_whistle', 'travel_whistle_cruise']) { at(w, 0.35); const h = pos('Head'); expect(Vector3.Distance(pos('RightHand'), h), w).toBeLessThan(0.27); expect((pos('RightHand').z - h.z) * facing, w).toBeGreaterThan(0.02); expect(Vector3.Distance(pos('LeftHand'), h)).toBeGreaterThan(0.45); }
    at('travel_fly_flare', 0); const hips = pos('Hips'); for (const f of ['LeftFoot', 'RightFoot']) expect((pos(f).z - hips.z) * facing).toBeGreaterThan(0.15);
    expect(Math.abs(pos('LeftHand').x - pos('RightHand').x)).toBeGreaterThan(0.9);
    at('travel_fly_takeoff', 0); const tucked = pos('Head').y - pos('LeftFoot').y; at('travel_fly_takeoff', 0.2); expect(pos('Head').y - pos('LeftFoot').y).toBeGreaterThan(tucked + 0.25);
  });
});

const T = (mode: 'free' | 'cruise' = 'free') => ({ flight: { mode } }) as never;
const me = (state: string, y = 30, vy = 0) => ({ state, pos: { x: 0, y, z: 0 }, vel: { x: 0, y: vy, z: 0 } }) as never;
describe('when', () => {
  const run = (m: TravelMoves, a: never, t: never, sec: number) => { const o = moveClip(); o.clip = 'own'; m.over(a, t, sec, o); return o.clip; };
  it('the push as flight begins, once; a dash cuts it; nothing on the ground, and none for a body that is first seen flying', () => {
    const m = new TravelMoves(() => 0);
    expect([run(m, me('ground', 0), T(), 0), run(m, me('air', 2), T(), 0.1), run(m, me('flight', 2, 5), T(), 0.2), run(m, me('flight', 4, 5), T(), 0.6), run(m, me('flight', 5, 5), T(), 0.7)]).toEqual(['own', 'own', 'travel_fly_takeoff', 'travel_fly_takeoff', 'own']);
    run(m, me('riding'), T(), 1); expect(run(m, me('flight'), T(), 1.1)).toBe('travel_fly_takeoff'); expect(run(m, me('flight'), T('cruise'), 1.2)).toBe('own'); expect(run(m, me('flight'), T(), 1.3)).toBe('own');
    expect(run(new TravelMoves(() => 0), me('flight'), T(), 5)).toBe('own');
  });
  it('the flare low and coming down, held a little past its edges; not in a cruise, not over nothing, not going up', () => {
    const m = new TravelMoves((x) => (x > 100 ? null : 0)); run(m, me('flight'), T(), 0);
    expect(run(m, me('flight', 3, -4), T(), 1)).toBe('travel_fly_flare'); expect(run(m, me('flight', FLARE.openM + 0.5, -1), T(), 1.1)).toBe('travel_fly_flare');
    expect(run(m, me('flight', 3, 0), T(), 1.2)).toBe('own'); expect(run(m, me('flight', 3, -1), T(), 1.3)).toBe('own'); expect(run(m, me('flight', 3, -4), T('cruise'), 1.4)).toBe('own'); expect(run(m, me('flight', 20, -9), T(), 1.5)).toBe('own');
    const far = me('flight', 3, -4) as { pos: { x: number } }; far.pos.x = 200; expect(run(m, far as never, T(), 1.6)).toBe('own');
  });
  it('the whistle over either way of flying, before the push; none on your partner\'s back', () => {
    let seated = false; const m = new TravelMoves(() => 0, () => seated); run(m, me('air'), T(), 0);
    m.whistle(); expect(run(m, me('flight'), T(), 0.1)).toBe('travel_whistle'); expect(run(m, me('flight'), T(), 0.7)).toBe('travel_whistle'); expect(run(m, me('flight'), T(), 0.8)).toBe('own');
    m.whistle(); expect(run(m, me('flight'), T('cruise'), 1)).toBe('travel_whistle_cruise');
    seated = true; m.whistle(); expect(run(m, me('flight', 2, -4), T(), 1.1)).toBe('own'); seated = false; expect(run(m, me('flight'), T(), 1.2)).toBe('own');
  });
  it('the button whistles only when it calls, not when you get on or off', () => {
    let n = 0; const a = { state: 'flight', grounded: false, pos: { x: 0, y: 30, z: 0 }, vel: { x: 0, y: 0, z: 0 }, facingYaw: 0, wantsFlight: false }, t = new Travel(() => a as never, null, { set: () => {}, reset: () => {} }), w = new Wing(() => 0);
    t.useWing(w); t.called = () => { n++; };
    t.press(); expect(n).toBe(1); t.press(); expect(w.carrying).toBe(true); t.press(); expect(n).toBe(1); w.sendAway(); t.press(); expect(n).toBe(2);
  });
  it('a body with no rig of ours keeps its own clips, and the way he moves is the same to the last bit', () => {
    const fly = (on: boolean) => {
      const h = new AdventureHost({ world: { groundY: () => 0, clear: () => true, rails: { id: 'r', segments: [] }, walls: [] } as never, save: emptyAdventureSave(0), playerSpawn: { pos: { x: 0, y: 0, z: 0 }, yaw: 0 }, solidAir: true, flow: () => true }), played: string[] = [];
      const v = bindMovementView({ animator: { play: (n: string) => { played.push(n); return null; }, setSpeed: () => {} } as never, actor: () => h.player, telemetry: () => h.movement.inspect(h.playerId), clock: () => h.tSec, flyPoses: true, ...(on ? { moves: new TravelMoves(() => 0) } : {}) });
      let k = 0; h.setInputSource(h.playerId, (i) => { i.move.y = 1; i.jump = k === 5 || k === 25; i.jumpHeld = k > 25 && k < 90; i.descendHeld = k > 120; });
      const path: number[] = []; for (; k < 300; k++) { h.tick(); v.sync(1 / 60); path.push(h.player.pos.x, h.player.pos.y, h.player.pos.z); }
      h.dispose(); return { path, played };
    };
    const off = fly(false), on = fly(true); expect(on).toEqual(off); expect(off.played).toContain('freerun_fly_hover');
  });
});

describe('the board comes out', () => {
  it('from the hip, once over, and lies exactly in its place at the end', () => {
    expect(boardPath(0).y).toBeGreaterThan(0.5); expect(boardPath(1)).toEqual({ x: 0, y: 0, roll: 0, size: 1 });
    for (let k = 0.05; k <= 1; k += 0.05) { expect(boardPath(k).y).toBeLessThan(boardPath(k - 0.05).y); expect(boardPath(k).roll).toBeLessThan(boardPath(k - 0.05).roll); }
  });
  it('is offered only to a body that has the hop', () => { expect(boardOut(null, {})).toEqual({}); expect(boardOut(new TravelMoves(() => 0), { play: () => null })).toEqual({}); });
  it('the hop, then the ride\'s own pose; with the switch off the board is there at once', () => {
    const e = new NullEngine(), scene = new Scene(e), here = { inRoom: false, inVenicePark: false, peopleM: Infinity, open: true };
    for (const on of [false, true]) {
      const played: string[] = []; let cur: unknown = null;
      const body = new TransformNode('b', scene), rider = { animator: { play: (n: string) => { played.push(n); return (cur = { n }); }, get currentGroup() { return cur; } }, body, model: new TransformNode('m', scene), clip: () => 'stand', ...(on ? { boardOut: { ...BOARD_OUT, path: boardPath } } : {}) };
      const v = mountRideView(scene, body, { tier: 'mobile', streamOn: false, racks: [], places: [], rider, vehicles: true });
      v.frame(1 / 60, 0, 0, here); rideUi.request('board'); v.frame(1 / 60, 0, 0, here);
      const m = scene.getMeshByName('city_ride_board')!; expect(m.position.y > 0.3).toBe(on);
      for (let k = 0; k < 60; k++) v.frame(1 / 60, 0, 0, here);
      expect(played).toEqual(on ? ['travel_board_out', 'board_ride_idle'] : ['board_ride_idle']);
      expect(m.position.y).toBeCloseTo(0, 6); expect(m.scaling.x).toBeCloseTo(1, 6); expect(Math.abs(m.rotation.z)).toBeLessThan(1e-6);
      rideUi.request('none'); v.frame(1 / 60, 0, 0, here); expect(played.at(-1)).toBe('stand'); v.dispose(); body.dispose();
    }
    e.dispose();
  });
});
