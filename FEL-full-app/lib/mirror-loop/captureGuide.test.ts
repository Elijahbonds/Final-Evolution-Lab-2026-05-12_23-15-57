// quality pass 6, item #44: each failed set-up check shows a clear warning and lowers the trust rating, and never blocks the capture.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkFraming, type FramingCheck, type FramingFrame, type FramingIssue } from '@/lib/mirror/framing';
import {
  BACKGROUND_BUSY_MAX, DEFAULT_OUTLINE, GUIDE_CHECKS, GUIDE_WARNING, LEVEL_LEAN_MAX_DEG, LEVEL_ROLL_MAX_DEG, LIGHT_MIN_LUMA, LUMA_GRID, MATCH_TOLERANCE,
  bodyBox, busyness, capTrust, forgetOutline, guideForFrame, guideState, guideTrust, levelStatus, lumaFromRgba, matchOutline, matchesOutline, meanLuma,
  rememberOutline, rememberedOutline, type GuideCheckId, type GuideInput, type LumaGrid,
} from './captureGuide';

const framing = (issues: FramingIssue[] = []): FramingCheck => ({ ok: !issues.length, issues, worst: issues[0] ?? null, instruction: '', bodyFill: 0.7, visibility: 0.9 });
const flat = (v: number): LumaGrid => ({ ...LUMA_GRID, luma: new Array(LUMA_GRID.width * LUMA_GRID.height).fill(v) });
const checker = (a: number, b: number): LumaGrid => ({ ...LUMA_GRID, luma: Array.from({ length: LUMA_GRID.width * LUMA_GRID.height }, (_, i) => ((i + Math.floor(i / LUMA_GRID.width)) % 2 ? a : b)) });
const UPRIGHT = { beta: 90, gamma: 0 };
const GOOD: GuideInput = { framing: framing(), tilt: UPRIGHT, grid: flat(140), body: { x0: 0.3, y0: 0.1, x1: 0.7, y1: 0.9 } };
const FAIL: Record<GuideCheckId, Partial<GuideInput>> = {
  fullBody: { framing: framing(['cutOffBottom']) },
  level: { tilt: { beta: 90, gamma: LEVEL_ROLL_MAX_DEG + 4 } },
  light: { grid: flat(LIGHT_MIN_LUMA - 20) },
  background: { grid: checker(60, 200) },
};
const of = (s: ReturnType<typeof guideState>, id: GuideCheckId) => s.checks.find((c) => c.id === id)!;

