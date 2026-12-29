// GROUP-SESSIONS (2026-12-26): the wire. What a message may be, that anything else is dropped, and what it costs.
import { describe, expect, it } from 'vitest';
import { POSE_BYTES as LIVE_POSE_BYTES } from '@/lib/coach/live/wire';
import { simPose } from './sim';
import { GRADED_MOVEMENTS } from './template';
import { cleanName, CTL_MAX_CHARS, decodePose, encodeCtl, encodePose, FOCUS_POSE_HZ, GRID_POSE_HZ, parseCtl, POSE_BYTES, poseBytesPerSec, relayPoseCharsPerSec, type Ctl } from './wire';

const ALL: Ctl[] = [
  { t: 'hi', v: 1, role: 'coach' },
  { t: 'pi', a: 1798281980348 },
  { t: 'po', a: 1798281980348, b: 1798281980391 },
  { t: 'ck', e: 12, r: 1, el: 1_230_000, at: 1798281980348 },
  { t: 'ce', e: 12, r: 1, el: 1_230_000, s: 3 },
  { t: 'ro', you: 7, s: Array.from({ length: 8 }, (_, i) => [`athlete_${i}_0123456789abcdef`, 'Maximilian Alexander-Jo', i % 4, 1] as [string, string, number, 0 | 1]) },
  { t: 'ty', b: 9, n: 160, c: 150, u: 10, f: ['kneeValgus', 'heelRise', 'armFall', 'lateralShift', 'shallow'] },
  { t: 'bd', b: 9, m: 2, rows: Array.from({ length: 8 }, (_, i) => [i, 160, 150, 1250] as [number, number, number, number]) },
  { t: 'rx', k: 'hundred', from: 7, to: -1 },
  { t: 'cu', n: 999, k: 'squat:kneeValgus' },
  { t: 'hz', hz: FOCUS_POSE_HZ },
  { t: 'vd', a: 1 },
  { t: 'en', m: 1, st: Array.from({ length: 8 }, (_, i) => [i, 1600, 1500, 1500] as [number, number, number, number]), w: Array.from({ length: 56 }, (_, b) => [b, b % 8] as [number, number]), pb: Array.from({ length: 64 }, (_, i) => [i % 8, i % 10, 40, i % 2 ? 38 : -1, i % 3] as [number, number, number, number, number]), at: Array.from({ length: 8 }, (_, i) => [i, i % 4, 55, 55] as [number, number, number, number]), sw: Array.from({ length: 4 }, (_, i) => [5 + i, i, 48] as [number, number, number]) },
];

describe('the video message (owner, 2026-12-28)', () => {
  it('is one bit, the sender\'s own yes or no, and carries nothing else: no name, no seat, no word about anybody else', () => {
    expect(parseCtl('{"t":"vd","a":1}')).toEqual({ t: 'vd', a: 1 });
    expect(parseCtl('{"t":"vd","a":0}')).toEqual({ t: 'vd', a: 0 });
    expect(parseCtl('{"t":"vd","a":1,"seat":3,"who":"a2","eligible":true}')).toEqual({ t: 'vd', a: 1 });
    for (const bad of ['{"t":"vd"}', '{"t":"vd","a":true}', '{"t":"vd","a":2}', '{"t":"vd","a":"1"}', '{"t":"video","role":"coach","agree":true}']) expect(parseCtl(bad), bad).toBeNull();
  });
});

