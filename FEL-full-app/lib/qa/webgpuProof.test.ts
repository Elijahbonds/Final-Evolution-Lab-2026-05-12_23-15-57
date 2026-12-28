// The WebGPU proof's judge (quality pass 27). Made-up records: this proves how two legs are compared, not that any GPU passed.
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PROOF_BARS, PROOF_STALL_MS, isProofRecord, judgeProofPair, proofExitCode, proofLegUrl, proofMarkdown, stallCount,
  type ProofRecord,
} from './webgpuProof';

const frames = (n: number, ms: number) => Array.from({ length: n }, () => ms);
const rec = (o: Partial<ProofRecord> = {}): ProofRecord => ({
  version: 1, mode: 'threepoint', engine: { backend: 'webgl2', asked: 'webgl', note: 'default' }, route: null,
  tier: 'desktop', backing: '1280x800', dpr: 1, seconds: 10, intervalsMs: frames(600, 16.7),
  drawsP50: 80, drawsMax: 90, activeMeshes: 60, textures: 40, textureMb: 100, heapMb: null,
  effectsBefore: 30, effectsAfter: 30, deviceLost: 0, glslBlocked: {}, hitch: null, ...o,
});
const gpu = (o: Partial<ProofRecord> = {}): ProofRecord => rec({
  engine: { backend: 'webgpu', asked: 'route', note: 'WebGPU route on Apple M2' },
  route: { backend: 'webgpu', reason: 'webgpu', detail: 'WebGPU route on Apple M2', adapter: 'apple metal-3', probe: 'ok' }, ...o,
});

describe('judgeProofPair', () => {
  it('pass: WebGPU ran, both legs long enough, every bar held', () => {
    const v = judgeProofPair(rec(), gpu());
    expect(v.verdict).toBe('pass');
    expect(v.checks.every((c) => c.ok === true)).toBe(true);
    expect(v.checks.map((c) => c.name)).toEqual([
      'frame rate (the #53 bar)', 'p95 frame time', 'average frame rate', 'stalls (shader compiles show here)', 'draw calls',
      'texture memory (an estimate)', 'the device held', 'nothing was kept off',
    ]);
  });

  it('not-run is never a pass: the WebGPU leg fell back, the control was not WebGL, the tiers differ, the modes differ', () => {
    const fell = judgeProofPair(rec(), rec({ engine: { backend: 'webgl2', asked: 'route', note: 'WebGPU route off' }, route: { backend: 'webgl', reason: 'probe', detail: 'this device gave no WebGPU adapter', adapter: '', probe: 'no-adapter' } }));
    expect(fell.verdict).toBe('not-run');
    expect(fell.why).toMatch(/ran webgl2: this device gave no WebGPU adapter/);
    expect(judgeProofPair(gpu(), gpu()).verdict).toBe('not-run');
    expect(judgeProofPair(rec({ engine: null }), gpu()).verdict).toBe('not-run');
    expect(judgeProofPair(rec({ tier: 'high' }), gpu()).why).toMatch(/different tiers/);
    expect(judgeProofPair(rec({ mode: 'onevone' }), gpu()).why).toMatch(/different modes/);
    expect(proofExitCode([fell])).toBe(2);
  });

  it('no-data: a leg shorter than the minimum is not judged', () => {
    expect(judgeProofPair(rec(), gpu({ intervalsMs: frames(120, 16.7) })).verdict).toBe('no-data');
    expect(judgeProofPair(rec({ intervalsMs: [] }), gpu()).verdict).toBe('no-data');
  });

  it('fail: each bar, alone', () => {
    const failed = (g: ProofRecord, c = rec()) => { const v = judgeProofPair(c, g); expect(v.verdict).toBe('fail'); return v.checks.filter((x) => x.ok === false).map((x) => x.name); };
    // slower on p95 only: 6 % of frames at 30 ms (the average stays inside 5 %)
    expect(failed(gpu({ intervalsMs: [...frames(564, 16.2), ...frames(36, 30)] }))).toEqual(['p95 frame time']);
    expect(failed(gpu({ intervalsMs: frames(600, 18.5) }))).toContain('average frame rate');
    expect(failed(gpu({ intervalsMs: [...frames(597, 16.7), 60, 70, 80] }))).toEqual(['stalls (shader compiles show here)']);
    expect(failed(gpu({ drawsMax: 100 }))).toEqual(['draw calls']);
    expect(failed(gpu({ textureMb: 126 }))).toEqual(['texture memory (an estimate)']);
    expect(failed(gpu({ deviceLost: 1 }))).toEqual(['the device held']);
    expect(failed(gpu({ intervalsMs: frames(600, 50) }), rec({ intervalsMs: frames(600, 50) }))).toContain('frame rate (the #53 bar)');
  });

  it('the bars are relative: a WebGPU leg as slow as its own control is not failed for being slow', () => {
    const v = judgeProofPair(rec({ intervalsMs: frames(600, 33.3) }), gpu({ intervalsMs: frames(600, 33.3) }));
    expect(v.verdict).toBe('pass');
    expect(v.checks[0].detail).toMatch(/30\.0 fps/);
  });

  it('review: nothing broke but an effect was kept off under WebGPU, so a person looks', () => {
    const v = judgeProofPair(rec(), gpu({ glslBlocked: { 'the heat haze over fire and lava': 1 } }));
    expect(v.verdict).toBe('review');
    expect(v.checks.at(-1)).toMatchObject({ ok: null });
    expect(v.checks.at(-1)!.detail).toMatch(/the heat haze over fire and lava/);
    expect(proofExitCode([v])).toBe(2);
  });

  it('the stall line reports the shaders compiled during play on both legs', () => {
    const v = judgeProofPair(rec({ effectsAfter: 31 }), gpu({ effectsAfter: 37 }));
    expect(v.checks[3].detail).toMatch(/shaders compiled during play: WebGPU 7, WebGL 1/);
  });
});