describe('#44 the four live checks', () => {
  it('a good set-up: four checks, all ok, no warning, High trust', () => {
    const s = guideState(GOOD);
    expect(s.checks.map((c) => c.id)).toEqual(GUIDE_CHECKS);
    expect(s.checks.every((c) => c.status === 'ok' && c.warning === null)).toBe(true);
    expect([s.failed, s.trust, s.warnings]).toEqual([0, 'high', []]);
  });

  it.each(GUIDE_CHECKS)('%s failing alone: its own clear warning, trust drops one step, the capture is still allowed', (id) => {
    const s = guideState({ ...GOOD, ...FAIL[id] });
    expect(of(s, id).status).toBe('fail');
    expect(of(s, id).warning).toBeTruthy();
    expect(of(s, id).warning!.length).toBeGreaterThan(10);
    expect(s.warnings).toEqual([of(s, id).warning]);
    expect(s.checks.filter((c) => c.id !== id).every((c) => c.status === 'ok' && c.warning === null)).toBe(true);
    expect(s.trust).toBe('medium');
    expect(s.captureAllowed).toBe(true);
  });

  it('every combination of failures: one warning per failed check, trust falls with the count, and the capture is NEVER blocked', () => {
    for (let mask = 0; mask < 16; mask++) {
      const failing = GUIDE_CHECKS.filter((_, i) => mask & (1 << i));
      const s = guideState(failing.reduce<GuideInput>((acc, id) => ({ ...acc, ...FAIL[id] }), GOOD));
      // light and background share the grid: when both fail, use a grid that is dark AND busy
      const both = failing.includes('light') && failing.includes('background');
      const s2 = both ? guideState({ ...failing.reduce<GuideInput>((acc, id) => ({ ...acc, ...FAIL[id] }), GOOD), grid: checker(0, 90) }) : s;
      expect(s2.checks.filter((c) => c.status === 'fail').map((c) => c.id), String(mask)).toEqual(failing);
      expect(s2.warnings).toHaveLength(failing.length);
      expect(s2.trust).toBe(failing.length === 0 ? 'high' : failing.length === 1 ? 'medium' : 'low');
      expect(s2.captureAllowed).toBe(true);
    }
  });

  it('the trust steps: none High, one Medium, two or more Low; a measure is never rated above its set-up', () => {
    expect([0, 1, 2, 3, 4].map(guideTrust)).toEqual(['high', 'medium', 'low', 'low', 'low']);
    expect(capTrust('high', 'medium')).toBe('medium');
    expect(capTrust('high', 'low')).toBe('low');
    expect(capTrust('low', 'high')).toBe('low');
    expect(capTrust('medium', 'high')).toBe('medium');
  });

  it('a check that could not run is "unknown": no warning, no drop in trust', () => {
    const s = guideState({ framing: framing(), tilt: null, grid: null });
    expect(of(s, 'level').status).toBe('unknown');
    expect(of(s, 'background').status).toBe('unknown');
    expect(of(s, 'light').status).toBe('ok');           // the framing check's own read
    expect([s.failed, s.trust, s.warnings]).toEqual([0, 'high', []]);
    expect(guideState({ framing: null }).checks.every((c) => c.status === 'unknown')).toBe(true);
  });

  it('with no pixel read, light is the framing check\'s "dim"', () => {
    const s = guideState({ framing: framing(['dim']), tilt: UPRIGHT, grid: null });
    expect(of(s, 'light')).toMatchObject({ status: 'fail', warning: GUIDE_WARNING.light });
    expect(of(s, 'fullBody').status).toBe('ok');        // dim is not a body-in-frame problem
  });

  it('full body: each framing problem that cuts or shrinks the body fails it with the framing check\'s own line', () => {
    for (const issue of ['noBody', 'cutOffTop', 'cutOffBottom', 'tooClose', 'tooFar', 'offCentre'] as const) {
      const c = of(guideState({ ...GOOD, framing: framing([issue]) }), 'fullBody');
      expect(c.status, issue).toBe('fail');
      expect(c.warning, issue).toMatch(/\w+/);
    }
    expect(of(guideState({ ...GOOD, framing: framing(['turned']) }), 'fullBody').status).toBe('ok');
  });

  it('level: within the limits ok, past either limit fail, no sensor unknown', () => {
    expect(levelStatus({ beta: 90, gamma: LEVEL_ROLL_MAX_DEG })).toBe('ok');
    expect(levelStatus({ beta: 90 - LEVEL_LEAN_MAX_DEG, gamma: -LEVEL_ROLL_MAX_DEG })).toBe('ok');
    expect(levelStatus({ beta: 90, gamma: LEVEL_ROLL_MAX_DEG + 0.1 })).toBe('fail');
    expect(levelStatus({ beta: 90 + LEVEL_LEAN_MAX_DEG + 1, gamma: 0 })).toBe('fail');
    for (const t of [null, undefined, { beta: null, gamma: 0 }, { beta: NaN, gamma: 0 }]) expect(levelStatus(t)).toBe('unknown');
  });

  it('light and background numbers: a flat wall is not busy, a checkerboard is; the body\'s own box is left out', () => {
    expect(meanLuma(flat(100))).toBe(100);
    expect(busyness(flat(100), null)).toBe(0);
    expect(busyness(checker(0, 255), null)!).toBeGreaterThan(BACKGROUND_BUSY_MAX);
    // busy only INSIDE the body's box: the background is plain
    const g = flat(120);
    const luma = Array.from(g.luma);
    for (let y = 4; y < 14; y++) for (let x = 12; x < 20; x++) luma[y * g.width + x] = (x + y) % 2 ? 0 : 255;
    expect(busyness({ ...g, luma }, { x0: 12 / 32, y0: 4 / 18, x1: 20 / 32, y1: 14 / 18 })).toBe(0);
    expect(busyness({ ...g, luma }, null)!).toBeGreaterThan(0);
    expect(Array.from(lumaFromRgba([255, 255, 255, 255, 0, 0, 0, 255], 2, 1)!.luma, Math.round)).toEqual([255, 0]);
    expect(lumaFromRgba([1, 2, 3], 2, 1)).toBeNull();
  });

  it('a real pose frame through the framing check: feet out of the shot warns, and still allows the capture', () => {
    const pt = (x: number, y: number) => ({ x, y, visibility: 0.95 });
    const lm = Array.from({ length: 33 }, () => pt(0.5, 0.5));
    Object.assign(lm, { 0: pt(0.5, 0.12), 2: pt(0.52, 0.11), 5: pt(0.48, 0.11), 11: pt(0.58, 0.28), 12: pt(0.42, 0.28), 23: pt(0.55, 0.55), 24: pt(0.45, 0.55), 25: pt(0.55, 0.72), 26: pt(0.45, 0.72), 27: pt(0.55, 0.88), 28: pt(0.45, 0.88) });
    const good: FramingFrame = { landmarks: lm, present: true };
    expect(checkFraming(good, 'front').ok).toBe(true);     // the control: this frame is a good shot
    expect(guideForFrame(good, 'front', { tilt: UPRIGHT }).failed).toBe(0);
    const cut: FramingFrame = { landmarks: lm.map((p, i) => (i === 27 || i === 28 ? { x: p.x, y: 1.08, visibility: 0.1 } : p)), present: true };
    const s = guideForFrame(cut, 'front', { tilt: UPRIGHT });
    expect(s.checks.find((c) => c.id === 'fullBody')!.status).toBe('fail');
    expect(s.trust).not.toBe('high');
    expect(s.captureAllowed).toBe(true);
    expect(guideForFrame(null, 'front').captureAllowed).toBe(true);
    expect(bodyBox(good)).toMatchObject({ y0: 0.11, y1: 0.88 });
  });
});

