import { describe, expect, it } from 'vitest';
import { BODY, JUMP, SIDE_CAMERA, film, filmJump, filmSquat, jumpFlightS, jumpPose, type SyntheticTake } from './fixtures';
import { pickAthlete } from './pick';
import { CONTACT, cleanTake, dropRepeats, leanOf, savitzkyGolay, toColumns, repairSwaps, type Cleaned } from './cleanup';

const clean = (s: SyntheticTake): Cleaned => cleanTake(pickAthlete(s.take).frames, s.take, s.take.frames.map((f) => f.repeat));
/** The cleaned picture points against the truth: the RMS distance over the given points, as a share of the body's size. */
const pictureError = (s: SyntheticTake, c: Cleaned, points: number[]): number => {
  let sum = 0, n = 0;
  c.frames.forEach((f, k) => { for (const i of points) { sum += (f.image[i].x * c.width - s.truth[k].px[i][0]) ** 2 + (f.image[i].y * c.height - s.truth[k].px[i][1]) ** 2; n++; } });
  return Math.sqrt(sum / n) / s.bodySizePx;
};
const rawError = (s: SyntheticTake, points: number[]): number => {
  const p = pickAthlete(s.take).frames.filter((_, k) => !s.take.frames[k].repeat); let sum = 0, n = 0;
  p.forEach((f, k) => { if (!f.present) return; for (const i of points) { sum += (f.image[i].x * s.take.width - s.truth[k].px[i][0]) ** 2 + (f.image[i].y * s.take.height - s.truth[k].px[i][1]) ** 2; n++; } });
  return Math.sqrt(sum / n) / s.bodySizePx;
};
const LIMBS = [13, 14, 15, 16, 25, 26, 27, 28];

describe('footage cleanup: the steps', () => {
  it('drops a screen recording\'s doubled pictures and reads the true rate', () => {
    const s = filmJump({ repeats: true }, 30);
    const d = dropRepeats(pickAthlete(s.take).frames, s.take.frames.map((f) => f.repeat));
    expect(d.dropped).toBe(s.truth.length);
    expect(d.frames).toHaveLength(s.truth.length);
    expect(d.fps).toBeCloseTo(30, 0);
  });
  it('Savitzky–Golay follows a parabola exactly: a jump\'s top is not flattened', () => {
    const para = Array.from({ length: 41 }, (_, k) => 0.5 - 4.9 * ((k - 20) / 60) ** 2);
    for (const w of [5, 7]) expect(Math.max(...savitzkyGolay(para, w))).toBeCloseTo(0.5, 9);
    // a moving average over the same pictures does flatten it (the control)
    const avg = para.map((_, k) => (k < 3 || k > 37 ? para[k] : para.slice(k - 3, k + 4).reduce((a, b) => a + b, 0) / 7));
    expect(0.5 - Math.max(...avg)).toBeGreaterThan(0.004);
  });
  it('trades back legs that swapped for a picture', () => {
    // (a jump's legs sit together in the picture; a stride apart is where a swap shows and matters)
    const stride = (t: number) => { const p = jumpPose(t); return { ...p, ankle: { L: [-0.3, p.ankle.L[1]] as [number, number], R: [0.3, p.ankle.R[1]] as [number, number] } }; };
    const s = film('stride jump', stride, 2, 60, { swapRate: 0.08, seed: 11, noise: 1 });
    const d = dropRepeats(pickAthlete(s.take).frames);
    const c = toColumns(d.frames, s.take.width, s.take.height, d.fps);
    const before = c.x[27].filter((x, k) => Math.abs(x - s.truth[k].px[27][0]) > 60).length;
    expect(before).toBeGreaterThan(3);
    expect(repairSwaps(c)).toBeGreaterThanOrEqual(before);
    expect(c.x[27].filter((x, k) => Math.abs(x - s.truth[k].px[27][0]) > 60)).toHaveLength(0);
  });
  it('a lean that flips while the bone is not flat is voted out', () => {
    const mag = new Array(60).fill(0.3), raw = mag.map((_, k) => (k % 7 === 3 ? -0.2 : 0.25));
    const { sign, repaired } = leanOf(mag, raw, 0.4);
    expect(sign.every((s) => s === 1)).toBe(true);
    expect(repaired).toBe(raw.filter((r) => r < 0).length);
    // …and a real change of lean, through flat, is kept
    const mag2 = Array.from({ length: 60 }, (_, k) => Math.abs(k - 30) / 100), raw2 = mag2.map((_, k) => (k < 30 ? 0.2 : -0.2));
    const r2 = leanOf(mag2, raw2, 0.4);
    expect(r2.sign[5]).toBe(1); expect(r2.sign[55]).toBe(-1);
  });
});

