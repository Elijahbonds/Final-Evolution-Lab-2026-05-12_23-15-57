// The whole pipeline on synthetic takes with a known source: pick → clean → the existing retarget → keys, and how far the
// keys are from the move that was "filmed". The noise is the 2026-12-26 trial's (fixtures.ts TRIAL_NOISE), with the
// trial's faults on top: facing flips, unsure points, wild points, missed pictures, people seated behind.
import { describe, expect, it } from 'vitest';
import { REF_HIPS_Y as POSE_REF_HIPS_Y, REF_LEG_LEN } from '@/lib/babylon/anim/poseClip';
import { BODY, JUMP, film, filmJump, filmSquat, jumpPose, type SyntheticTake } from './fixtures';
import { pickAthlete } from './pick';
import { checkGuide } from './guide';
import { cleanTake, type Cleaned } from './cleanup';
import { STRAIGHT, closeSeam, steadyPoles, straightenLegs, toClip, trimOneShot, type ClipOptions, type DraftClip } from './toClip';
import { FIDELITY_GATE, REF_HIPS_Y, fidelityOfKeys } from './fidelity';

const TRIAL = { noise: 1, flipRate: 0.12, unsureRate: 0.15, outlierRate: 0.04, missRate: 0.03, bystanders: 3, seed: 21 };
const run = (s: SyntheticTake, o: ClipOptions): { c: Cleaned; clip: DraftClip } => {
  const c = cleanTake(pickAthlete(s.take).frames, s.take, s.take.frames.map((f) => f.repeat));
  return { c, clip: toClip(c, o) };
};
/** The keys' wrists and ankles against the source move's, in the reference body's metres: mean of each, and the worst. */
function recovery(s: SyntheticTake, c: Cleaned, clip: DraftClip): { hands: number; feet: number; worst: number } {
  const S = clip.retarget.scale; let eh = 0, ef = 0, n = 0, worst = 0;
  for (const k of clip.keys) {
    const P = s.truth[Math.min(s.truth.length - 1, Math.round((clip.window[0] + k.t) * c.fps))].points;
    const hip = [(P[23][0] + P[24][0]) / 2, (P[23][1] + P[24][1]) / 2], neck = [(P[11][0] + P[12][0]) / 2, (P[11][1] + P[12][1]) / 2];
    const d = Math.hypot(neck[0] - hip[0], neck[1] - hip[1]), lift = (0.05 / 0.82) * (BODY.thigh + BODY.shin);
    const pel = [hip[0] + ((neck[0] - hip[0]) / d) * lift, hip[1] + ((neck[1] - hip[1]) / d) * lift];
    // the source's frame → the body's: right = toward the camera (+Z), up = +Y, front = +X
    const want = (i: number) => [P[i][2] * S, (P[i][1] - pel[1]) * S + REF_HIPS_Y, (P[i][0] - pel[0]) * S];
    const off = (a: readonly number[] | undefined, b: number[]) => Math.hypot(a![0] - b[0], a![1] - b[1], a![2] - b[2]);
    const h = [off(k.hands?.Left, want(15)), off(k.hands?.Right, want(16))], f = [off(k.feet?.Left, want(27)), off(k.feet?.Right, want(28))];
    eh += (h[0] + h[1]) / 2; ef += (f[0] + f[1]) / 2; n++; worst = Math.max(worst, ...h, ...f);
  }
  return { hands: eh / n, feet: ef / n, worst };
}
const hips = (clip: DraftClip) => clip.keys.map((k) => k.hipsY ?? 0);

