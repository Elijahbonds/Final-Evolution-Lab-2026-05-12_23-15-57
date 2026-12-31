// hoops-step-route (2026-12-25): THE DEFENCE LOOP FOLLOWS THE TRAVEL. `hoops.stepRouteOn` routes a defender's loop by where he travels
// against his chest (routeDefence, pure): the lateral slide only inside its cone, forward travel to the run, backward to the backpedal,
// with hysteresis. Knob 0 = the choice as before, exactly. And the legs layer under a defensive beat plays the stepping clip the tree
// plays (it played the OLD slide paced at the NEW clip's stride with `hoops.steppingDefenceOn` on).
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  BasketballAnimTree, chooseBasketballClip, routeDefence, setModeDefenceFeet, modeDefenceFeet, setModeSlideSteps, slideStepsOn, WRONG_WAY_HOLD_SEC, steppingDefenceOn, stepRouteOn, STEP_ROUTE_ON, ROUTE_FWD_DEG, ROUTE_BACK_DEG, ROUTE_HYST_DEG, ROUTE_RUN_ENTER_MPS, ROUTE_RUN_EXIT_MPS,
  STEP_CLIPS, STEP_RETREAT_MAX_DEG, STEP_RETREAT_MIN_DEG, STEP_RETREAT_ENTER_MPS, STEP_RETREAT_EXIT_MPS, ROUTE_RETREAT_DEG, DEF_RUN_ENTER_MPS, DEF_RUN_EXIT_MPS, type AnimTreeInput, type BasketballAnimState,
} from './basketballTree';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';

afterEach(() => { resetFeelForTests(); setModeSlideSteps(false); });
const knobs = (v: Record<string, number>) => { setFeelUser(true); setFeelSession(null); for (const [k, x] of Object.entries(v)) setFeelOverride(k, x); };
const rad = (deg: number) => deg * Math.PI / 180;
const base: AnimTreeInput = { speed01: 0.5, speedMps: 2.0, crossover: false, nearestDefender: Infinity, hasBall: false, shooting: false, dunking: false, driving: false, defending: true, bracing: false, staggered: false, slideDir: 'left', dtSec: 1 / 60 };
const at = (deg: number, mps = 2.0, extra: Partial<AnimTreeInput> = {}): AnimTreeInput => ({ ...base, speedMps: mps, speed01: Math.min(1, mps / 3.6), travelOffRad: rad(deg), slideDir: deg > 0 ? 'right' : 'left', ...extra });

