// shotPlan — the capture's plan, names, orbit and manifest logic (quality pass 8, plan #56).
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ANGLES, VIEWPORTS, datedFolder, isShotManifest, orbit, pairShots, planShots, setVerdict, shotFile, shotUrl,
  type FrameOutcome, type ShotEntry, type ShotManifest,
} from './shotPlan';

const manifest = (shots: Array<Partial<ShotEntry> & { file: string }>): ShotManifest => ({
  version: 1, createdAt: '2026-12-22T00:00:00.000Z', baseUrl: 'http://127.0.0.1:3000', route: '/dev/mode/{mode}', seed: 7, label: '',
  shots: shots.map((s) => ({ mode: 'm', viewport: 'desktop', angle: 0, status: 'ok', ...s })),
});

describe('the plan', () => {
  it('the plan\'s two sizes: 1280x800 and a 390x844 touch phone', () => {
    expect(VIEWPORTS.map((v) => [v.id, v.width, v.height, v.phone])).toEqual([['desktop', 1280, 800, false], ['phone', 390, 844, true]]);
  });

  it('fixed and rotating angles: 0 is the fixed shot, the rest turn the camera', () => {
    expect(DEFAULT_ANGLES[0]).toBe(0);
    expect(DEFAULT_ANGLES.filter((a) => a !== 0).length).toBeGreaterThanOrEqual(2);
  });

  it('every mode x size x angle once, with a stable file name', () => {
    const p = planShots(['onevone', 'karate_vs']);
    expect(p).toHaveLength(2 * VIEWPORTS.length * DEFAULT_ANGLES.length);
    expect(new Set(p.map((s) => s.file)).size).toBe(p.length);
    expect(p[0]).toEqual({ mode: 'onevone', viewport: 'desktop', angle: 0, file: 'onevone__desktop__a000.png' });
    expect(shotFile('karate_vs', 'phone', 270)).toBe('karate_vs__phone__a270.png');
    expect(shotFile('a/b c', 'phone', -90)).toBe('a-b-c__phone__a270.png');
    expect(shotFile('x', 'desktop', 360)).toBe('x__desktop__a000.png');
  });

  it('two angles that would write one file are refused', () => {
    expect(() => planShots(['x'], VIEWPORTS, [0, 360])).toThrow(/two frames/);
  });

  it('the URL: a base it was given, a route with {mode}; never a guess', () => {
    expect(shotUrl('http://127.0.0.1:3000/', '/dev/mode/{mode}?agent=1&perf=off', 'onevone')).toBe('http://127.0.0.1:3000/dev/mode/onevone?agent=1&perf=off');
    expect(shotUrl('https://preview.example.test', 'play/{mode}', 'karate_vs')).toBe('https://preview.example.test/play/karate_vs');
    expect(() => shotUrl('localhost:3000', '/x/{mode}', 'a')).toThrow(/http/);
    expect(() => shotUrl('http://x', '/play', 'a')).toThrow(/\{mode\}/);
  });

  it('the dated folder', () => {
    expect(datedFolder(new Date(2026, 11, 22))).toBe('2026-12-22');
    expect(datedFolder(new Date(2027, 0, 3), 'after pass 7')).toBe('2027-01-03-after-pass-7');
  });
});

describe('orbit', () => {
  const close = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => { expect(a.x).toBeCloseTo(b.x, 6); expect(a.y).toBeCloseTo(b.y, 6); expect(a.z).toBeCloseTo(b.z, 6); };
  const T = { x: 2, y: 1, z: -3 };
  const P = { x: 2, y: 4, z: -13 };

  it('keeps the height and the distance to the target', () => {
    for (const deg of [0, 37, 90, 180, 270, 359]) {
      const q = orbit(P, T, deg);
      expect(q.y).toBe(P.y);
      expect(Math.hypot(q.x - T.x, q.z - T.z)).toBeCloseTo(10, 6);
    }
  });

  it('0 and 360 are the fixed shot; 180 is the other side; four quarter turns come home', () => {
    close(orbit(P, T, 0), P); close(orbit(P, T, 360), P);
    close(orbit(P, T, 180), { x: 2, y: 4, z: 7 });
    let q = P; for (let i = 0; i < 4; i++) q = orbit(q, T, 90);
    close(q, P);
    const quarter = orbit(P, T, 90);
    expect(Math.abs(quarter.x - T.x)).toBeCloseTo(10, 6);
    expect(quarter.z).toBeCloseTo(T.z, 6);
  });
});

describe('the manifest and the verdict', () => {
  it('pairs by file name: compare, missing, unapproved', () => {
    const approved = manifest([{ file: 'a.png' }, { file: 'b.png' }, { file: 'c.png' }, { file: 'old-failed.png', status: 'failed' }]);
    const current = manifest([{ file: 'a.png' }, { file: 'b.png', status: 'failed', note: 'never reached play' }, { file: 'd.png' }, { file: 'e.png', status: 'no-rotate' }]);
    expect(pairShots(approved, current)).toEqual([
      { file: 'a.png', state: 'compare' },
      { file: 'b.png', state: 'missing', note: 'new set: failed (never reached play)' },
      { file: 'c.png', state: 'missing', note: 'not in the new set' },
      { file: 'd.png', state: 'unapproved' },
    ]);
  });

  const cmp = (file: string, pass: boolean): FrameOutcome => ({ file, state: 'compare', pass, changedShare: pass ? 0 : 0.2 });

  it('pass: every approved frame retaken and inside the threshold', () => {
    expect(setVerdict([cmp('a', true), cmp('b', true)])).toEqual({ verdict: 'pass', compared: 2, changed: [], missing: [], unapproved: [] });
  });

  it('fail: one frame changed, or one went missing', () => {
    expect(setVerdict([cmp('a', true), cmp('b', false)])).toMatchObject({ verdict: 'fail', changed: ['b'] });
    expect(setVerdict([cmp('a', true), { file: 'c', state: 'missing', pass: null }])).toMatchObject({ verdict: 'fail', missing: ['c'] });
  });

  it('review: new frames wait for a person; and nothing compared is never a pass', () => {
    expect(setVerdict([cmp('a', true), { file: 'd', state: 'unapproved', pass: null }])).toMatchObject({ verdict: 'review', unapproved: ['d'] });
    expect(setVerdict([]).verdict).toBe('review');
  });

  it('a frame that could not be read (pass null on a compare) counts as changed', () => {
    expect(setVerdict([{ file: 'a', state: 'compare', pass: null }]).verdict).toBe('fail');
  });

  it('knows a manifest from something else', () => {
    expect(isShotManifest(manifest([{ file: 'a.png' }]))).toBe(true);
    for (const x of [null, {}, { version: 2, shots: [] }, { version: 1, shots: [{ file: 1 }] }]) expect(isShotManifest(x)).toBe(false);
  });
});