describe('the small parts', () => {
  it('the bars are pinned (assumptions: a change is a decision)', () => {
    expect(DEFAULT_PROOF_BARS).toEqual({ p95Slack: 1.1, fpsSlack: 0.05, extraStalls: 2, drawSlack: 1.1, textureSlack: 1.25, minFrames: 300 });
    expect(PROOF_STALL_MS).toBe(50);
    expect(stallCount([16, 49.9, 50, 120, NaN])).toBe(2);
  });
  it('the two legs differ only in the engine ask; both publish the recorder and pin the tier', () => {
    const a = proofLegUrl('http://127.0.0.1:3000/', '/dev/mode/{mode}?agent=1&perf=off', 'threepoint', 'webgl', 'desktop');
    const b = proofLegUrl('http://127.0.0.1:3000/', '/dev/mode/{mode}?agent=1&perf=off', 'threepoint', 'webgpu', 'desktop');
    expect(a).toBe('http://127.0.0.1:3000/dev/mode/threepoint?agent=1&perf=off&engine=webgl&gpuproof=1&tier=desktop');
    expect(b).toBe('http://127.0.0.1:3000/dev/mode/threepoint?agent=1&perf=off&engine=route&gpuproof=1&tier=desktop');
    expect(() => proofLegUrl('127.0.0.1', '/dev/mode/{mode}', 'x', 'webgl', '')).toThrow();
  });
  it('the exit code: 0 only when every mode passed; 1 on a fail; 2 otherwise, and for an empty run', () => {
    const pass = judgeProofPair(rec(), gpu()), fail = judgeProofPair(rec(), gpu({ deviceLost: 2 }));
    expect(proofExitCode([pass])).toBe(0);
    expect(proofExitCode([pass, fail])).toBe(1);
    expect(proofExitCode([])).toBe(2);
  });
  it('the report names the machine, or says it was not named', () => {
    const md = proofMarkdown([judgeProofPair(rec(), gpu())], { at: '2026-12-23', machine: '', tier: 'desktop', seconds: 30 });
    expect(md).toMatch(/NOT NAMED/);
    expect(md).toMatch(/## threepoint: PASS/);
    expect(md).toMatch(/Every bar is an assumption/);
    expect(isProofRecord(rec())).toBe(true);
    expect(isProofRecord({ version: 2 })).toBe(false);
  });
});
