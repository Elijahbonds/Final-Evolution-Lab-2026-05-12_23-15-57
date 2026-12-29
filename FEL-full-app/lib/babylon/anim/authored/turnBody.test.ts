// lane/motion-dunks: the 360 family's body, made from the owner's own 360 scoop with the turn taken out. Off (0) until he has seen it.
import { describe, expect, it } from 'vitest';
import { Quaternion } from '@babylonjs/core';
import { CAPTURED_MOVES } from './capturedMoves';
import { CAPTURE_Q } from '../captureClip';
import { SCOOP_360 } from '../../core/WholeDunk';
import { DunkSpin, TURN_EASE, SPIN_LAND_FRAC } from '../../core/DunkSystem';
import { headingOf, SPIN_BODY_ON, spinBodyOn, turnClipsOn, takeAt, TURN_CLIPS, TURN_FROM, turnBodyData } from './turnBody';

const take = CAPTURED_MOVES[TURN_FROM.clip], deg = (r: number): number => (r * 180) / Math.PI;
const q = (d: typeof take, f: number, b: string): Quaternion => { const i = d.bones.indexOf(b) * 4, r = d.q[f]; return new Quaternion(r[i] / CAPTURE_Q, r[i + 1] / CAPTURE_Q, r[i + 2] / CAPTURE_Q, r[i + 3] / CAPTURE_Q).normalize(); };
const off = (a: number, b: number): number => Math.abs(deg(Math.atan2(Math.sin(a - b), Math.cos(a - b))));
describe('the owner\'s body in the 360 family', () => {
  it('is on for the contest alone (the owner\'s yes, 2026-12-29), the clips of the other 360s as they were, and reads the same take and the same seconds as the whole 360', () => {
    expect(SPIN_BODY_ON).toBe(1); expect(spinBodyOn()).toBe(true); expect(turnClipsOn()).toBe(false); expect(TURN_FROM).toEqual({ clip: SCOOP_360.clip, t0: SCOOP_360.t0, off: SCOOP_360.off, ring: SCOOP_360.ring });
  });
  it('his turn goes the way the mode turns the hips, a little over half a turn from the floor to the ring', () => {
    let sum = 0; for (let f = 32; f <= 68; f++) { const a = headingOf(q(take, f - 1, 'Hips')), b = headingOf(q(take, f, 'Hips')); sum += Math.atan2(Math.sin(b - a), Math.cos(b - a)); }
    expect(deg(sum)).toBeGreaterThan(180); expect(deg(sum)).toBeLessThan(260);
  });
  it.each(Object.keys(TURN_CLIPS))('%s: the hips face front (the mode turns them), the head still goes first, the knees fold one after the other and open for the ring', (name) => {
    const d = turnBodyData(take, name, 0.8), n = d.q.length - 1; expect(n).toBe(48); expect(d.floor).toHaveLength(n + 1);
    for (let f = 0; f <= n * 0.6; f++) expect(off(headingOf(q(d, f, 'Hips')), 0)).toBeLessThan(6);
    expect(off(headingOf(q(d, n, 'Hips')), 0)).toBeLessThan(40);
    const lead = Math.max(...Array.from({ length: n }, (_, f) => off(headingOf(q(d, f, 'Head')), headingOf(q(d, f, 'Hips'))))); expect(lead).toBeGreaterThan(35);
    const knee = (f: number, s: string): number => { const h = q(d, f, `${s}UpLeg`), k = q(d, f, `${s}Leg`); return deg(2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(h, k))))); };
    const most = (s: string): [number, number] => Array.from({ length: n + 1 }, (_, f) => [knee(f, s), f] as [number, number]).reduce((a, b) => (b[0] > a[0] ? b : a));
    const L = most('Left'), R = most('Right'); expect(R[0]).toBeGreaterThan(100); expect(L[0]).toBeGreaterThan(50); expect(L[1]).toBeGreaterThan(R[1] + 4); expect(knee(n, 'Left')).toBeLessThan(30); expect(knee(n, 'Right')).toBeLessThan(45);
  });
  it('a clip shows the take in order, from the floor to the ring', () => {
    for (const m of Object.values(TURN_CLIPS)) { let p = -1; for (let i = 0; i <= 40; i++) { const x = takeAt(m, i / 40); expect(x).toBeGreaterThan(p); p = x; } expect(p).toBe(1); }
  });
  it('the turn is quick off the floor and slow at the ring, and comes home when it always did; nobody else\'s turn changes', () => {
    const his = { turns: 1, from: 0.3, until: 1, ease: TURN_EASE }, was = { turns: 1, from: 0.3, until: 1 }, y = (r: typeof was, t: number): number => deg(DunkSpin.yawAt(r, t));
    expect(y(his, 0.3)).toBe(0); expect(y(his, 0.3 + 0.7 * 0.42)).toBeGreaterThan(200); expect(y(his, 0.86)).toBeGreaterThan(350); expect(y(his, 1)).toBe(0);
    let peak = 0, at = 0, old = 0; for (let t = 0.3; t < 0.98; t += 1 / 240) { const v = (y(his, t + 1 / 240) - y(his, t)) * 240; if (v > peak) { peak = v; at = t; } if (t < 0.84) old = Math.max(old, (y(was, t + 1 / 240) - y(was, t)) * 240); }
    expect(at).toBeLessThan(0.3 + 0.35 * 0.7); expect(peak).toBeLessThan(old * 1.05); expect(y(was, 0.3 + 0.7 * SPIN_LAND_FRAC / 2)).toBeCloseTo(180, 6);
  });
  it('a 720 thrown into it carries straight on', () => {
    const s = new DunkSpin(); s.start(1, 0.3, 1, TURN_EASE); s.update(0.45); const a = s.record; expect(s.extend(1, 0.45, 1)).toBe(true); const b = s.record, r = (x: typeof a, t: number): number => (DunkSpin.yawAt(x, t + 1e-4) - DunkSpin.yawAt(x, t - 1e-4)) / 2e-4;
    expect(DunkSpin.yawAt(b, 0.45)).toBeCloseTo(DunkSpin.yawAt(a, 0.45), 6); expect((DunkSpin.yawAt(b, 0.4501) - DunkSpin.yawAt(b, 0.45)) / 1e-4).toBeCloseTo(r(a, 0.45), 0);
  });
});