describe('routeDefence: the loop for a travel against the chest (pure)', () => {
  it('ships off', () => { expect(STEP_ROUTE_ON).toBe(0); });
  it('lateral travel slides to its side; the slide is only inside the cone', () => {
    for (const deg of [60, 75, 90, 105, 120]) {
      expect(routeDefence(at(deg), null)).toBe('defend_slide_right');
      expect(routeDefence(at(-deg), null)).toBe('defend_slide');
    }
    // outside the cone the lateral slide is never chosen, whatever the mode's flags say
    for (const deg of [0, 15, 30, -30, 150, 165, 180, -150]) for (const mps of [1.5, 2.5, 3.5]) {
      const s = routeDefence(at(deg, mps, { defendRun: true, intense: true }), null);
      expect(s, `${deg} deg at ${mps} m/s`).not.toMatch(/slide|defend_run/);
    }
  });
  it('the side comes from the travel, not from the mode\'s slideDir', () => {
    expect(routeDefence(at(90, 2, { slideDir: 'left' }), null)).toBe('defend_slide_right');
    expect(routeDefence(at(-90, 2, { slideDir: 'right' }), null)).toBe('defend_slide');
  });
  it('inside the cone: sat down it is the hard slide, past a slide\'s reach (the mode\'s defendRun) the crossover step', () => {
    expect(routeDefence(at(90, 2, { intense: true }), null)).toBe('defend_slide_hard_right');
    expect(routeDefence(at(-90, 2, { intense: true }), null)).toBe('defend_slide_hard');
    expect(routeDefence(at(90, 3.5, { defendRun: true }), null)).toBe('defend_run_right');
    expect(routeDefence(at(-90, 3.5, { defendRun: true, intense: true }), null)).toBe('defend_run');
  });
  it('forward travel runs (above the run\'s speed), whether or not it is at the man; a closeout chops only going forward', () => {
    expect(routeDefence(at(0, 2.5, { approach: false, retreat: true }), null)).toBe('run');
    expect(routeDefence(at(20, 2.5), null)).toBe('run');
    expect(routeDefence(at(10, 3, { closeout: true }), null)).toBe('closeout');
    expect(routeDefence(at(90, 2.5, { closeout: true }), null)).toBe('defend_slide_right');   // a closeout job travelling sideways slides
    expect(routeDefence(at(170, 3, { closeout: true }), null)).toBe('defend_backpedal');      // …and backing off, backpedals
  });
  it('slow forward travel keeps the choice as before (null): in above ENTER, out below EXIT', () => {
    expect(routeDefence(at(0, ROUTE_RUN_ENTER_MPS - 0.05), null)).toBeNull();
    expect(routeDefence(at(0, ROUTE_RUN_ENTER_MPS + 0.05), null)).toBe('run');
    expect(routeDefence(at(0, ROUTE_RUN_EXIT_MPS + 0.05), 'run')).toBe('run');
    expect(routeDefence(at(0, ROUTE_RUN_EXIT_MPS - 0.05), 'run')).toBeNull();
    expect(ROUTE_RUN_EXIT_MPS).toBeLessThan(ROUTE_RUN_ENTER_MPS);
  });
  it('backward travel backpedals, whatever the mode\'s retreat flag says', () => {
    for (const deg of [150, 165, 180, -150, -165]) expect(routeDefence(at(deg, 2.5, { retreat: false }), null)).toBe('defend_backpedal');
  });
  it('hysteresis: on a sector line the loop he is in stays', () => {
    const lo = ROUTE_FWD_DEG - ROUTE_HYST_DEG + 1, hi = ROUTE_FWD_DEG + ROUTE_HYST_DEG - 1;
    for (const deg of [lo, ROUTE_FWD_DEG, hi]) {
      expect(routeDefence(at(deg, 2.5), 'run'), `run stays at ${deg}`).toBe('run');
      expect(routeDefence(at(deg, 2.5), 'defend_slide_right'), `slide stays at ${deg}`).toBe('defend_slide_right');
    }
    expect(routeDefence(at(ROUTE_FWD_DEG + ROUTE_HYST_DEG + 1, 2.5), 'run')).toBe('defend_slide_right');
    expect(routeDefence(at(ROUTE_FWD_DEG - ROUTE_HYST_DEG - 1, 2.5), 'defend_slide_right')).toBe('run');
    for (const deg of [ROUTE_BACK_DEG - ROUTE_HYST_DEG + 1, ROUTE_BACK_DEG + ROUTE_HYST_DEG - 1]) {
      expect(routeDefence(at(deg, 2.5), 'defend_backpedal')).toBe('defend_backpedal');
      expect(routeDefence(at(-deg, 2.5), 'defend_slide')).toBe('defend_slide');
    }
    expect(routeDefence(at(ROUTE_BACK_DEG + ROUTE_HYST_DEG + 1, 2.5), 'defend_slide_right')).toBe('defend_backpedal');
    expect(routeDefence(at(ROUTE_BACK_DEG - ROUTE_HYST_DEG - 1, 2.5), 'defend_backpedal')).toBe('defend_slide_right');
    // a sweep of the travel across a line and back, one degree a step: one change each way, never a flap
    let st: BasketballAnimState | null = null; let changes = 0;
    for (const deg of [...Array.from({ length: 41 }, (_, k) => 20 + k), ...Array.from({ length: 41 }, (_, k) => 60 - k)]) { const n = routeDefence(at(deg, 2.5), st); if (st && n !== st) changes++; st = n; }
    expect(changes).toBe(2);
  });
  it('no travel reported, standing, a box-out or not defending: null (the choice as before)', () => {
    expect(routeDefence({ ...base, travelOffRad: undefined }, null)).toBeNull();
    expect(routeDefence(at(90, 0.5, { speed01: 0.1 }), null)).toBeNull();
    expect(routeDefence(at(90, 1.0, { bracing: true }), null)).toBeNull();
    expect(routeDefence(at(90, 2, { defending: false }), null)).toBeNull();
  });
  it('a box-out holds its stance only while he is not really travelling: in above the run\'s ENTER, back below EXIT', () => {
    expect(routeDefence(at(0, ROUTE_RUN_ENTER_MPS - 0.05, { bracing: true }), 'box_out')).toBeNull();
    expect(routeDefence(at(0, 4.3, { bracing: true }), 'box_out')).toBe('run');                     // the chase to the board runs
    expect(routeDefence(at(-90, 2.0, { bracing: true }), 'box_out')).toBe('defend_slide');
    expect(routeDefence(at(0, ROUTE_RUN_EXIT_MPS + 0.05, { bracing: true }), 'run')).toBe('run');
    expect(routeDefence(at(0, ROUTE_RUN_EXIT_MPS - 0.05, { bracing: true }), 'run')).toBeNull();
  });
  it('the slide keeps to its speed band: past DEF_RUN_ENTER (whole speed) the crossover step, down to DEF_RUN_EXIT once in it', () => {
    expect(routeDefence(at(50, DEF_RUN_ENTER_MPS - 0.1), null)).toBe('defend_slide_right');
    expect(routeDefence(at(50, DEF_RUN_ENTER_MPS + 0.1), null)).toBe('defend_run_right');           // (sideways it is under the mode's flag)
    expect(routeDefence(at(-50, DEF_RUN_EXIT_MPS + 0.1), 'defend_run')).toBe('defend_run');
    expect(routeDefence(at(-50, DEF_RUN_EXIT_MPS - 0.1), 'defend_run')).toBe('defend_slide');
  });
  it('where the rig plays the turn-and-run pair, the backward line comes forward at its speed (and only then)', () => {
    const deg = (ROUTE_RETREAT_DEG + ROUTE_BACK_DEG) / 2;
    expect(routeDefence(at(deg, 2.0), null, true)).toBe('defend_slide_right');                       // under the pair's speed: the slide
    expect(routeDefence(at(deg, STEP_RETREAT_ENTER_MPS + 0.1, { defendRun: true }), null, true)).toBe('defend_backpedal');
    expect(routeDefence(at(-deg, STEP_RETREAT_ENTER_MPS + 0.1), null, false)).toBe('defend_slide');   // no pair on the rig: the line stays
    expect(routeDefence(at(deg, STEP_RETREAT_EXIT_MPS + 0.1), 'defend_backpedal', true)).toBe('defend_backpedal');
    expect(routeDefence(at(ROUTE_RETREAT_DEG - ROUTE_HYST_DEG - 1, 4, { defendRun: true }), 'defend_backpedal', true)).toBe('defend_run_right');
    expect(ROUTE_RETREAT_DEG - ROUTE_HYST_DEG).toBeGreaterThanOrEqual(STEP_RETREAT_MIN_DEG);         // the route never asks for the pair outside the tree's band
  });
  it('the angle wraps: 270 is 90 to the left', () => { expect(routeDefence(at(270), null)).toBe('defend_slide'); expect(routeDefence(at(-270), null)).toBe('defend_slide_right'); });
});

