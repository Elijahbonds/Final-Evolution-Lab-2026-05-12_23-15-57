// webgpuProof — THE JUDGE OF A WEBGPU PROOF RUN (quality pass 27, audit Phase 16; docs/QA-GATE-RUNBOOK.md "WebGPU proof").
//
// A proof is one mode played twice on the SAME machine, the same tier, the same seed: once on WebGL (the control) and once
// on the WebGPU route. Each leg hands back a ProofRecord (the page's own recorder: lib/babylon/core/webgpuRoute/proofHook.ts)
// and one screenshot. This file compares the two records. The screenshots are compared by the tool that already exists
// (scripts/qa/diff-shots.mts), with the WebGL frames as the approved set.
//
// Pure: records in, a verdict out. No Babylon, no DOM, no file.
//
// EVERY BAR BELOW IS AN ASSUMPTION. None was tuned on a real capture: the session that wrote this had no GPU.
import { frameVerdict, summariseFrames, MIN_CAPTURE_FRAMES, type FrameSummary } from './frameGate';
import { shotUrl } from './shotPlan';

export type ProofLeg = 'webgl' | 'webgpu';

export interface ProofRecord {
  version: 1;
  mode: string;
  /** What the engine line says (createEngine.engineChoice). */
  engine: { backend: string; asked: string | null; note: string } | null;
  /** What the route decided (null on a page where it was never asked: the WebGL leg). */
  route: { backend: string; reason: string; detail: string; adapter: string; probe: string | null } | null;
  tier: string;
  backing: string;
  dpr: number;
  seconds: number;
  /** ms between rendered frames, in order, over the recording. */
  intervalsMs: number[];
  drawsP50: number;
  drawsMax: number;
  activeMeshes: number;
  textures: number;
  /** An estimate (perfReadout.textureBytes): the browser reports no GPU memory. */
  textureMb: number;
  /** Chrome only. */
  heapMb: number | null;
  /** Shader programs the engine holds, before and after the recording: the rise is what compiled during play. */
  effectsBefore: number;
  effectsAfter: number;
  deviceLost: number;
  /** Effects kept off because they are GLSL only (webgpuRoute/glslGuard.ts), by name. */
  glslBlocked: Record<string, number>;
  /** window.__FEL_HITCH__.report(), when the page published it. */
  hitch: unknown;
}

/** assumption: a frame this long during play is a stall someone sees (docs/PHONE-PERF-CHECK.md: "a visible stutter is over ~50 ms"). */
export const PROOF_STALL_MS = 50;

export interface ProofBars {
  /** assumption: WebGPU's p95 frame time may be at most this × WebGL's. */
  p95Slack: number;
  /** assumption: WebGPU's average frame rate may be at most this share under WebGL's. */
  fpsSlack: number;
  /** assumption: WebGPU may show at most this many more stall frames than WebGL over the same recording. */
  extraStalls: number;
  /** assumption: WebGPU's highest draw-call count may be at most this × WebGL's. */
  drawSlack: number;
  /** assumption: WebGPU's texture memory estimate may be at most this × WebGL's. */
  textureSlack: number;
  minFrames: number;
}

export const DEFAULT_PROOF_BARS: ProofBars = { p95Slack: 1.1, fpsSlack: 0.05, extraStalls: 2, drawSlack: 1.1, textureSlack: 1.25, minFrames: MIN_CAPTURE_FRAMES };

export function isProofRecord(x: unknown): x is ProofRecord {
  const r = x as ProofRecord | null;
  return !!r && r.version === 1 && typeof r.mode === 'string' && Array.isArray(r.intervalsMs);
}

/** Pure: frames longer than the stall line. */
export function stallCount(intervalsMs: readonly number[], stallMs = PROOF_STALL_MS): number {
  return intervalsMs.filter((x) => Number.isFinite(x) && x >= stallMs).length;
}

export interface ProofCheck { name: string; ok: boolean | null; detail: string }

export interface ProofVerdict {
  mode: string;
  /**
   * 'pass'    every bar held.
   * 'fail'    a bar broke.
   * 'review'  nothing broke, but a person must look (an effect was kept off under WebGPU, so the picture is not the same).
   * 'not-run' the WebGPU leg did not run WebGPU (the probe, the allow list or the latch said no), or the control was not WebGL. Not a pass, not a fail.
   * 'no-data' a leg is too short to judge.
   */
  verdict: 'pass' | 'fail' | 'review' | 'not-run' | 'no-data';
  why: string;
  checks: ProofCheck[];
  webgl: FrameSummary;
  webgpu: FrameSummary;
}

const f1 = (v: number) => (Number.isFinite(v) ? v.toFixed(1) : '-');