describe('footage → clip: recovery against the known source', () => {
  it('holds the pose module\'s own hip height and leg length', () => { expect(REF_HIPS_Y).toBe(POSE_REF_HIPS_Y); expect(STRAIGHT.hipsY).toBe(POSE_REF_HIPS_Y); expect(STRAIGHT.leg).toBe(REF_LEG_LEN); });

  it('an exact take comes back within a centimetre at the wrists and two at the ankles (the path itself loses almost nothing)', () => {
    const s = filmJump({ noise: 0 }), { c, clip } = run(s, { kind: 'one-shot' }), r = recovery(s, c, clip);
    // (the ankles are against the hips, and the standing-knee rule lifts the hips up to STRAIGHT.within = 1.5 cm by design)
    expect(r.hands).toBeLessThan(0.01); expect(r.feet).toBeLessThan(0.02);
    expect(r.worst).toBeLessThan(0.045);   // (one key at the landing: the filter over the keys rounds the moment the feet meet the floor)
    const rise = Math.max(...hips(clip)) - hips(clip)[0];
    expect(Math.abs(rise - (JUMP.rise + JUMP.toeOff) * clip.retarget.scale)).toBeLessThan(0.015);
    // trimmed to the move: the 0.3 s of standing either side is cut to the pad
    expect(clip.window[0]).toBeGreaterThan(0.05); expect(clip.window[0]).toBeLessThan(0.2);
    expect(trimOneShot(c)[1]).toBeLessThan((c.frames.length - 1) / c.fps);
  });

  it('a jump at the trial\'s noise: wrists within 4 cm, ankles within 5 cm, the top within 4 cm', () => {
    const s = filmJump(TRIAL), { c, clip } = run(s, { kind: 'one-shot' }), r = recovery(s, c, clip);
    expect(checkGuide(s.take, pickAthlete(s.take)).ok).toBe(true);
    expect(r.hands).toBeLessThan(0.04); expect(r.feet).toBeLessThan(0.05); expect(r.worst).toBeLessThan(0.1);
    const rise = Math.max(...hips(clip)) - hips(clip)[0];
    expect(Math.abs(rise - (JUMP.rise + JUMP.toeOff) * clip.retarget.scale)).toBeLessThan(0.04);
    const f = fidelityOfKeys(c, clip.keys, clip.window);
    expect(f.mean).toBeLessThan(0.02); expect(f.p95).toBeLessThan(0.05);
  });

  it('a squat at the trial\'s noise: the depth within 3 cm, the feet stay under the body', () => {
    const s = filmSquat(TRIAL), { c, clip } = run(s, { kind: 'one-shot' }), r = recovery(s, c, clip);
    expect(r.hands).toBeLessThan(0.04); expect(r.feet).toBeLessThan(0.05);
    expect(Math.abs(Math.min(...hips(clip)) - Math.max(...hips(clip)) + 0.32 * clip.retarget.scale)).toBeLessThan(0.03);
    const fz = clip.keys.map((k) => k.feet!.Left![2]), fy = clip.keys.map((k) => k.feet!.Left![1] + (k.hipsY ?? 0));
    // MEASURED, NOT WISHED: cleanup holds the planted ankles to a millimetre, but the keys' ankle height still wanders 6 to 7 cm
    // at this noise. The adapter refits each leg to one length along its 3D direction, and the direction's depth part is
    // the tracker's vote; the picture's part is right. The first and last 0.1 s are the worst (no neighbours to steady on).
    expect(Math.max(...fy) - Math.min(...fy)).toBeLessThan(0.08);
    const inner = fy.slice(4, -4); expect(Math.max(...inner) - Math.min(...inner)).toBeLessThan(0.07);
    expect(Math.max(...fz) - Math.min(...fz)).toBeLessThan(0.2);   // (the hips go back over planted feet: the feet's z from the hips changes, by the squat's own 0.14 m)
    expect(clip.root.every((k) => Math.abs(k.x) < 0.2)).toBe(true);
  });

  it('a screen recording of a 30-a-second clip still makes the same clip (and the guide refuses it for export)', () => {
    const a = run(filmJump({ noise: 1, seed: 9 }, 30), { kind: 'one-shot' }), s = filmJump({ noise: 1, seed: 9, repeats: true }, 30), b = run(s, { kind: 'one-shot' });
    expect(b.clip.keys.length).toBe(a.clip.keys.length);
    expect(Math.abs(Math.max(...hips(b.clip)) - Math.max(...hips(a.clip)))).toBeLessThan(0.01);
    expect(checkGuide(s.take, pickAthlete(s.take)).ok).toBe(false);
  });
});