describe('chooseBasketballClip with hoops.stepRouteOn', () => {
  // every flag combination the modes can send, over a ring of travels and speeds
  const INPUTS: AnimTreeInput[] = [];
  for (const deg of [undefined, 0, 30, 45, 90, 135, 180, -45, -90, -135]) for (const mps of [0.3, 1, 2, 3, 4.5]) for (const flags of [{}, { retreat: true }, { closeout: true }, { defendRun: true }, { approach: true }, { intense: true }, { bracing: true }, { defending: false }, { defending: false, hasBall: true }, { staggered: true }, { shooting: true }] as Partial<AnimTreeInput>[]) {
    INPUTS.push({ ...base, speedMps: mps, speed01: Math.min(1, mps / 3.6), ...(deg === undefined ? {} : { travelOffRad: rad(deg) }), slideDir: (deg ?? 0) > 0 ? 'right' : 'left', ...flags });
  }
  it('0 (the default): every choice exactly as before, whatever travel and state it is given', () => {
    knobs({ 'hoops.stepRouteOn': 1 }); const on = INPUTS.map((i) => chooseBasketballClip(i, 'run'));
    knobs({ 'hoops.stepRouteOn': 0 }); const off = INPUTS.map((i) => chooseBasketballClip(i, 'run'));
    resetFeelForTests(); const def = INPUTS.map((i) => chooseBasketballClip(i));
    expect(off).toEqual(def);
    if (STEP_ROUTE_ON === 0) expect(on).not.toEqual(def);   // (the knob is read)
    // …and the default choice is the release's table, pinned on the cases the route changes
    if (STEP_ROUTE_ON === 0) {
      expect(chooseBasketballClip(at(0, 2.5)).state).toBe('defend_slide');                       // forward, not at the man: the lateral slide (the skate)
      expect(chooseBasketballClip(at(-120, 3, { closeout: true })).state).toBe('closeout');      // a closeout job backing off chops
      expect(chooseBasketballClip(at(10, 2.5, { retreat: true })).state).toBe('defend_backpedal');
    }
  });
  it('1: a state the route does not own is untouched (a slow box-out, a shot, a stagger, offence, standing)', () => {
    knobs({ 'hoops.stepRouteOn': 0 }); const off = INPUTS.map((i) => chooseBasketballClip(i).state);
    knobs({ 'hoops.stepRouteOn': 1 }); const on = INPUTS.map((i) => chooseBasketballClip(i).state);
    INPUTS.forEach((i, k) => { if (!i.defending || (i.bracing && (i.speedMps ?? 0) <= ROUTE_RUN_EXIT_MPS) || i.staggered || i.shooting || i.travelOffRad === undefined || i.speed01 <= 0.2) expect(on[k]).toBe(off[k]); });
  });
  it('1: forward travel that is not at the man runs; the lateral slide never plays outside its cone', () => {
    knobs({ 'hoops.stepRouteOn': 1 });
    expect(chooseBasketballClip(at(0, 2.5)).state).toBe('run');
    expect(chooseBasketballClip(at(-120, 2.5, { closeout: true })).state).toBe('defend_slide');
    expect(chooseBasketballClip(at(10, 2.5, { retreat: true })).state).toBe('run');
    for (const i of INPUTS) {
      if (!i.defending || i.travelOffRad === undefined || i.speed01 <= 0.2 || i.staggered || i.shooting) continue;
      const deg = Math.abs(i.travelOffRad * 180 / Math.PI); const st = chooseBasketballClip(i).state;
      if (/slide/.test(st) && (i.speedMps ?? 0) >= ROUTE_RUN_ENTER_MPS) { expect(deg).toBeGreaterThanOrEqual(ROUTE_FWD_DEG - ROUTE_HYST_DEG); expect(deg).toBeLessThanOrEqual(ROUTE_BACK_DEG + ROUTE_HYST_DEG); expect(i.speedMps).toBeLessThanOrEqual(DEF_RUN_ENTER_MPS); }
    }
  });
});