describe('#44 the frame guide and the match-last-time outline', () => {
  it('no last time: the default frame guide; a last box: that box, and the line says to match it', () => {
    expect(matchOutline(null)).toMatchObject({ box: DEFAULT_OUTLINE, fromLast: false });
    const last = { x0: 0.25, y0: 0.1, x1: 0.65, y1: 0.9 };
    expect(matchOutline(last)).toMatchObject({ box: last, fromLast: true });
    expect(matchOutline(last).line).not.toBe(matchOutline(null).line);
    for (const junk of [{ x0: 0.5, y0: 0, x1: 0.4, y1: 1 }, { x0: NaN, y0: 0, x1: 1, y1: 1 }, { x0: -1, y0: 0, x1: 1, y1: 1 }]) expect(matchOutline(junk).fromLast).toBe(false);
  });
  it('matching: every edge within the tolerance', () => {
    const o = { x0: 0.3, y0: 0.1, x1: 0.7, y1: 0.9 };
    expect(matchesOutline({ x0: 0.3 + MATCH_TOLERANCE, y0: 0.1, x1: 0.7, y1: 0.9 - MATCH_TOLERANCE }, o)).toBe(true);
    expect(matchesOutline({ x0: 0.3 + MATCH_TOLERANCE + 0.02, y0: 0.1, x1: 0.7, y1: 0.9 }, o)).toBe(false);
    expect(matchesOutline(null, o)).toBe(false);
  });
  it('last time lives in the page\'s memory only: the module touches no storage and no network', () => {
    forgetOutline();
    expect(rememberedOutline()).toBeNull();
    rememberOutline({ x0: 0.2, y0: 0.1, x1: 0.6, y1: 0.9 });
    expect(rememberedOutline()).toEqual({ x0: 0.2, y0: 0.1, x1: 0.6, y1: 0.9 });
    forgetOutline();
    for (const f of ['lib/mirror-loop/captureGuide.ts', 'components/mirror-loop/capture-guide.tsx']) {
      const code = readFileSync(join(__dirname, '../..', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      expect(code, f).not.toMatch(/localStorage|sessionStorage|indexedDB|fetch\(|sendBeacon|XMLHttpRequest|WebSocket|toDataURL|toBlob/);
    }
  });
  it('the component never blocks: no button, no disabled control, and it lets taps through', () => {
    const src = readFileSync(join(__dirname, '../../components/mirror-loop/capture-guide.tsx'), 'utf8');
    expect(src).not.toMatch(/<button|disabled|requestPermission/);
    expect(src).toContain('pointer-events-none');
  });
});