describe('footage → clip: loop, mirror, trim', () => {
  it('three squats loop on whole repetitions, the seam closed, the last squat left alone', () => {
    const s = filmSquat(TRIAL, 60, 3), { c, clip } = run(s, { kind: 'loop' });
    const n = clip.keys.length, first = clip.keys[0], last = clip.keys[n - 1];
    expect(clip.duration).toBeGreaterThan(1.8);
    expect(last.hands).toEqual(first.hands); expect(last.feet).toEqual(first.feet); expect(last.hipsY).toBe(first.hipsY);
    // (mocapRetarget's own closeLoop flattened a fifth of the clip: this check read 18% at the worst twentieth)
    const f = fidelityOfKeys(c, clip.keys, clip.window);
    expect(f.p95).toBeLessThan(0.05);
    expect(Math.round(clip.duration / 2)).toBeGreaterThanOrEqual(1);
    expect(Math.abs(clip.duration / 2 - Math.round(clip.duration / 2))).toBeLessThan(0.12);   // whole 2 s repetitions
  });
  it('a take that never comes back to its start cannot be a loop', () => {
    const away = (t: number) => { const p = jumpPose(0); return { ...p, hipX: 1.2 * t, lean: 0.3 * t, armL: [1.5 * t, 0.2] as [number, number], ankle: { L: [1.2 * t, BODY.ankle] as [number, number], R: [1.2 * t, BODY.ankle] as [number, number] } }; };
    const s = film('away', away, 1.5, 60, { noise: 1, seed: 4 });
    expect(() => run(s, { kind: 'loop' })).toThrow(/does not repeat/);
  });
  it('mirror: the left does what the right did, and the root travels the other way', () => {
    const lop = (t: number) => { const p = jumpPose(t); return { ...p, hipX: 0.3 * t, armR: [2.2, 0.2] as [number, number], ankle: { L: [0.3 * t + p.ankle.L[0], p.ankle.L[1]] as [number, number], R: [0.3 * t + p.ankle.R[0], p.ankle.R[1]] as [number, number] } }; };
    const s = film('one arm up', lop, 1.5, 60, { noise: 0 });
    const a = run(s, { kind: 'one-shot', from: 0, to: 1.5 }).clip, b = run(s, { kind: 'one-shot', from: 0, to: 1.5, mirror: true }).clip;
    const k = Math.floor(a.keys.length / 2);
    expect(a.keys[k].hands!.Right![1]).toBeGreaterThan(1.5);          // the raised arm
    expect(b.keys[k].hands!.Left![1]).toBeCloseTo(a.keys[k].hands!.Right![1], 2);
    expect(b.keys[k].hands!.Left![0]).toBeCloseTo(-a.keys[k].hands!.Right![0], 2);
    expect(b.mirrored).toBe(true);
    expect(a.root[a.root.length - 1].x).toBeGreaterThan(0.35);
    expect(b.root[b.root.length - 1].x).toBeCloseTo(-a.root[a.root.length - 1].x, 3);
  });
  it('closeSeam blends only its own stretch', () => {
    const keys = Array.from({ length: 31 }, (_, i) => ({ t: i / 30, hipsY: i / 100, hands: { Left: [0, 1 + i / 100, 0] as [number, number, number] } }));
    const out = closeSeam(keys, 0.15);
    expect(out[30].hipsY).toBe(0); expect(out[30].hands!.Left).toEqual([0, 1, 0]);
    expect(out[25]).toBe(keys[25]);
    expect(out[28].hipsY!).toBeLessThan(keys[28].hipsY!);
  });
});