// ── the tree, on a fake animator and a fake legs layer ───────────────────────────────────────────────────────────────
interface Play { clip: string; opts: { speedRatio?: number; loop?: boolean } }
let vt = 5000; const perf = globalThis.performance;
const rig = (extra: string[] = []) => {
  const plays: Play[] = []; const drives: { loopClip: string | null; rate: number }[] = [];
  const animator = { play: (clip: string, opts: Play['opts'] = {}) => { plays.push({ clip, opts }); return null; }, setPlaybackScale: () => {}, clipNames: new Set<string>(['bball_mc_run', 'bball_mc_defend_backpedal', 'bball_mc_defend_slide_left', 'bball_mc_defend_slide_right', 'bball_mc_defend_slide_hard_left', 'bball_mc_defend_slide_hard_right', ...extra]) };
  const tree = new BasketballAnimTree(animator as never);
  const legs = { live: true, begin: () => {}, drive: (d: { loopClip: string | null; rate: number }) => { drives.push({ loopClip: d.loopClip, rate: d.rate }); }, end: () => {}, phaseFor: () => undefined };
  tree.attachLegs(legs as never);
  return { tree, plays, drives };
};
const run = (tree: BasketballAnimTree, seq: AnimTreeInput[], frames = 30): BasketballAnimState[] => {
  const out: BasketballAnimState[] = [];
  Object.defineProperty(globalThis, 'performance', { value: { now: () => vt }, configurable: true });
  try { for (const i of seq) for (let k = 0; k < frames; k++) { vt += 1000 / 60; out.push(tree.update(i)); } } finally { Object.defineProperty(globalThis, 'performance', { value: perf, configurable: true }); }
  return out;
};
const V2 = Object.values(STEP_CLIPS).map((r) => `bball_${r!.name}`);

