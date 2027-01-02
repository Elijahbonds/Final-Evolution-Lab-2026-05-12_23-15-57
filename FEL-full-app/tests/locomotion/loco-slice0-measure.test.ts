// LOCOMOTION SLICE 0 (measure-only): the bench's switch, its measures, and the locks. New file; no existing test is touched.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  IN_SCOPE_MODES, SCRIPT, SLICE0_FLAG, analyse, pops, quatStepDeg, slice0MeasureOn, stances, transitions,
  type Frame, type Phase,
} from '../../scripts/probes/locomotion/loco-bench.mts';

const ROOT = join(__dirname, '..', '..');
const benchSrc = readFileSync(join(ROOT, 'scripts/probes/locomotion/loco-bench.mts'), 'utf8');

type P = { x: number; y: number; z: number };
const q = (deg: number): [number, number, number, number] => { const h = (deg * Math.PI) / 360; return [0, Math.sin(h), 0, Math.cos(h)]; };
function frame(i: number, fps: number, over: Partial<Frame> = {}): Frame {
  const z = (p: P): P => p;
  return {
    t: i / fps, phase: 'run', kind: 'gait', root: z({ x: 0, y: 0, z: i * 0.1 }), yaw: 0, roll: 0, speed: 6,
    lAnkle: { x: 0.1, y: 0.1, z: 0 }, rAnkle: { x: -0.1, y: 0.4, z: 0 }, lToe: { x: 0.1, y: 0.03, z: 0.1 }, rToe: { x: -0.1, y: 0.3, z: 0.1 },
    clip: 'freerun_run', clipRate: 1, fadeSec: 0.15, bones: { LeftLeg: q(0) }, ...over,
  };
}

describe('LOCO-S0-1: the bench switch is default OFF', () => {
  it('is off when unset, empty, "0" or anything but "1"', () => {
    expect(SLICE0_FLAG).toBe('FEL_LOCO_SLICE0_MEASURE');
    for (const v of [undefined, '', '0', 'true', 'on', 'yes']) expect(slice0MeasureOn({ [SLICE0_FLAG]: v })).toBe(false);
    expect(slice0MeasureOn({ [SLICE0_FLAG]: '1' })).toBe(true);
  });
  it('no production module imports the bench', () => {
    const { execSync } = require('node:child_process') as typeof import('node:child_process');
    const hits = execSync("grep -rl 'probes/locomotion/loco-bench' lib app components hooks || true", { cwd: ROOT }).toString().trim();
    expect(hits).toBe('');
  });
});

describe('LOCO-S0-2: the fixed script covers what Slice 0 asks for', () => {
  it('stand 3 s, walk, jog, run, sprint, release to stop, 90° and 180° turns at rest and at run', () => {
    const names = SCRIPT.map((p: Phase) => p.name);
    expect(SCRIPT[0]).toMatchObject({ name: 'stand', sec: 3, mag: 0 });
    for (const n of ['walk', 'jog', 'run', 'sprint', 'release_stop', 'turn90_rest', 'turn180_rest', 'turn90_run', 'turn180_run']) expect(names).toContain(n);
    const order = ['walk', 'jog', 'run', 'sprint', 'release_stop'].map((n) => names.indexOf(n));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  it('measures the six in-scope modes and no dunk, dunk duel, karate or arena mode', () => {
    expect([...IN_SCOPE_MODES].sort()).toEqual(['adventure', 'city', 'coast_zone', 'onevone', 'threevthree', 'venice_hub']);
  });
});

describe('LOCO-S0-3: foot slide per stance', () => {
  it('a planted left foot that creeps 3 cm during its stance reads 3 cm', () => {
    const fps = 60;
    const fr: Frame[] = [];
    for (let i = 0; i < 30; i++) {
      const stance = i >= 5 && i < 20;
      const creep = stance ? Math.min(i - 5, 14) * (0.03 / 14) : 0;
      fr.push(frame(i, fps, {
        lAnkle: { x: 0.1, y: stance ? 0.1 : 0.35, z: creep },
        rAnkle: { x: -0.1, y: stance ? 0.4 : 0.1, z: 0 },
      }));
    }
    const st = stances(fr, fps).filter((s) => s.foot === 'L');
    expect(st.length).toBe(1);
    expect(st[0].slideCm).toBeCloseTo(3, 1);
  });
});

describe('LOCO-S0-4: the pop detector at 30 and 60 fps', () => {
  for (const fps of [60, 30]) {
    it(`${fps} fps: a 25° one-frame jump between slow frames is a pop; a steady 4°/frame turn is not`, () => {
      const jump: Frame[] = [];
      let ang = 0;
      for (let i = 0; i < 20; i++) { if (i === 10) ang += 25; else ang += 1; jump.push(frame(i, fps, { bones: { LeftLeg: q(ang) } })); }
      const p = pops(jump, fps);
      expect(p.length).toBe(1);
      expect(p[0].bone).toBe('LeftLeg');
      const steady: Frame[] = [];
      for (let i = 0; i < 20; i++) steady.push(frame(i, fps, { bones: { LeftLeg: q(i * 4) } }));
      expect(pops(steady, fps)).toEqual([]);
    });
  }
  it('quaternion step is the rotation angle in degrees', () => {
    expect(quatStepDeg(q(0), q(45))).toBeCloseTo(45, 6);
    expect(quatStepDeg(q(10), q(-10))).toBeCloseTo(20, 6);
  });
});

describe('LOCO-S0-5: yaw, roll, transitions and blend durations', () => {
  it('reports the peak yaw per frame of a rest turn and the fades asked for at clip changes', () => {
    const fps = 60;
    const fr: Frame[] = [];
    for (let i = 0; i < 10; i++) fr.push(frame(i, fps, { phase: 'turn180_rest', kind: 'turn_rest', yaw: i < 5 ? 0 : Math.PI, clip: i < 3 ? 'bball_idle_stand' : 'walk', fadeSec: i < 3 ? 0.2 : 0.15 }));
    const r = analyse('venice_hub', fps, fr);
    expect(r.peakYawRestTurnDegPerFrame).toBeCloseTo(180, 3);
    expect(transitions(fr).map((t) => t.fadeSec)).toEqual([0.15]);
    expect(r.peakRollDeg).toBe(0);
  });
});

describe('LOCO-S0-6: locks', () => {
  it('the bench imports no dunk, dunk duel, karate endless or locked world file', () => {
    const imports = [...benchSrc.matchAll(/from\s+'([^']+)'|import\('([^']+)'\)/g)].map((m) => m[1] ?? m[2]);
    expect(imports.length).toBeGreaterThan(5);
    for (const i of imports) expect(i, i).not.toMatch(/dunk|Dunk|KarateEndless|veniceBoardwalk|veniceSurroundVisibility|courtLocations|courtPhysical|courtDims|HoopJuice|RimPhysics|RimPlay|NetExit|contactShadow|ScuffFx|audio/i);
  });
  it('the bench writes no file and names no dunk mode', () => {
    expect(benchSrc).not.toMatch(/writeFileSync|createWriteStream/);
    expect(benchSrc).not.toMatch(/'dunk'|'dunkduel'/);
  });
});