describe('footage cleanup: a whole take at the trial\'s noise', () => {
  const spoil = { noise: 1, flipRate: 0.12, unsureRate: 0.15, outlierRate: 0.04, missRate: 0.03, bystanders: 3, seed: 21 };
  it('the squat: cleaner than the tracker gave it, bones of one length, feet held', () => {
    const s = filmSquat(spoil), c = clean(s);
    expect(c.report.pictures).toBe(s.truth.length);
    expect(pictureError(s, c, LIMBS)).toBeLessThan(0.012);
    expect(pictureError(s, c, LIMBS)).toBeLessThan(0.6 * rawError(s, LIMBS));
    expect(c.report.outliersRejected).toBeGreaterThan(0);
    expect(c.report.leanFlipsRepaired).toBeGreaterThan(0);
    // the far (left) side is away from the camera on every picture, whatever the tracker flipped
    expect(c.frames.every((f) => f.world![23].z > 0 && f.world![24].z < 0)).toBe(true);
    // each bone keeps its length (the tracker's own 3D thigh varied 9 to 25% in the trial)
    const thigh = c.frames.map((f) => Math.hypot(f.world![25].x - f.world![23].x, f.world![25].y - f.world![23].y, f.world![25].z - f.world![23].z));
    const mean = thigh.reduce((a, b) => a + b, 0) / thigh.length, cv = Math.sqrt(thigh.reduce((a, b) => a + (b - mean) ** 2, 0) / thigh.length) / mean;
    expect(cv).toBeLessThan(0.05);
    expect(mean).toBeGreaterThan(BODY.thigh * 0.93); expect(mean).toBeLessThan(BODY.thigh * 1.07);
    // both feet are down for the whole take and do not move in the picture
    expect(c.contacts.Left.filter(Boolean).length / c.frames.length).toBeGreaterThan(0.97);
    const ax = c.frames.slice(6, -6).map((f) => f.image[28].x * c.width);
    expect(Math.max(...ax) - Math.min(...ax)).toBeLessThan(0.5);
    expect(c.report.flightS).toBe(0);
  });
  it('the jump: the top is kept, the feet leave and land when they did', () => {
    const s = filmJump(spoil), c = clean(s);
    const standing = (BODY.ankle + 0.855), trueTop = standing + JUMP.toeOff + JUMP.rise;
    const top = Math.max(...c.root.y), stand = c.root.y[2];
    // the hips' rise over standing, in metres, within 2 cm (the retarget's flight comes from this picture)
    expect(Math.abs(top - stand - (trueTop - standing))).toBeLessThan(0.02);
    expect(Math.abs(c.report.flightS - jumpFlightS())).toBeLessThan(0.07);
    const air = c.contacts.Left.map((l, k) => !l && !c.contacts.Right[k]);
    const t0 = JUMP.stand + JUMP.dip + JUMP.push, mid = Math.round((t0 + jumpFlightS() / 2) * c.fps);
    expect(air[mid]).toBe(true); expect(air[3]).toBe(false); expect(air[c.frames.length - 4]).toBe(false);
    expect(pictureError(s, c, LIMBS)).toBeLessThan(0.016);
    expect(c.root.x.every((x) => Math.abs(x) < 0.03)).toBe(true);
  });
  it('the root travels in the picture\'s plane: a body carried across reads its metres', () => {
    const glide = (t: number) => { const p = jumpPose(0); return { ...p, hipX: 1.2 * t, ankle: { L: [1.2 * t, BODY.ankle] as [number, number], R: [1.2 * t, BODY.ankle] as [number, number] } }; };
    const s = film('glide', glide, 1.5, 60, { noise: 1, seed: 4 }), c = clean(s);
    // metres come from the body's own size in the picture, which is good to about 5% (a still body reads a little large)
    expect(Math.abs(c.root.x[c.root.x.length - 1] / (1.2 * 1.5) - 1)).toBeLessThan(0.05);
    expect(c.contacts.Left.some(Boolean)).toBe(false);   // a foot moving at 1.2 m/s is not planted
    expect(CONTACT.plantSpeed).toBe(0.6);
  });
  it('a screen recording cleans to the same take as its source', () => {
    const a = clean(filmJump({ noise: 1, seed: 9 }, 30)), b = clean(filmJump({ noise: 1, seed: 9, repeats: true }, 30));
    expect(b.frames).toHaveLength(a.frames.length);
    expect(b.fps).toBeCloseTo(30, 0);
    expect(SIDE_CAMERA.pxPerM * b.mPerPx).toBeGreaterThan(0.9);
  });
  it('reads a take that travels toward the camera: the body grows in the picture', () => {
    const level = filmJump({ noise: 1, seed: 5 });
    expect(cleanTake(pickAthlete(level.take).frames, level.take, level.take.frames.map(() => false)).report.sizeChange).toBeCloseTo(1, 1);
    // the same jump, landing nearer the camera: from the top of the flight on, the body is larger and lower in the picture
    const frames = pickAthlete(level.take).frames.map((f, k, all) => (k < all.length / 2 ? f : { ...f, image: f.image.map((p) => ({ ...p, x: 0.5 + (p.x - 0.5) * 1.2, y: 0.5 + (p.y - 0.5) * 1.2 })) }));
    expect(cleanTake(frames, level.take, level.take.frames.map(() => false)).report.sizeChange).toBeGreaterThan(1.15);
  });
  it('never hands on a not-a-number: a point that goes unsure and then loses the body to the take\'s end keeps a place', () => {
    const s = filmJump({ noise: 1, seed: 8 });
    const frames = pickAthlete(s.take).frames.map((f, k, all) => {
      if (k >= all.length - 6) return { t: f.t, present: false, image: [] };
      if (k >= all.length - 12) return { ...f, image: f.image.map((p, i) => (i === 14 || i === 16 ? { ...p, v: 0.1 } : p)) };
      return f;
    });
    const c = cleanTake(frames, s.take, s.take.frames.map(() => false));
    for (const f of c.frames) for (let i = 0; i < f.image.length; i++) expect(Number.isFinite(f.image[i].x + f.image[i].y + f.world![i].x + f.world![i].y + f.world![i].z)).toBe(true);
    expect(c.clearance.every(Number.isFinite)).toBe(true);
  });
});
