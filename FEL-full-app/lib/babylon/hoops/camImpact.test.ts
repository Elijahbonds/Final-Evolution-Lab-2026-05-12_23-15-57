// lane/cam-impact (owner card 2026-12-03, 1v1 on a phone): the upright camera preset (ships OFF, to try side by side), the stronger high-view
// punch, the slow beat and phone buzz on the biggest plays (ON), the clean kickoff hand-over (ON) and the shader warm at load (ON).
// Each switch at 0 must be today exactly; each at its default must do what it says, and do nothing under reduced motion where it says so.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Matrix, NullEngine, Scene, TargetCamera, Vector3, Viewport } from '@babylonjs/core';

const knobs = new Map<string, number>();
vi.mock('../../feel-panel/feel', () => ({ feel: (id: string, def: number) => (knobs.has(id) ? knobs.get(id)! : def) }));
const motion = { reduced: false };
vi.mock('../../a11y/reducedMotion', async (orig) => {
  const real = await orig<typeof import('../../a11y/reducedMotion')>();
  return { ...real, motionPolicy: () => real.juicePolicy(motion.reduced), reducedMotion: () => motion.reduced };
});

import {
  HIGH_CAM_PUNCH, HIGH_CAM_PUNCH_BOOST, HIGH_CAM_UPRIGHT_DIST_M, HIGH_CAM_UPRIGHT_HEIGHT_M, HIGH_CAM_UPRIGHT_SIDE_DEG, HIGH_CAM_UPRIGHT_LIFT, HIGH_CAM_PORTRAIT_LIFT, HIGH_CAM_DIST_M,
  HIGH_CAM_HEIGHT_M, HIGH_CAM_SIDE_DEG, KICKOFF_CAM_CLEAN, highCamParams, highPose, highPunchShare, highWant, project, uprightShare,
  type CourtFrame, type P3,
} from '../core/HighSidelineCam';
import { endSlowBeat, hitStop, slowBeat, slowScale, timeScale } from '../core/gameFeel';
import { BIG_PLAY_GAP_SEC, BUZZ, bigPlay, bigPlayPlan, phoneBuzz, resetBigPlays } from '../core/bigPlay';
import { HOOPS_SHADER_WARM, warmable } from './shaderWarm';
import { CameraDirector } from '../core/CameraDirector';
import { INTRO } from '../scene/broadcastShots';
import { JuiceKit } from '../premium/JuiceKit';
import { readFileSync } from 'node:fs';