describe('footage → clip: what is done beside the existing retarget', () => {
  it('a leg a centimetre short of straight is straight, the foot where it was over the floor; a crouch is left a crouch', () => {
    const stand = { t: 0, hipsY: 0, feet: { Left: [-0.1, 0.1, 0] as [number, number, number], Right: [0.1, 0.1, 0] as [number, number, number] } };
    const [a] = straightenLegs([stand]);
    expect(a.hipsY! + a.feet!.Left![1]).toBeCloseTo(0.1, 3);        // the foot's height over the floor is unchanged
    expect(a.hipsY!).toBeGreaterThan(0.005);
    const crouch = { t: 0, hipsY: -0.3, feet: { Left: [-0.1, 0.4, 0] as [number, number, number], Right: [0.1, 0.4, 0] as [number, number, number] } };
    const [b] = straightenLegs([crouch]);
    expect(b.hipsY! - crouch.hipsY).toBeLessThanOrEqual(STRAIGHT.within / 0.5 + 1e-9);
    expect(b.hipsY! + b.feet!.Left![1]).toBeCloseTo(0.1, 3);
    // one leg lifted, one standing straight: nothing to take up
    const one = { t: 0, hipsY: 0, feet: { Left: [-0.1, 0.092, 0] as [number, number, number], Right: [0.1, 0.4, 0.2] as [number, number, number] } };
    expect(straightenLegs([one])[0]).toBe(one);
  });
  it('a straight arm\'s elbow direction is taken from where the arm was bent', () => {
    const keys = Array.from({ length: 21 }, (_, i) => ({ t: i / 30, poles: { Left: (i % 2 ? [1, 0, 0] : [-1, 0, 0]) as [number, number, number], Right: [0, 0, -1] as [number, number, number] } }));
    keys[10].poles.Left = [0, 0, -1];
    const bend = keys.map((_, i) => (i === 10 ? 1 : 0.01));
    const out = steadyPoles(keys, { Left: bend, Right: bend });
    for (const i of [8, 9, 10, 11, 12]) expect(out[i].poles!.Left![2]).toBeLessThan(-0.9);
    expect(out[10].poles!.Right).toEqual([0, 0, -1]);
  });
});

describe('footage → clip: fidelity', () => {
  it('reads a clip that left the move, and says where', () => {
    const s = filmJump({ noise: 1, seed: 3 }), { c, clip } = run(s, { kind: 'one-shot' });
    const good = fidelityOfKeys(c, clip.keys, clip.window);
    expect(good.mean).toBeLessThan(FIDELITY_GATE.mean / 3);
    const bent = clip.keys.map((k) => ({ ...k, hands: { ...k.hands, Right: [k.hands!.Right![0], k.hands!.Right![1] - 0.6, k.hands!.Right![2] + 0.3] as [number, number, number] } }));
    const bad = fidelityOfKeys(c, bent, clip.window);
    expect(bad.p95).toBeGreaterThan(FIDELITY_GATE.p95);
    expect(bad.worst.joint).toBe('RightHand');
    expect(bad.perJoint.RightHand).toBeGreaterThan(5 * bad.perJoint.LeftFoot);
  });
  it('a mirrored clip is compared with the take\'s other side', () => {
    const lop = (t: number) => ({ ...jumpPose(t), armR: [2.2, 0.2] as [number, number] });
    const s = film('one arm up', lop, 1.5, 60, { noise: 1, seed: 6 }), { c, clip } = run(s, { kind: 'one-shot', from: 0, to: 1.5, mirror: true });
    expect(fidelityOfKeys(c, clip.keys, clip.window, true).mean).toBeLessThan(0.02);
    expect(fidelityOfKeys(c, clip.keys, clip.window, false).mean).toBeGreaterThan(0.04);
  });
});