describe('the tree with hoops.stepRouteOn', () => {
  const SEQ = [at(90), at(0, 2.5), at(-90, 2.5), at(180, 3, { retreat: true }), at(-135, 4, { retreat: true }), at(30, 3, { closeout: true }), at(-100, 3, { closeout: true }), at(0, 3, { approach: true })];
  it('0: every clip, rate and state exactly as with the knob absent', () => {
    const a = rig(V2); const sa = run(a.tree, SEQ);
    knobs({ 'hoops.stepRouteOn': 0 }); const b = rig(V2); const sb = run(b.tree, SEQ);
    expect(b.plays).toEqual(a.plays); expect(sb).toEqual(sa);
  });
  it('1: a defender jogging forward off the ball runs (he slid sideways), then slides when he really travels sideways', () => {
    knobs({ 'hoops.stepRouteOn': 1, 'hoops.steppingDefenceOn': 1 }); const r = rig(V2);
    const s = run(r.tree, [at(0, 2.5), at(-90, 2.5)]);
    expect(s[29]).toBe('run'); expect(s.at(-1)).toBe('defend_slide');
    expect(r.plays.at(-1)!.clip).toBe('bball_defend_slide_left_v2');
    knobs({ 'hoops.stepRouteOn': 0, 'hoops.steppingDefenceOn': 1 }); const o = rig(V2);
    expect(run(o.tree, [at(0, 2.5)]).at(-1)).toBe('defend_slide');
  });
  it('1: a travel wobbling across a sector line does not flap the loop', () => {
    knobs({ 'hoops.stepRouteOn': 1 }); const r = rig(V2);
    const wob: AnimTreeInput[] = []; for (let k = 0; k < 120; k++) wob.push(at(ROUTE_FWD_DEG + (k % 2 ? 4 : -4), 2.5));
    run(r.tree, [at(0, 2.5)]); const n0 = r.plays.length;
    run(r.tree, wob, 1);
    expect(r.plays.length).toBe(n0);
  });
  it('1: the turn-and-run holds past its band\'s edge by the hysteresis (in at the edge it does not start)', () => {
    knobs({ 'hoops.stepRouteOn': 1, 'hoops.steppingDefenceOn': 1 }); const pair = ['bball_def_retreat_run_left', 'bball_def_retreat_run_right'];
    const r = rig([...V2, ...pair]);
    run(r.tree, [at(-150, 4)]); expect(r.plays.at(-1)!.clip).toBe('bball_def_retreat_run_left');
    run(r.tree, [at(-(STEP_RETREAT_MAX_DEG + ROUTE_HYST_DEG - 1), 4)]); expect(r.plays.at(-1)!.clip).toBe('bball_def_retreat_run_left');
    run(r.tree, [at(180, 4)]); expect(r.plays.at(-1)!.clip).toBe('bball_defend_backpedal');
    const w = rig([...V2, ...pair]);   // …and at 122 deg at speed the pair plays (the line came forward); without the pair on the rig, the crossover step
    run(w.tree, [at(-122, 4)]); expect(w.plays.at(-1)!.clip).toBe('bball_def_retreat_run_left');
    const n = rig(V2); run(n.tree, [at(-122, 4)]); expect(n.plays.at(-1)!.clip).toBe('bball_def_cross_run_left');
    const q = rig([...V2, ...pair]);
    run(q.tree, [at(-(STEP_RETREAT_MAX_DEG + ROUTE_HYST_DEG - 1), 4)]); expect(q.plays.at(-1)!.clip).toBe('bball_defend_backpedal');
  });
});

