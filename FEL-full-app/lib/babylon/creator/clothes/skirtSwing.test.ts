// The tailored skirt's solver (skirtSwing.ts): it rests, it does not care about the frame rate, cloth keeps its length, the body
// keeps it out, and nothing a game can throw at it (a pause, a teleport, a bad clock) makes a number that is not a number.
import { describe, expect, it } from 'vitest';
import { createSwing, stepSwing, turnBetween, SWING_FEEL, SWING_MAX_DT, SWING_SIM_FRAME_PATH, SWING_STEP, type SwingChainDef, type SwingSim } from './skirtSwing';

/** A skirt like the coat's: 13 chains round the hips (two side panels of 5, a back panel of 3), a pin and three points each. */
function skirt(): SwingChainDef[] {
  const out: SwingChainDef[] = [];
  const add = (panel: string, a0: number, a1: number, n: number): void => {
    for (let k = 0; k < n; k++) {
      const a = ((a0 + ((a1 - a0) * k) / (n - 1)) * Math.PI) / 180, at = (y: number, r: number): number[] => [r * Math.cos(a), y, r * Math.sin(a)];
      out.push({ panel, anchor: at(0.95, 0.17), points: [at(0.84, 0.19), at(0.73, 0.21), at(0.58, 0.24)] });
    }
  };
  add('l', -61, 75, 5); add('r', 105, 241, 5); add('b', 243, 297, 3);
  return out;
}
const CAPS = 3;
interface Scene { sim: SwingSim; pins: Float32Array; shape: Float32Array; caps: Float32Array; defs: SwingChainDef[] }
function scene(): Scene {
  const defs = skirt(), sim = createSwing(defs, CAPS);
  return { sim, defs, pins: new Float32Array(defs.length * 3), shape: new Float32Array(sim.n * 3), caps: new Float32Array(CAPS * 7) };
}
/** The body at time t: the hips sway and turn, the left knee lifts through the front of the left panel (a run). `move` 0 = standing. */
function pose(s: Scene, t: number, move: number, shift = 0): void {
  const sway = 0.05 * move * Math.sin(t * 9), yaw = 0.25 * move * Math.sin(t * 4.5), bob = 0.03 * move * Math.sin(t * 18), c = Math.cos(yaw), sn = Math.sin(yaw);
  const put = (p: readonly number[], out: Float32Array, o: number): void => { out[o] = p[0] * c + p[2] * sn + sway + shift; out[o + 1] = p[1] + bob; out[o + 2] = -p[0] * sn + p[2] * c; };
  let i = 0;
  s.defs.forEach((d, ci) => { put(d.anchor, s.pins, ci * 3); for (const p of d.points) { put(p, s.shape, i * 3); i++; } });
  const lift = move * Math.max(0, Math.sin(t * 9));
  const cap = (k: number, a: number[], b: number[], r: number): void => { put(a, s.caps, k * 7); put(b, s.caps, k * 7 + 3); s.caps[k * 7 + 6] = r; };
  cap(0, [0.09, 0.9, 0], [0.09, 0.9 - 0.42 * Math.cos(lift * 1.1), 0.42 * Math.sin(lift * 1.1)], 0.085);   // left thigh, swinging forward
  cap(1, [-0.09, 0.9, 0], [-0.09, 0.48, 0], 0.085);
  cap(2, [0.05, 0.92, 0], [-0.05, 0.92, 0], 0.13);
}
function play(fps: number, seconds: number, move: number): Scene {
  const s = scene(); pose(s, 0, move); stepSwing(s.sim, 1 / fps, s.pins, s.shape, s.caps);
  const n = Math.round(seconds * fps);
  for (let f = 1; f <= n; f++) { pose(s, f / fps, move); stepSwing(s.sim, 1 / fps, s.pins, s.shape, s.caps); }
  return s;
}
const gap = (a: Float32Array, b: Float32Array): number => { let m = 0; for (let i = 0; i < a.length; i += 3) m = Math.max(m, Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2])); return m; };
const fastest = (s: SwingSim): number => { let m = 0; for (let i = 0; i < s.vel.length; i += 3) m = Math.max(m, Math.hypot(s.vel[i], s.vel[i + 1], s.vel[i + 2])); return m; };
/** The worst stretch of any link from its tailored length (a share). */
function stretch(s: Scene): number {
  let worst = 0;
  for (let p = 0; p < s.sim.n; p++) {
    const q = s.sim.parent[p], c = s.sim.chainOf[p] * 3, o = p * 3;
    const A = q < 0 ? [s.pins[c], s.pins[c + 1], s.pins[c + 2]] : [s.sim.pos[q * 3], s.sim.pos[q * 3 + 1], s.sim.pos[q * 3 + 2]];
    const S = q < 0 ? A : [s.shape[q * 3], s.shape[q * 3 + 1], s.shape[q * 3 + 2]];
    const len = Math.hypot(s.shape[o] - S[0], s.shape[o + 1] - S[1], s.shape[o + 2] - S[2]), d = Math.hypot(s.sim.pos[o] - A[0], s.sim.pos[o + 1] - A[1], s.sim.pos[o + 2] - A[2]);
    worst = Math.max(worst, Math.abs(d - len) / len);
  }
  return worst;
}
const finite = (s: SwingSim): boolean => s.pos.every(Number.isFinite) && s.vel.every(Number.isFinite);

