// frameGate — plan #53's frame-rate bar and the reader of a real phone's PERF report (quality pass 8).
import { describe, expect, it } from 'vitest';
import { readoutReport, type ReadoutSample } from '@/lib/babylon/core/perfReadout';
import {
  FPS_FLOOR, FPS_TARGET, FREEZE_MS, MIN_CAPTURE_FRAMES, frameVerdict, judgePhoneReport, parsePerfReports, summariseFrames,
  type ReportLimits,
} from './frameGate';

const fill = (n: number, ms: number) => Array.from({ length: n }, () => ms);

describe('summariseFrames + frameVerdict', () => {
  it('a steady 60 is the target, a steady 30 is the floor (a pass, named as the floor), 20 fps fails', () => {
    const a = summariseFrames(fill(600, 1000 / 60));
    expect(a.fps).toBeCloseTo(60, 1); expect(a.lateAt60).toBe(0);
    expect(frameVerdict(a).verdict).toBe('target');
    expect(frameVerdict(summariseFrames(fill(600, 1000 / 30))).verdict).toBe('floor');
    expect(frameVerdict(summariseFrames(fill(600, 50))).verdict).toBe('fail');
    expect(FPS_TARGET).toBe(60); expect(FPS_FLOOR).toBe(30);
  });

  it('60 on average with too many late frames is not "held 60": it falls to the floor verdict', () => {
    // 85 % at 14 ms, 15 % at 30 ms: 61 fps on average, but 15 % of frames are later than a 60 fps frame allows
    const s = summariseFrames([...fill(850, 14), ...fill(150, 30)]);
    expect(s.fps).toBeGreaterThan(57);
    expect(s.lateAt60).toBeCloseTo(0.15, 2);
    expect(frameVerdict(s).verdict).toBe('floor');
  });

  it('one freeze fails the capture whatever the average says', () => {
    const s = summariseFrames([...fill(900, 1000 / 60), FREEZE_MS + 50]);
    expect(s.fps).toBeGreaterThan(57);
    expect(frameVerdict(s)).toMatchObject({ verdict: 'fail' });
  });

  it('a short capture is no data, never a pass; junk samples are dropped', () => {
    expect(frameVerdict(summariseFrames(fill(MIN_CAPTURE_FRAMES - 1, 16.7))).verdict).toBe('no-data');
    expect(frameVerdict(summariseFrames([])).verdict).toBe('no-data');
    expect(summariseFrames([16, NaN, -4, 0, Infinity, 17]).frames).toBe(2);
  });

  it('the percentiles are nearest-rank on the sorted intervals', () => {
    const s = summariseFrames([...fill(95, 10), ...fill(5, 40)]);
    expect(s.p50).toBe(10); expect(s.p95).toBe(10); expect(s.worstMs).toBe(40);
  });
});

const sample = (over: Partial<ReadoutSample> = {}): ReadoutSample => ({
  at: '2026-12-22T18:00:00.000Z', modeId: 'onevone', phase: 'playing', tier: 'mobile', engine: null, renderer: 'Apple GPU', gpuClass: 'apple',
  os: 'iPhone', dpr: 3, backing: '780x1688', frames: 300, fps: 59.6, frameP50: 16.7, frameP95: 18.4, worstMs: 41, stalls: 0,
  cpuP50: 4.1, cpuP95: 7.9, draws: 112, drawsMax: 120, activeMeshes: 60, meshes: 640, textures: 74, textureMB: 96, heapMB: null,
  readyModeMs: 3400, readyPageMs: 6100, playPageMs: 7200, guard: { cap: 60, level: 0, hardwareScalingLevel: 0.5 }, path: '/play/onevone?playtest=1',
  ...over,
});
const LIMITS: ReportLimits = { drawCalls: 126, activeMeshes: 69, textureMb: 156, readyMs: 8000 };

describe('the PERF tab report, as perfReadout writes it', () => {
  it('parses the real report text back to its numbers', () => {
    const { reports, bad } = parsePerfReports(readoutReport(sample()));
    expect(bad).toEqual([]);
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({
      modeId: 'onevone', phase: 'playing', tier: 'mobile', os: 'iPhone', dpr: 3, backing: '780x1688',
      fps: 59.6, frameP50: 16.7, frameP95: 18.4, worstMs: 41, frames: 300, stalls: 0, cpuP50: 4.1, cpuP95: 7.9,
      draws: 112, drawsMax: 120, activeMeshes: 60, textureMb: 96, readyPageMs: 6100, playPageMs: 7200, guard: { cap: 60, level: 0 },
    });
  });

  it('several pasted reports, chat text between them, and a broken one', () => {
    const text = ['here you go', readoutReport(sample()), 'and 3v3:', readoutReport(sample({ modeId: 'threevthree', guard: null, playPageMs: null })), 'FEL perf report · broken\nnothing else'].join('\n\n');
    const { reports, bad } = parsePerfReports(text);
    expect(reports.map((r) => r.modeId)).toEqual(['onevone', 'threevthree']);
    expect(reports[1].guard).toBeNull();
    expect(reports[1].playPageMs).toBeNull();
    expect(bad).toEqual(['FEL perf report · broken']);
  });

  const judge = (over: Partial<ReadoutSample>, limits: ReportLimits | null = LIMITS) => judgePhoneReport(parsePerfReports(readoutReport(sample(over))).reports[0], limits);

  it('a phone holding 60 inside its budgets passes at 60; one holding 30 passes at the floor', () => {
    expect(judge({}).verdict).toBe('pass-60');
    expect(judge({ fps: 29.9, frameP50: 33.3, frameP95: 35, guard: { cap: 30, level: 2, hardwareScalingLevel: 0.67 } }).verdict).toBe('pass-30');
  });

  it('fails under the floor, on a freeze, over a budget, or late to first play', () => {
    expect(judge({ fps: 22, frameP50: 45, frameP95: 70 }).verdict).toBe('fail');
    expect(judge({ stalls: 1 }).verdict).toBe('fail');
    expect(judge({ worstMs: 400 }).verdict).toBe('fail');
    expect(judge({ drawsMax: 127 }).verdict).toBe('fail');
    expect(judge({ textureMB: 157 }).verdict).toBe('fail');
    expect(judge({ playPageMs: 8100 }).verdict).toBe('fail');
  });

  it('a desktop report, or one copied on the READY card, is not a phone proof', () => {
    expect(judge({ tier: 'desktop' }).verdict).toBe('fail');
    expect(judge({ phase: 'ready' }).verdict).toBe('fail');
  });

  it('what it cannot judge is "unproven", never a pass: no budget row, or no first-play time in the report', () => {
    expect(judge({}, null).verdict).toBe('unproven');
    expect(judge({ playPageMs: null }).verdict).toBe('unproven');
  });
});
