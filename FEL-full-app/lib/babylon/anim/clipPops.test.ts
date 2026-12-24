// lane/motion-bar: the ease inside a clip's own keys — a pop goes, the clip's length, ends and quiet stretches stay, a clean clip is untouched.
import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from '@babylonjs/core';
import { CLIP_POPS_ON, clipPopsOn, easeTrackPops, popFrames, type Track } from './clipPops';

const q = (deg: number) => Quaternion.RotationAxis(Vector3.Right(), (deg * Math.PI) / 180);
const deg = (a: Quaternion, b: Quaternion) => (2 * Math.acos(Math.min(1, Math.abs(Quaternion.Dot(a, b)))) * 180) / Math.PI;
const at = (t: Track, s: number) => { let i = 0; while (i < t.length - 2 && t[i + 1][0] <= s) i++; const u = (s - t[i][0]) / (t[i + 1][0] - t[i][0]); return Quaternion.Slerp(t[i][1], t[i + 1][1], Math.max(0, Math.min(1, u))); };
const frames = (t: Track, dur: number) => Array.from({ length: Math.round(dur * 60) + 1 }, (_, k) => at(t, Math.min(dur, k / 60)));

describe('the pops inside a clip', () => {
  it('ship as they are', () => { expect(CLIP_POPS_ON).toBe(0); expect(clipPopsOn()).toBe(false); });
  it('a jump of 40 degrees in one frame is eased; the ends, the length and the frames far from it stay', () => {
    const t: Track = [[0, q(0)], [0.5, q(5)], [0.5 + 1 / 60, q(45)], [1, q(50)]], e = easeTrackPops(t, 1);
    expect(popFrames(frames(t, 1), false).length).toBeGreaterThan(0); expect(popFrames(frames(e, 1), false)).toEqual([]);
    expect(e[0][0]).toBe(0); expect(e[e.length - 1][0]).toBeCloseTo(1, 6); expect(deg(e[0][1], t[0][1])).toBeLessThan(0.01); expect(deg(e[e.length - 1][1], t[3][1])).toBeLessThan(0.01);
    for (const s of [0.1, 0.25, 0.8, 0.95]) expect(deg(at(e, s), at(t, s)), `at ${s} s`).toBeLessThan(0.2);
    for (let i = 1; i < e.length; i++) expect(e[i][0]).toBeGreaterThan(e[i - 1][0]);
  });
  it('is not late: half of the jump is done at the same moment as before', () => {
    const t: Track = [[0, q(0)], [0.5, q(0)], [0.5 + 1 / 60, q(40)], [1, q(40)]], e = easeTrackPops(t, 1); expect(deg(at(e, 0.5 + 1 / 120), q(20))).toBeLessThan(3);
  });
  it('a fast move that builds and fades is not a pop: the same track comes back', () => {
    const t: Track = Array.from({ length: 31 }, (_, k) => [k / 30, q(120 * (0.5 - 0.5 * Math.cos((Math.PI * k) / 30)))]); expect(easeTrackPops(t, 1)).toBe(t);
  });
  it('a loop keeps meeting itself', () => {
    const t: Track = [[0, q(0)], [1 / 60, q(35)], [0.4, q(30)], [0.6, q(0)]], e = easeTrackPops(t, 0.6); expect(deg(e[0][1], e[e.length - 1][1])).toBeLessThan(0.5);
  });
});