describe('control messages', () => {
  it('every message survives the trip, word for word', () => {
    for (const m of ALL) expect(parseCtl(encodeCtl(m)), m.t).toEqual(m);
  });

  it('the LARGEST form of every message is small: none over 2,000 characters (the recap, sent once), and the ones sent many times a minute under 250', () => {
    const size = Object.fromEntries(ALL.map((m) => [m.t, encodeCtl(m).length]));
    expect(size).toEqual({ hi: 31, pi: 28, po: 46, ck: 55, ce: 42, ro: 512, ty: 104, bd: 167, rx: 41, cu: 41, hz: 18, vd: 16, en: 1612 });   // measured (vd added 2026-12-28: one new message, 16 characters)
    for (const t of ['pi', 'po', 'ck', 'ty', 'bd', 'rx', 'cu'] as const) expect(size[t]).toBeLessThan(250);
    for (const n of Object.values(size)) { expect(n).toBeLessThan(2000); expect(n).toBeLessThan(CTL_MAX_CHARS); }
  });

  it('anything else is dropped, never thrown on: wrong shapes, numbers out of range, text where a key belongs', () => {
    const bad: unknown[] = [
      null, 5, 'not json', '[]', '{}', { t: 'nope' }, 'x'.repeat(CTL_MAX_CHARS + 1),
      { t: 'hi', v: 1, role: 'admin' },
      { t: 'ck', e: -1, r: 1, el: 0, at: 0 }, { t: 'ck', e: 1, r: 2, el: 0, at: 0 }, { t: 'ck', e: 1, r: 1, el: Infinity, at: 0 }, { t: 'ck', e: 1.5, r: 1, el: 0, at: 0 },
      { t: 'ce', e: 1, r: 1, el: 5, s: 8 },
      { t: 'ty', b: 0, n: 5, c: 6, u: 0, f: [] },                         // more clean reps than reps
      { t: 'ty', b: 0, n: 5, c: 3, u: 3, f: [] },
      { t: 'ty', b: 0, n: 601, c: 0, u: 0, f: [] },
      { t: 'ty', b: 256, n: 1, c: 1, u: 0, f: [] },
      { t: 'ty', b: 0, n: 1, c: 0, u: 0, f: ['<script>'] },
      { t: 'ty', b: 0, n: 1, c: 0, u: 0, f: ['a', 'b', 'c', 'd', 'e', 'f'] },
      { t: 'ro', you: 0, s: new Array(9).fill(['a', 'A', 0, 1]) },        // nine seats
      { t: 'ro', you: 0, s: [['has space', 'A', 0, 1]] },
      { t: 'ro', you: 0, s: [['a', 'A', 8, 1]] },
      { t: 'bd', b: 0, m: 3, rows: [] }, { t: 'bd', b: 0, m: 1, rows: [[8, 1, 1, 1]] }, { t: 'bd', b: 0, m: 1, rows: [[0, 1, 1]] },
      { t: 'rx', k: 'you are slow' },                                     // not on the list: typed words cannot travel
      { t: 'rx', k: 'fire', to: 99 },
      { t: 'cu', n: 1, k: 'x'.repeat(65) },
      { t: 'hz', hz: 60 },
      { t: 'en', m: 1, st: [[0, 1, 1, 1]], w: [], pb: [], at: [[0, 4, 1, 1]], sw: [] },
      { t: 'en', m: 1, st: 'x', w: [], pb: [], at: [], sw: [] },
      { t: 'en', m: 1, st: [], w: [], pb: [], at: [] },
    ];
    for (const b of bad) expect(parseCtl(b), JSON.stringify(b)?.slice(0, 60)).toBeNull();
  });

  it('a name is made safe to draw and cut to 24 characters; a shout-out is a key from the fixed list and nothing else', () => {
    expect(cleanName('  <b>Jordan</b>\u0007 Reyes  ')).toBe('bJordan/b Reyes');
    expect(cleanName('x'.repeat(80))).toHaveLength(24);
    expect(cleanName(42)).toBe('');
    const ro = parseCtl({ t: 'ro', you: 0, s: [['a1', '<img src=x>', 0, 1]] });
    expect(ro && ro.t === 'ro' && ro.s[0][1]).toBe('img src=x');
    for (const k of ['fire', 'clap', 'strong', 'hundred', 'goat']) expect(parseCtl({ t: 'rx', k })).toEqual({ t: 'rx', k });
  });
});

describe('pose frames', () => {
  it('are the 1-to-1 sessions\' own frame: 105 bytes, numbers only, the same encoder', () => {
    expect(POSE_BYTES).toBe(105);
    expect(POSE_BYTES).toBe(LIVE_POSE_BYTES);
    for (const m of GRADED_MOVEMENTS) {
      for (const phase of [0, 0.25, 0.5, 0.9]) {
        const f = simPose(m, phase, 1234);
        const buf = encodePose(f, 7, 1250);
        expect(buf.byteLength).toBe(105);
        const back = decodePose(buf)!;
        expect([back.seq, back.t, back.lag, back.present]).toEqual([7, 1234, 16, true]);
        for (const i of [0, 11, 12, 23, 24, 25, 26, 27, 28]) {
          expect(Math.abs(back.image[i].x - f.image[i].x)).toBeLessThan(0.0001);
          expect(Math.abs(back.image[i].y - f.image[i].y)).toBeLessThan(0.0001);
        }
      }
    }
    expect(decodePose(new ArrayBuffer(104))).toBeNull();
  });

  it('eight athletes cost the coach about 9 KB a second of pose (76 kbit/s), 10.5 KB with one tile open', () => {
    expect([GRID_POSE_HZ, FOCUS_POSE_HZ]).toEqual([10, 20]);
    expect(poseBytesPerSec(8, false)).toBe(8400);
    expect(poseBytesPerSec(8, true)).toBe(9450);
    expect(poseBytesPerSec(8, true) * 8 / 1000).toBeCloseTo(75.6, 5);
    expect(poseBytesPerSec(1, true)).toBe(2100);            // one phone's upload with its tile open: 16.8 kbit/s
    expect(poseBytesPerSec(3, false)).toBe(3150);
    // through the relay (no direct path): base64 in JSON, 140 characters a frame plus an envelope, at the 1-to-1 relay's 8 Hz
    expect(relayPoseCharsPerSec(8, 8, 40)).toBe(8 * 8 * 180);
  });
});