describe('hoops.stepRouteOn has two levels: 1 = the defenders without the hip steer (the AI), 2 = the hero too', () => {
  const fwd = at(0, 2.5);
  it('the pure choice: 1 routes an unsteered body and leaves a steered one exactly as before; 2 routes both', () => {
    knobs({ 'hoops.stepRouteOn': 0 }); const before = chooseBasketballClip(fwd, null, false, true).state;
    knobs({ 'hoops.stepRouteOn': 1 });
    expect(chooseBasketballClip(fwd, null, false, false).state).toBe('run');
    expect(chooseBasketballClip(fwd, null, false, true).state).toBe(before);
    knobs({ 'hoops.stepRouteOn': 2 });
    expect(chooseBasketballClip(fwd, null, false, true).state).toBe('run');
    expect(chooseBasketballClip(fwd, null, false, false).state).toBe('run');
  });
  it('the tree: a body with the hip steer attached (the hero) is not routed at 1, and is at 2', () => {
    const steer = { drive: () => {} };
    knobs({ 'hoops.stepRouteOn': 1 }); const a = rig(V2); a.tree.attachSteer(steer as never);
    expect(run(a.tree, [fwd]).at(-1)).toBe('defend_slide');
    const b = rig(V2); expect(run(b.tree, [fwd]).at(-1)).toBe('run');
    knobs({ 'hoops.stepRouteOn': 2 }); const c = rig(V2); c.tree.attachSteer(steer as never);
    expect(run(c.tree, [fwd]).at(-1)).toBe('run');
  });
});

describe('the legs under a defensive beat play the stepping clip the tree plays (hoops.steppingDefenceOn)', () => {
  const slide = at(90, 2.0);
  it('on: the legs layer is driven with the v2 slide, at the v2 stride', () => {
    knobs({ 'hoops.steppingDefenceOn': 1 }); const r = rig(V2);
    run(r.tree, [slide]); expect(r.plays.at(-1)!.clip).toBe('bball_defend_slide_right_v2');
    r.tree.hold('bball_hand_up'); run(r.tree, [slide], 10);
    const d = r.drives.at(-1)!;
    expect(d.loopClip).toBe('bball_defend_slide_right_v2');
    expect(d.rate).toBeCloseTo(2.0 / STEP_CLIPS.defend_slide_right!.strideMps, 2);
    // every frame of the hold: never the old slide under the new stride
    expect(r.drives.some((x) => x.loopClip === 'bball_defend_slide_right')).toBe(false);
  });
  it('off: the legs layer is driven with the old slide at its own stride, as before', () => {
    knobs({ 'hoops.steppingDefenceOn': 0 }); const r = rig(V2);
    run(r.tree, [slide]); r.tree.hold('bball_hand_up'); run(r.tree, [slide], 10);
    const d = r.drives.at(-1)!;
    expect(d.loopClip).toBe('bball_defend_slide_right');
    expect(d.rate).toBeCloseTo(2.0 / 1.7, 2);   // the right capture's own stride (StrideMatch byState)
  });
});

describe('the defence feet by mode (hoops.defFeet1v1On; owner 2026-12-25: on in 1v1 only)', () => {
  afterEach(() => setModeDefenceFeet(false));
  it('off (every mode but a running 1v1): both follow their knobs, which ship 0', () => {
    knobs({}); expect(modeDefenceFeet()).toBe(false);
    expect(steppingDefenceOn()).toBe(false); expect(stepRouteOn()).toBe(false); expect(stepRouteOn(true)).toBe(false);
  });
  it('set by the 1v1: the stepping clips and the route at level 1 (AI defenders; the hero with the hip steer is left out)', () => {
    knobs({}); setModeDefenceFeet(true);
    expect(steppingDefenceOn()).toBe(true); expect(stepRouteOn()).toBe(true); expect(stepRouteOn(true)).toBe(false);
    knobs({ 'hoops.stepRouteOn': 2 }); expect(stepRouteOn(true)).toBe(true);   // the global knob can still raise it
    setModeDefenceFeet(false); knobs({ 'hoops.stepRouteOn': 0 }); expect(steppingDefenceOn()).toBe(false); expect(stepRouteOn()).toBe(false);
  });
});