/** Pure: one mode's two legs against the bars. */
export function judgeProofPair(webgl: ProofRecord, webgpu: ProofRecord, bars: ProofBars = DEFAULT_PROOF_BARS): ProofVerdict {
  const a = summariseFrames(webgl.intervalsMs), b = summariseFrames(webgpu.intervalsMs);
  const checks: ProofCheck[] = [];
  const add = (name: string, ok: boolean | null, detail: string) => { checks.push({ name, ok, detail }); };
  const out = (verdict: ProofVerdict['verdict'], why: string): ProofVerdict => ({ mode: webgpu.mode, verdict, why, checks, webgl: a, webgpu: b });

  if (webgl.mode !== webgpu.mode) return out('not-run', `the two records are of different modes (${webgl.mode}, ${webgpu.mode})`);
  if (webgl.engine?.backend === 'webgpu' || !webgl.engine) return out('not-run', `the control leg was not WebGL (engine: ${webgl.engine?.backend ?? 'unknown'})`);
  if (webgpu.engine?.backend !== 'webgpu') {
    return out('not-run', `the WebGPU leg ran ${webgpu.engine?.backend ?? 'an unknown engine'}: ${webgpu.route?.detail ?? webgpu.engine?.note ?? 'no reason recorded'}`);
  }
  if (webgl.tier !== webgpu.tier) return out('not-run', `the legs ran different tiers (${webgl.tier}, ${webgpu.tier}): pin one with --tier`);
  if (a.frames < bars.minFrames || b.frames < bars.minFrames) return out('no-data', `${a.frames} and ${b.frames} frames: each leg needs at least ${bars.minFrames}`);

  const own = frameVerdict(b, bars.minFrames);
  add('frame rate (the #53 bar)', own.verdict !== 'fail', `WebGPU ${own.why}`);
  add('p95 frame time', b.p95 <= a.p95 * bars.p95Slack, `WebGPU ${f1(b.p95)} ms, WebGL ${f1(a.p95)} ms (at most x${bars.p95Slack})`);
  add('average frame rate', b.fps >= a.fps * (1 - bars.fpsSlack), `WebGPU ${f1(b.fps)} fps, WebGL ${f1(a.fps)} fps (at most ${Math.round(bars.fpsSlack * 100)} % under)`);
  const sa = stallCount(webgl.intervalsMs), sb = stallCount(webgpu.intervalsMs);
  add('stalls (shader compiles show here)', sb <= sa + bars.extraStalls,
    `WebGPU ${sb} frames of ${PROOF_STALL_MS} ms or more, WebGL ${sa} (at most ${bars.extraStalls} more); shaders compiled during play: WebGPU ${Math.max(0, webgpu.effectsAfter - webgpu.effectsBefore)}, WebGL ${Math.max(0, webgl.effectsAfter - webgl.effectsBefore)}`);
  add('draw calls', webgpu.drawsMax <= Math.max(1, webgl.drawsMax) * bars.drawSlack, `WebGPU max ${webgpu.drawsMax}, WebGL max ${webgl.drawsMax} (at most x${bars.drawSlack})`);
  add('texture memory (an estimate)', webgpu.textureMb <= Math.max(1, webgl.textureMb) * bars.textureSlack, `WebGPU about ${Math.round(webgpu.textureMb)} MB, WebGL about ${Math.round(webgl.textureMb)} MB (at most x${bars.textureSlack})`);
  add('the device held', webgpu.deviceLost === 0, `device lost ${webgpu.deviceLost} times`);
  const blocked = Object.keys(webgpu.glslBlocked ?? {});
  add('nothing was kept off', blocked.length ? null : true, blocked.length ? `kept off under WebGPU (GLSL only): ${blocked.join(', ')}. The picture is not the same: a person looks.` : 'no effect was kept off');

  const failed = checks.filter((c) => c.ok === false);
  if (failed.length) return out('fail', failed.map((c) => c.name).join('; '));
  if (checks.some((c) => c.ok === null)) return out('review', 'no bar broke, but an effect was kept off under WebGPU');
  return out('pass', 'every bar held (the screenshots are judged by diff-shots)');
}

/** Pure: the page of one leg. The control forces WebGL; the WebGPU leg asks for the route. Both publish the recorder and pin the tier. */
export function proofLegUrl(baseUrl: string, routeTemplate: string, mode: string, leg: ProofLeg, tier: string): string {
  const u = new URL(shotUrl(baseUrl, routeTemplate, mode));
  u.searchParams.set('engine', leg === 'webgpu' ? 'route' : 'webgl');
  u.searchParams.set('gpuproof', '1');
  if (tier) u.searchParams.set('tier', tier);
  return u.toString();
}

/** Pure: the run's exit code. 0 every mode passed · 1 one failed · 2 a person must look, or a leg did not run or was too short. */
export function proofExitCode(verdicts: readonly ProofVerdict[]): 0 | 1 | 2 {
  if (!verdicts.length) return 2;
  if (verdicts.some((v) => v.verdict === 'fail')) return 1;
  return verdicts.every((v) => v.verdict === 'pass') ? 0 : 2;
}

/** Pure: the report a person reads. */
export function proofMarkdown(verdicts: readonly ProofVerdict[], meta: { at: string; machine: string; tier: string; seconds: number }): string {
  const lines = [
    '# WebGPU proof', '',
    `${meta.at} · machine: ${meta.machine || 'NOT NAMED (a proof names the machine)'} · tier ${meta.tier} · ${meta.seconds} s a leg`, '',
    'Every bar is an assumption (lib/qa/webgpuProof.ts). The screenshots are judged separately by scripts/qa/diff-shots.mts.', '',
  ];
  for (const v of verdicts) {
    lines.push(`## ${v.mode}: ${v.verdict.toUpperCase()}`, '', v.why, '');
    for (const c of v.checks) lines.push(`- ${c.ok === true ? 'ok' : c.ok === false ? 'FAIL' : 'LOOK'} · ${c.name}: ${c.detail}`);
    if (v.checks.length) lines.push('');
  }
  return lines.join('\n') + '\n';
}