describe('the tailored skirt solver', () => {
  it('rests: standing still it settles near its tailored shape and stays there', () => {
    const a = play(60, 3, 0), at3 = Float32Array.from(a.sim.pos);
    expect(fastest(a.sim)).toBeLessThan(0.01);                    // under 1 cm/s after 3 s
    expect(gap(a.sim.pos, a.shape)).toBeLessThan(0.03);           // gravity may sag it, by under 3 cm
    for (let f = 0; f < 600; f++) stepSwing(a.sim, 1 / 60, a.pins, a.shape, a.caps);
    expect(gap(a.sim.pos, at3)).toBeLessThan(0.002);              // and ten seconds later it has not crept
    expect(a.sim.resets).toBe(1);                                 // (the first frame only)
  });
  it('does not care about the frame rate: 30, 60 and 120 fps hang within 2 cm of each other through a run', () => {
    for (const seconds of [0.7, 1.3, 2.0]) {
      const a = play(30, seconds, 1), b = play(60, seconds, 1), c = play(120, seconds, 1);
      expect(gap(a.sim.pos, b.sim.pos), `30 vs 60 at ${seconds}s`).toBeLessThan(0.02);
      expect(gap(c.sim.pos, b.sim.pos), `120 vs 60 at ${seconds}s`).toBeLessThan(0.02);
    }
  });
  it('a frame is cut into steps of 1/120 s, and a long frame is cut to the cap', () => {
    const s = scene(); pose(s, 0, 0); stepSwing(s.sim, 0.016, s.pins, s.shape, s.caps);
    expect(stepSwing(s.sim, 1 / 120, s.pins, s.shape, s.caps)).toBe(1);
    expect(stepSwing(s.sim, 1 / 60, s.pins, s.shape, s.caps)).toBe(2);
    expect(stepSwing(s.sim, 1 / 30, s.pins, s.shape, s.caps)).toBe(4);
    expect(stepSwing(s.sim, 0.0171, s.pins, s.shape, s.caps)).toBe(2);               // a frame a little long is still two steps, each a little longer
    expect(stepSwing(s.sim, 0.2, s.pins, s.shape, s.caps)).toBe(Math.round(SWING_MAX_DT / SWING_STEP));
  });
  it('cloth keeps its length: no link is stretched or squeezed by more than 8% in a run (measured 6.6% at 30 fps, with the thigh swung through the panel)', () => {
    for (const fps of [30, 60, 120]) {
      const s = scene(); let worst = 0;
      pose(s, 0, 1); stepSwing(s.sim, 1 / fps, s.pins, s.shape, s.caps);
      for (let f = 1; f <= fps * 2; f++) { pose(s, f / fps, 1); stepSwing(s.sim, 1 / fps, s.pins, s.shape, s.caps); worst = Math.max(worst, stretch(s)); }
      expect(worst, `${fps} fps`).toBeLessThan(0.08);
    }
  });
  it('the body keeps the cloth out: no point ends a frame inside a capsule, and the lifted knee carries the front of the panel OUT (never in between the legs)', () => {
    let inward = 0;
    const s = scene(); let deepest = 0, lifted = 0;
    pose(s, 0, 1); stepSwing(s.sim, 1 / 60, s.pins, s.shape, s.caps);
    for (let f = 1; f <= 120; f++) {
      pose(s, f / 60, 1); stepSwing(s.sim, 1 / 60, s.pins, s.shape, s.caps);
      for (let k = 0; k < CAPS; k++) for (let p = 0; p < s.sim.n; p++) {
        const o = k * 7, a = [s.caps[o], s.caps[o + 1], s.caps[o + 2]], b = [s.caps[o + 3] - a[0], s.caps[o + 4] - a[1], s.caps[o + 5] - a[2]];
        const v = [s.sim.pos[p * 3] - a[0], s.sim.pos[p * 3 + 1] - a[1], s.sim.pos[p * 3 + 2] - a[2]], bb = b[0] * b[0] + b[1] * b[1] + b[2] * b[2];
        const t = Math.min(1, Math.max(0, (v[0] * b[0] + v[1] * b[1] + v[2] * b[2]) / bb));
        deepest = Math.max(deepest, s.caps[o + 6] - Math.hypot(v[0] - b[0] * t, v[1] - b[1] * t, v[2] - b[2] * t));
      }
      for (let p = 0; p < s.sim.n; p++) lifted = Math.max(lifted, Math.hypot(s.sim.pos[p * 3] - s.shape[p * 3], s.sim.pos[p * 3 + 1] - s.shape[p * 3 + 1], s.sim.pos[p * 3 + 2] - s.shape[p * 3 + 2]));
    }
    // the front edge of the left panel (its last chain, x 0.044 to 0.062) hangs INSIDE the thigh's line (x 0.09). The body stands still
    // and the thigh lifts: the edge is carried forward and outward. The nearest way out of the thigh would send it to the middle.
    const t = scene(); pose(t, 0, 0);
    for (let f = 0; f < 60; f++) {
      const lift = Math.min(1, f / 30) * 1.1; t.caps.set([0.09, 0.9, 0, 0.09, 0.9 - 0.42 * Math.cos(lift), 0.42 * Math.sin(lift), 0.085], 0);
      stepSwing(t.sim, 1 / 60, t.pins, t.shape, t.caps);
      for (const p of [12, 13, 14]) inward = Math.max(inward, t.shape[p * 3] - t.sim.pos[p * 3]);
    }
    expect(inward).toBeLessThan(0.003);
    expect(t.sim.pos[14 * 3 + 2] - t.shape[14 * 3 + 2]).toBeGreaterThan(0.1);        // the hem end went forward with the knee
    expect(deepest).toBeLessThan(0.006);                          // (a later pass may nudge a point back in by a few mm; the pad is 8 mm)
    expect(lifted).toBeGreaterThan(0.03);                         // the knee carried the panel out of its way
  });
  it('a pause, a teleport or a broken clock puts it back at rest: never a number that is not one', () => {
    const s = play(60, 1, 1), r0 = s.sim.resets;
    pose(s, 1, 1, 40); stepSwing(s.sim, 1 / 60, s.pins, s.shape, s.caps);            // 40 m away in one frame
    expect(s.sim.resets).toBe(r0 + 1); expect(gap(s.sim.pos, s.shape)).toBe(0); expect(fastest(s.sim)).toBe(0);
    stepSwing(s.sim, 3, s.pins, s.shape, s.caps);                                    // the tab was hidden for 3 s
    expect(s.sim.resets).toBe(r0 + 2);
    for (const dt of [NaN, -1, Infinity, 0, 1e-9]) { stepSwing(s.sim, dt, s.pins, s.shape, s.caps); expect(finite(s.sim), String(dt)).toBe(true); }
    s.pins[0] = NaN; stepSwing(s.sim, 1 / 60, s.pins, s.shape, s.caps); expect(s.sim.resets).toBeGreaterThan(r0 + 2);
    pose(s, 1, 1, 40); s.shape[4] = NaN; stepSwing(s.sim, 1 / 60, s.pins, s.shape, s.caps); stepSwing(s.sim, 1 / 60, s.pins, s.shape, s.caps);
    pose(s, 1, 1, 40); stepSwing(s.sim, 1 / 60, s.pins, s.shape, s.caps); stepSwing(s.sim, 1 / 60, s.pins, s.shape, s.caps);
    expect(finite(s.sim)).toBe(true);
    // a violent second: the hips thrown 30 cm side to side every frame
    for (let f = 0; f < 60; f++) { pose(s, f / 60, 1, 40 + (f % 2) * 0.3); stepSwing(s.sim, 1 / 60, s.pins, s.shape, s.caps); }
    expect(finite(s.sim)).toBe(true); expect(gap(s.sim.pos, s.shape)).toBeLessThan(0.6);
  });
  it('the turn between two directions takes the one onto the other, and leaves a folded-back link alone', () => {
    const R = new Float32Array(9), on = (v: number[]): number[] => [v[0] * R[0] + v[1] * R[3] + v[2] * R[6], v[0] * R[1] + v[1] * R[4] + v[2] * R[7], v[0] * R[2] + v[1] * R[5] + v[2] * R[8]];
    turnBetween(0, -2, 0, 0.3, -0.8, 0.5, R);
    const got = on([0, -1, 0]), l = Math.hypot(0.3, 0.8, 0.5);
    expect(got[0]).toBeCloseTo(0.3 / l, 5); expect(got[1]).toBeCloseTo(-0.8 / l, 5); expect(got[2]).toBeCloseTo(0.5 / l, 5);
    expect(Math.hypot(...on([1, 2, 3]))).toBeCloseTo(Math.hypot(1, 2, 3), 5);         // a turn: no stretch
    turnBetween(0, -1, 0, 0, 1, 0, R); expect([...R]).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    turnBetween(0, 0, 0, 0, 1, 0, R); expect([...R]).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  });
  it('the frame path allocates nothing', () => {
    for (const f of SWING_SIM_FRAME_PATH) expect(f.toString()).not.toMatch(/\bnew\s|\[\s*\]|\.map\(|\.slice\(|\.\.\./);
    expect(SWING_FEEL.shape.length).toBe(3);
  });
});