describe('hoops.slideStepsOne: every defender steps the way he goes, in the modes that ask (lane/hoops-steps)', () => {
  const travels = [0, 20, 35, 50, 65, 90, 115, 135, 155, 180, -35, -65, -90, -135].map((d) => at(d, 2.5));
  type D = { state: string | null; all?: boolean };
  const steer = () => { const seen: D[] = []; return { seen, s: { drive: (d: D) => { seen.push({ state: d.state, ...(d.all ? { all: true } : {}) }); } } }; };
  it('the knob alone reaches no mode: only the mode\'s word and the knob together turn it on', () => {
    knobs({ 'hoops.slideStepsOne': 1 }); expect(slideStepsOn()).toBe(false); expect(steppingDefenceOn()).toBe(false); expect(stepRouteOn()).toBe(false);
    setModeSlideSteps(true); expect(slideStepsOn()).toBe(true); expect(steppingDefenceOn()).toBe(true); expect(stepRouteOn()).toBe(true); expect(stepRouteOn(true)).toBe(false);
    knobs({ 'hoops.slideStepsOne': 0 }); expect(slideStepsOn()).toBe(false); expect(steppingDefenceOn()).toBe(false); expect(stepRouteOn()).toBe(false);
  });
  it('it ships on, and only the 1v1 and the 3v3 ask for it: no locked mode can be reached', () => {
    knobs({}); expect(slideStepsOn()).toBe(false); setModeSlideSteps(true); expect(slideStepsOn()).toBe(true);
    const dir = path.join(__dirname, '../modes');
    expect(fs.readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f) && fs.readFileSync(path.join(dir, f), 'utf8').includes('setModeSlideSteps(')).sort()).toEqual(['OneVOneMode.ts', 'ThreeVThreeMode.ts']);
  });
  it('off, a rival who wears the hips plays what an unsteered one plays, and his hips stand still', () => {
    setModeSlideSteps(true);
    for (const route of [0, 1]) {
      knobs({ 'hoops.slideStepsOne': 0, 'hoops.stepRouteOn': route });
      const a = rig(V2), b = rig(V2), st = steer(); b.tree.attachAiSteer(st.s as never);
      expect(run(b.tree, travels)).toEqual(run(a.tree, travels)); expect(b.plays).toEqual(a.plays);
      expect(st.seen.every((d) => d.state === null && !d.all)).toBe(true);
    }
  });
  it('on, his hips turn on every stepping loop and the loop is the travel\'s; the hero with his stepping clips on is exactly as he was', () => {
    setModeSlideSteps(true); knobs({ 'hoops.slideStepsOne': 1 });
    const a = rig(V2), b = rig(V2), sa = steer(), sb = steer(); a.tree.attachAiSteer(sa.s as never); b.tree.attachSteer(sb.s as never);
    const mine = run(b.tree, travels), his = run(a.tree, travels); expect(his).toContain('run'); expect(sa.seen.at(-1)!.all).toBe(true); expect(sb.seen.some((d) => d.all)).toBe(false);
    setModeSlideSteps(false); setModeDefenceFeet(true); const h = rig(V2), sh = steer(); h.tree.attachSteer(sh.s as never);   // the 1v1 as it is today
    expect(run(h.tree, travels)).toEqual(mine); expect(h.plays).toEqual(b.plays); expect(sh.seen).toEqual(sb.seen); setModeDefenceFeet(false); setModeSlideSteps(true);
    const c = rig(V2); run(c.tree, [at(90, 2.0)]); expect(c.plays.at(-1)!.clip).toBe('bball_defend_slide_right_v2');
  });
  it('without the ball on offence (lane/hoops-steps-2): at a run the loop is his travel\'s and the hips turn; slower, forward, with the ball, or the switch off he plays what he played', () => {
    setModeSlideSteps(true); knobs({ 'hoops.slideStepsOne': 1 }); const o = { defending: false, hasBall: false }, off = { ...o, offBall: true };
    const pick = (d: number, v: number, x: object, from: string | null = null) => chooseBasketballClip(at(d, v, x), from as never, true, false).state;
    expect(pick(90, 3.8, off)).toBe('defend_run_right'); expect(pick(-90, 3.8, off)).toBe('defend_run'); expect(pick(135, 3.8, off)).toBe('defend_backpedal'); expect(pick(180, 3.8, off)).toBe('defend_backpedal');
    for (const d of [0, 30, -30]) for (const v of [1.5, 3.8, 5]) { expect(pick(d, v, off)).toBe('run'); expect(pick(d, v, { ...off, closeout: true })).toBe('run'); }
    for (const d of [90, 135, 180, -90]) { expect(pick(d, 2, off)).toBe('run'); expect(pick(d, 2.6, off, 'defend_run')).not.toBe('run'); }   // (the slide's own two speeds: in at 2.8, out at 2.4)
    for (const d of [90, 135]) expect(pick(d, 3.8, { ...off, hasBall: true })).toBe(pick(d, 3.8, { ...o, hasBall: true }));
    const a = rig(V2), sa = steer(); a.tree.attachAiSteer(sa.s as never); expect(new Set(run(a.tree, [at(170, 3.8, off)]))).toEqual(new Set(['defend_backpedal'])); expect(sa.seen.at(-1)).toEqual({ state: 'defend_backpedal', all: true });
    knobs({ 'hoops.slideStepsOne': 0 }); const b = rig(V2), sb = steer(); b.tree.attachAiSteer(sb.s as never); run(b.tree, travels.map((t) => ({ ...t, ...o, travelOffRad: undefined }))); expect(sb.seen.every((d) => d.state === null)).toBe(true);
  });
  it('setting off forward he runs, he never slides sideways; off, the slow start is the choice as before', () => {
    setModeSlideSteps(true); knobs({ 'hoops.slideStepsOne': 1 }); expect(chooseBasketballClip(at(20, 0.9), null, false, false).state).toBe('run');
    expect(chooseBasketballClip(at(20, 0.9, { bracing: true }), null, false, false).state).toBe('box_out');
    knobs({ 'hoops.slideStepsOne': 0, 'hoops.stepRouteOn': 2 }); expect(chooseBasketballClip(at(20, 0.9), null, false, true).state).toBe('defend_slide_right');
  });
  it('a loop stepping further off the travel than the hips turn is not held for the dwell', () => {
    // Node's clock hardly moves between these updates: whatever waits for a hold does not change in them
    setModeSlideSteps(true); const spin = (sec: number) => { const t = performance.now(); while (performance.now() - t < sec * 1000) { /* the tree reads the real clock */ } };
    const seq = (on: number) => { knobs({ 'hoops.slideStepsOne': on, 'hoops.stepRouteOn': 2, 'hoops.steppingDefenceOn': 1 }); const r = rig(V2); r.tree.attachAiSteer(steer().s as never); r.tree.update(at(90, 2)); spin(WRONG_WAY_HOLD_SEC + 0.02); return r.tree.update(at(0, 2)); };
    expect(seq(0)).toBe('defend_slide_right'); expect(seq(1)).toBe('run');
  });
  it('a rival\'s legs step under his raised hand while it is on, never under a ball move, and not at all when it is off', () => {
    const legs = () => { const d: (string | null)[] = []; return { d, l: { live: false, begin() { this.live = true; }, end() {}, drive(x: { loopClip: string | null }) { d.push(x.loopClip); } } }; };
    setModeSlideSteps(true);
    for (const on of [0, 1]) {
      knobs({ 'hoops.slideStepsOne': on }); const r = rig(V2), k = legs(); r.tree.attachAiLegs(k.l as never);
      run(r.tree, [at(90, 2)]); r.tree.hold('bball_hand_up'); run(r.tree, [at(90, 2)], 6);
      expect(k.d.filter((c) => c !== null).length > 0).toBe(on === 1);
      const b = rig(V2), m = legs(); b.tree.attachAiLegs(m.l as never); b.tree.beat('bball_crossover_left'); run(b.tree, [{ ...at(0, 3), defending: false, hasBall: true }], 6); expect(m.d).toEqual([]);
    }
  });
  it('with the ball nothing of it is read', () => {
    const drive = travels.map((i) => ({ ...i, defending: false, hasBall: true })); setModeSlideSteps(true);
    knobs({ 'hoops.slideStepsOne': 0 }); const a = rig(V2); const off = run(a.tree, drive);
    knobs({ 'hoops.slideStepsOne': 1 }); const b = rig(V2), st = steer(); b.tree.attachAiSteer(st.s as never);
    expect(run(b.tree, drive)).toEqual(off); expect(st.seen.every((d) => d.state === null)).toBe(true);
  });
});