const UPRIGHT = 390 / 844, SIDEWAYS = 844 / 390;
// one clock for the whole file, a million ms on per test: a hit-stop or a slow beat left by one test is long over in the next
let now = 0;
beforeEach(() => { now += 1_000_000; vi.spyOn(performance, 'now').mockImplementation(() => now); });
afterEach(() => { knobs.clear(); motion.reduced = false; endSlowBeat(); resetBigPlays(); vi.unstubAllGlobals(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('the upright preset (hoops.highCamUprightPreset): ships ON since 2026-12-30 (owner: "New camera"); on, an upright phone gets a closer, lower view', () => {
  // the preset alone, on the view from the sideline it was measured on (hoops.cam2kHigh sets its own side: 0°)
  beforeEach(() => { knobs.set('hoops.cam2kHigh', 0); knobs.set('hoops.highCamUprightPreset', 0); });
  it('off: the parameters are exactly as before on every screen', () => {
    for (const a of [UPRIGHT, 0.75, 1, 16 / 9, SIDEWAYS]) expect(highCamParams(a)).toEqual(highCamParams());
  });
  it('on: an upright phone takes the preset; a phone on its side and a desktop never change; in between it blends by the shape', () => {
    knobs.set('hoops.highCamUprightPreset', 1);
    const up = highCamParams(UPRIGHT);
    expect([up.dist, up.height, up.sideDeg, up.portraitLift]).toEqual([HIGH_CAM_UPRIGHT_DIST_M, HIGH_CAM_UPRIGHT_HEIGHT_M, HIGH_CAM_UPRIGHT_SIDE_DEG, HIGH_CAM_UPRIGHT_LIFT]);
    for (const a of [1, 16 / 9, SIDEWAYS]) expect(highCamParams(a)).toEqual(highCamParams());
    const mid = 1 - 0.5 * (1 - UPRIGHT);   // half way to an upright phone
    expect(uprightShare(mid)).toBeCloseTo(0.5, 9);
    expect(highCamParams(mid).dist).toBeCloseTo((HIGH_CAM_DIST_M + HIGH_CAM_UPRIGHT_DIST_M) / 2, 9);
    expect(highCamParams(mid).height).toBeCloseTo((HIGH_CAM_HEIGHT_M + HIGH_CAM_UPRIGHT_HEIGHT_M) / 2, 9);
    expect(highCamParams(mid).sideDeg).toBeCloseTo((HIGH_CAM_SIDE_DEG + HIGH_CAM_UPRIGHT_SIDE_DEG) / 2, 9);
    expect(highCamParams(mid).portraitLift).toBeCloseTo((HIGH_CAM_PORTRAIT_LIFT + HIGH_CAM_UPRIGHT_LIFT) / 2, 9);
    // the three numbers are the panel's
    knobs.set('hoops.highCamUprightDistM', 9); knobs.set('hoops.highCamUprightHeightM', 5.5); knobs.set('hoops.highCamUprightSideDeg', 20);
    expect([highCamParams(UPRIGHT).dist, highCamParams(UPRIGHT).height, highCamParams(UPRIGHT).sideDeg]).toEqual([9, 5.5, 20]);
  });

  // the pure framing over a grid of 1v1 spots (offence and defence, the other man 1.4 m toward the rim), an upright phone, no venue box
  const COURT: CourtFrame = { rimX: 0, rimZ: -0.6, axisX: 0, axisZ: 1, side: 1 };
  const RIM: P3 = { x: 0, y: 3.05, z: -0.6 };
  const frame = () => {
    const p = highCamParams(UPRIGHT), vfov = 0.8; const hs: number[] = []; let all = 0, n = 0;
    for (let x = -6; x <= 6; x += 1.5) for (let z = 1.5; z <= 9; z += 1.5) for (const off of [true, false]) {
      const d = Math.hypot(x - RIM.x, z - RIM.z), t = { x: x + (RIM.x - x) / d * 1.4, z: z + (RIM.z - z) / d * 1.4 };
      const me = off ? { x, z } : t, foe = off ? t : { x, z };
      const must: P3[] = [{ ...me, y: 0 }, { ...me, y: 1.6 }, { ...foe, y: 0 }, { ...foe, y: 1.6 }, RIM];
      const w = highWant(COURT, p, { x: (me.x + foe.x) / 2, z: (me.z + foe.z) / 2 }, must, vfov, UPRIGHT, null);
      const pose = highPose(COURT, p, w), fv = vfov * (w.zoom ?? 1);
      const s = must.map((q) => project(pose, fv, UPRIGHT, q));
      hs.push((s[1].y - s[0].y) / 2); n++;
      if (s.every((q) => q.ahead && Math.abs(q.x) <= 1 && Math.abs(q.y) <= 1)) all++;
    }
    hs.sort((a, b) => a - b);
    return { median: hs[Math.floor(hs.length / 2)], p10: hs[Math.floor(hs.length / 10)], allOn: all / n };
  };
  it('on: the athlete is drawn at least a third larger (median and p10) with the hero, the rival and the rim all still on screen', () => {
    const before = frame();
    knobs.set('hoops.highCamUprightPreset', 1);
    const after = frame();
    expect(after.median / before.median).toBeGreaterThan(1.33);
    expect(after.p10 / before.p10).toBeGreaterThan(1.25);
    expect(before.allOn).toBe(1); expect(after.allOn).toBe(1);
  });
});

describe('the high view\'s punch (hoops.highCamPunchBoost): stronger in 1v1, never in the team view, none under reduced motion', () => {
  it('1v1: 0.25 + 0.35 = 0.6 of the follow\'s push-in; the team view and reduced motion keep 0.25; the knob at 0 is as before', () => {
    expect(HIGH_CAM_PUNCH).toBe(0.25); expect(HIGH_CAM_PUNCH_BOOST).toBe(0.35);
    expect(highPunchShare(false, false)).toBeCloseTo(0.6, 9);
    expect(highPunchShare(true, false)).toBe(HIGH_CAM_PUNCH);
    expect(highPunchShare(false, true)).toBe(HIGH_CAM_PUNCH);
    knobs.set('hoops.highCamPunchBoost', 0);
    expect(highPunchShare(false, false)).toBe(HIGH_CAM_PUNCH);
  });
});

describe('the slow beat (gameFeel): the gameplay clock slows, then comes back; the next press ends it', () => {
  it('with none running, timeScale() is exactly as before (1, and a hit-stop still freezes)', () => {
    expect(timeScale()).toBe(1); expect(slowScale()).toBe(1);
    hitStop(80); expect(timeScale()).toBe(0); now += 200; expect(timeScale()).toBe(1);
  });
  it('runs at its scale for its length, then 1; a hit-stop inside it still freezes; endSlowBeat ends it and its hook runs once', () => {
    let ended = 0;
    slowBeat(250, 0.4, () => ended++);
    expect(timeScale()).toBe(0.4);
    hitStop(60); expect(timeScale()).toBe(0); now += 100; expect(timeScale()).toBe(0.4);
    now += 200; expect(timeScale()).toBe(1); expect(ended).toBe(1);
    slowBeat(250, 0.4, () => ended++); expect(timeScale()).toBe(0.4);
    endSlowBeat(); expect(timeScale()).toBe(1); expect(ended).toBe(2);
    endSlowBeat(); expect(ended).toBe(2);
  });
  it('the harness ends it on the player\'s next input (the evidence of a press), beside the intro skip', () => {
    const src = readFileSync('lib/babylon/core/ModeHarness.ts', 'utf8');
    expect(src).toMatch(/if \(c && camDirector\.inIntro\) camDirector\.skipIntro\(\);[^\n]*\n\s*if \(c\) endSlowBeat\(\);/);
  });
});

describe('the big plays (core/bigPlay): a slow beat and a phone buzz, nothing under reduced motion', () => {
  it('the plan: on by default; one at a time (a gap); reduced motion: no beat and no buzz; the switch at 0: no beat', () => {
    const base = { reduced: false, slowOn: true, buzzOn: true, sinceLastSec: 99, slowSec: 0.25, slowScale: 0.4 };
    expect(bigPlayPlan(base)).toEqual({ slow: { ms: 250, scale: 0.4 }, buzz: true });
    expect(bigPlayPlan({ ...base, sinceLastSec: BIG_PLAY_GAP_SEC / 2 }).slow).toBeNull();
    expect(bigPlayPlan({ ...base, reduced: true })).toEqual({ slow: null, buzz: false });
    expect(bigPlayPlan({ ...base, slowOn: false }).slow).toBeNull();
    expect(bigPlayPlan({ ...base, buzzOn: false }).buzz).toBe(false);
  });
  it('phoneBuzz: vibrates where it can, runs the fallback where it cannot (iOS), and does nothing when off or reduced', () => {
    const calls: unknown[] = []; let fell = 0;
    vi.stubGlobal('navigator', { vibrate: (p: unknown) => { calls.push(p); return true; } });
    expect(phoneBuzz(BUZZ.big, () => fell++)).toBe('buzz'); expect(calls).toEqual([BUZZ.big]); expect(fell).toBe(0);
    vi.stubGlobal('navigator', {});
    expect(phoneBuzz(BUZZ.big, () => fell++)).toBe('fallback'); expect(fell).toBe(1);
    motion.reduced = true; expect(phoneBuzz(BUZZ.big, () => fell++)).toBe('off'); motion.reduced = false;
    knobs.set('hoops.bigPlayBuzz', 0); expect(phoneBuzz(BUZZ.big, () => fell++)).toBe('off'); expect(fell).toBe(1);
  });
  function fakeCtx() {
    const slows: Array<[number, number, unknown]> = []; const flashes: unknown[] = []; let animEnded = 0;
    const ctx = { scene: { metadata: null as unknown }, juice: { slowMo: (s: number, ms: number, o?: unknown) => { slows.push([s, ms, o]); return () => { animEnded++; }; }, flash: (...a: unknown[]) => { flashes.push(a); } } };
    return { ctx, slows, flashes, animEnded: () => animEnded };
  }
  it('bigPlay: the game clock and the clips slow together, as gameplay; the next press ends both; iOS gets the edge flash', () => {
    vi.stubGlobal('navigator', {});
    const r = fakeCtx();
    expect(bigPlay(r.ctx, 'poster')).toBe(true);
    expect(r.slows).toEqual([[0.4, 250, { gameplay: true }]]);
    expect(timeScale()).toBe(0.4);
    expect(r.flashes).toHaveLength(1);
    endSlowBeat();   // the press
    expect(timeScale()).toBe(1); expect(r.animEnded()).toBe(1);
    expect((r.ctx.scene.metadata as { felBigPlays: { slow: number; fallback: number; kinds: string[] } }).felBigPlays).toMatchObject({ slow: 1, fallback: 1, kinds: ['poster'] });
    expect(bigPlay(r.ctx, 'rimBlock')).toBe(false);   // inside the gap: one moment
  });
  it('reduced motion: no slow beat, no buzz, no flash; the switch at 0: no slow beat', () => {
    vi.stubGlobal('navigator', {});
    motion.reduced = true;
    const r = fakeCtx();
    expect(bigPlay(r.ctx, 'ankles')).toBe(false); expect(r.slows).toEqual([]); expect(r.flashes).toEqual([]); expect(timeScale()).toBe(1);
    motion.reduced = false; resetBigPlays(); knobs.set('hoops.bigPlaySlowMo', 0);
    const q = fakeCtx();
    expect(bigPlay(q.ctx, 'ankles')).toBe(false); expect(q.slows).toEqual([]); expect(timeScale()).toBe(1);
  });
  it('the 1v1 calls it on its posters (mine and his), the blocks at the rim and the ankle-breaker that drops him; never in online play', () => {
    const src = readFileSync('lib/babylon/modes/OneVOneMode.ts', 'utf8');
    expect(src.match(/bigPlayHere\(ctx, 'poster'\)/g)).toHaveLength(2);
    // …inside the made branch: the miss's clank and loose ball stay on `else` of `if (made)` (a made dunk that is not a poster flushes)
    expect(src).toMatch(/if \(made\) \{ dunkFlush = [^\n]*if \(kind === 'poster'\) bigPlayHere\(ctx, 'poster'\); \}[^\n]*\n\s*else \{ missClank\(ctx\);/);
    expect(src).toMatch(/if \(made\) \{ dunkFlush = [^\n]*if \(inLane\) bigPlayHere\(ctx, 'poster'\); \}[^\n]*\n\s*else/);
    expect(src.match(/bigPlayHere\(ctx, 'rimBlock'\)/g)).toHaveLength(3);
    expect(src).toMatch(/bannerFlash\(ctx, 'ANKLES!', 1100\);\s*bigPlayHere\(ctx, 'ankles'\);/);
    expect(src).toMatch(/\* slowScale\(nowMs\);/);   // the dunk flights' real-time clock slows with it
    expect(src).toMatch(/const bigPlayHere = \(ctx: ModeContext, kind: BigPlayKind\): void => \{ if \(!net\) bigPlay\(ctx, kind\); \};/);   // never online
  });
});

describe('JuiceKit.slowMo: the caller can end its own slow-mo (the big play ends with the press)', () => {
  class FakeEl { style: Record<string, string> = { cssText: '' }; children: FakeEl[] = []; appendChild(c: FakeEl): FakeEl { this.children.push(c); return c; } remove(): void {} }
  it('the returned end puts the animation clock back at once; ignoring it leaves the timer to do it, as before', () => {
    vi.useFakeTimers();
    vi.stubGlobal('document', { createElement: () => new FakeEl() });
    const scene = { animationTimeScale: 1, onBeforeRenderObservable: { add: () => ({}) }, getEngine: () => ({ getDeltaTime: () => 16, getRenderingCanvas: () => null, getRenderWidth: () => 800, getRenderHeight: () => 450 }), getTransformMatrix: () => Matrix.Identity() };
    const kit = new JuiceKit(scene as never, { position: new Vector3(), viewport: new Viewport(0, 0, 1, 1) } as never, new FakeEl() as never, () => ({ reduced: false, flash: true, shake: true, travel: true, hitStopMs: (m) => m, slowMoMs: (m) => m }));
    const end = kit.slowMo(0.4, 250, { gameplay: true });
    expect(scene.animationTimeScale).toBe(0.4);
    end(); expect(scene.animationTimeScale).toBe(1);
    vi.advanceTimersByTime(300); expect(scene.animationTimeScale).toBe(1);
    kit.slowMo(0.4, 250); expect(scene.animationTimeScale).toBe(0.4);
    vi.advanceTimersByTime(260); expect(scene.animationTimeScale).toBe(1);
  });
});

describe('the kickoff hand-over (hoops.kickoffCamClean): a press during the broadcast intro onto the 1v1 high view', () => {
  const COURT: CourtFrame = { rimX: 0, rimZ: -0.6, axisX: 0, axisZ: 1, side: 1 };
  const RIM_V = new Vector3(0, 3.05, -0.6);
  /** The game's camera class (core/lookStack: a TargetCamera), an upright phone, the crane for 0.3 s, a press, then 1 s of play. */
  function kickoff() {
    const engine = new NullEngine({ renderWidth: 390, renderHeight: 844, textureSize: 512, deterministicLockstep: false, lockstepMaxSteps: 1 });
    const scene = new Scene(engine);
    (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60;
    const cam = new TargetCamera('cam', new Vector3(0, 3, -8), scene); cam.fov = 0.8;
    const dir = new CameraDirector(scene, cam, 'hoops');
    const me = new Vector3(0, 0, 6.5), foe = new Vector3(0, 0, 5.1);
    const must = (): P3[] => [{ x: me.x, y: 0, z: me.z }, { x: me.x, y: 1.6, z: me.z }, { x: foe.x, y: 0, z: foe.z }, { x: foe.x, y: 1.6, z: foe.z }, { x: 0, y: 3.05, z: -0.6 }];
    dir.setHighView({ court: COURT, on: () => true, frame: () => ({ play: { x: (me.x + foe.x) / 2, z: (me.z + foe.z) / 2 }, must: must() }) });
    dir.snapTo(me, RIM_V);
    dir.establish('walkIn');
    const turns: number[] = [], heroOn: boolean[] = [], steps: number[] = [];
    let prevFwd: Vector3 | null = null, prevPos: Vector3 | null = null;
    for (let i = 0; i < 18 + 60; i++) {
      if (i === 18) dir.skipIntro();
      dir.update(me, Vector3.Zero(), RIM_V);
      scene.render();   // the view matrix, as a frame would (getTarget() is refreshed here, which is the whole bug)
      const fwd = cam.getDirection(new Vector3(0, 0, 1)).normalize();
      if (i >= 18) {   // from the press on (the first row is the press frame's own move)
        turns.push(prevFwd ? Math.acos(Math.min(1, Vector3.Dot(prevFwd, fwd))) * 180 / Math.PI * 60 : 0);
        steps.push(prevPos ? Vector3.Distance(prevPos, cam.position) : 0);
        const q = Vector3.Project(me.add(new Vector3(0, 0.9, 0)), Matrix.Identity(), scene.getTransformMatrix(), cam.viewport.toGlobal(390, 844));
        heroOn.push(q.x >= 0 && q.x <= 390 && q.y >= 0 && q.y <= 844 && q.z > 0 && q.z < 1);
      }
      prevFwd = fwd; prevPos = cam.position.clone();
    }
    if (process.env.CAM_IMPACT_DEBUG) console.log(JSON.stringify({ knob: knobs.get('hoops.kickoffCamClean') ?? KICKOFF_CAM_CLEAN, turns: turns.map(Math.round), steps: steps.map((x) => +x.toFixed(2)), heroOn }));
    const snaps = turns.filter((t, j) => j > 0 && t > 120 && t > 3 * Math.max(turns[j - 1], turns[j + 1] ?? 0, 1)).length;
    const cutAt = steps.findIndex((x) => x > 1.5);
    const out = { maxTurn: Math.max(...turns), snaps, heroOff: heroOn.filter((o) => !o).length, bigSteps: steps.filter((x) => x > 1.5).length, cutAt, turnsAfterCut: cutAt < 0 ? null : Math.max(0, ...turns.slice(cutAt + 1)), inIntro: dir.inIntro };
    scene.dispose(); engine.dispose();
    return out;
  }
  it('0 (before): the hand-over eases toward a stale look — the hero leaves the screen and the view snaps at its end', () => {
    knobs.set('hoops.kickoffCamClean', 0);
    const k = kickoff();
    expect(k.heroOff).toBeGreaterThan(5);
    expect(k.snaps).toBe(1);
    expect(k.maxTurn).toBeGreaterThan(1000);   // the one-frame snap (the rig measured 36° in a frame: 2 164 °/s)
  });
  it('1: the ease lands on the high view\'s real look — the hero never leaves the screen and nothing snaps (a smooth turn, no jump)', () => {
    knobs.set('hoops.kickoffCamClean', 1);
    const k = kickoff();
    expect(k.inIntro).toBe(false);
    expect(k.heroOff).toBe(0);
    expect(k.snaps).toBe(0);
    expect(k.maxTurn).toBeLessThan(600);
    expect(k.bigSteps).toBe(12);   // it is an orbit: the eye travels fast through the middle of it (no cut)
  });
  it('2 (the default): the press CUTS to the high view — one cut on the press frame, the hero on screen, and the view never turns after', () => {
    expect(KICKOFF_CAM_CLEAN).toBe(2);
    const k = kickoff();
    expect(k.inIntro).toBe(false);
    expect(k.heroOff).toBe(0);
    expect(k.bigSteps).toBe(1); expect(k.cutAt).toBe(0);
    expect(k.turnsAfterCut).toBe(0);
    expect(k.snaps).toBe(0);
  });
  it('the hand-over takes INTRO.skipSec, as before', () => { expect(INTRO.skipSec).toBe(0.35); });
});

describe('the shader warm at load (perf.hoopsShaderWarm)', () => {
  it('ships ON; asks only meshes that will draw (enabled, visible, with vertices, not disposed)', () => {
    expect(HOOPS_SHADER_WARM).toBe(1);
    const m = (o: Partial<{ en: boolean; vis: boolean; v: number; disp: boolean }>) => ({ isEnabled: () => o.en ?? true, isVisible: o.vis ?? true, getTotalVertices: () => o.v ?? 24, isDisposed: () => o.disp ?? false });
    expect(warmable(m({}))).toBe(true);
    expect(warmable(m({ en: false }))).toBe(false);
    expect(warmable(m({ vis: false }))).toBe(false);
    expect(warmable(m({ v: 0 }))).toBe(false);
    expect(warmable(m({ disp: true }))).toBe(false);
  });
  it('the 1v1 load runs it before the first HUD (inside load, after the reset)', () => {
    const src = readFileSync('lib/babylon/modes/OneVOneMode.ts', 'utf8');
    expect(src).toMatch(/resetPositions\(\);\s*\{ const w = await warmCourtShaders\(ctx\.scene\);/);
  });
});
