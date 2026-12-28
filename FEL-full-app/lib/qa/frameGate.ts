// frameGate — THE FRAME-RATE BAR OF THE QA GATE, as numbers (quality pass 8, plan #53; docs/QA-GATE-RUNBOOK.md).
//
// Plan #53: "Hold 60 fps where the phone allows, with 30 fps as the floor, using the existing quality ladder. Proof:
// frame-time captures on a 3–4-year-old phone class device." The ladder is lib/babylon/core/PerfGovernor.ts (the policy)
// applied by perfGuard.ts, mounted once in ModeHarness for every mode: nothing here changes it. This file is the JUDGE of a
// capture: a list of frame intervals (any recorder), or the owner's PERF tab "Copy report" text (perfReadout.readoutReport)
// pasted from a real phone.
//
// Pure: numbers and strings in, a verdict out. No Babylon, no DOM.

/** Plan #53: the target and the floor. Not guesses: the plan's words, and the governor's two caps (PerfGovernor FpsCap). */
export const FPS_TARGET = 60;
export const FPS_FLOOR = 30;
/** A frame is LATE past its target × this: PerfMonitor's LONG_FRAME_HEADROOM and the governor's lateFactor (1.35). */
export const LATE_FACTOR = 1.35;
/** assumption: a capture "holds" a rate when its average is within 5 % of it (59.94 Hz panels, timer rounding). */
export const HOLD_SLACK = 0.05;
/** assumption: the share of late frames a passing capture may carry. The governor calls a window slow past 12 %
 *  (DEFAULT_GOVERNOR.slowMissRate); a capture that passes must sit under the same line. */
export const MAX_LATE_SHARE = 0.12;
/** assumption: a single frame this long is a visible freeze and fails the capture whatever the average says
 *  (docs/PHONE-PERF-CHECK.md: "a visible stutter is over ~50 ms"; 250 ms is five of those in one frame). */
export const FREEZE_MS = 250;

export interface FrameSummary {
  frames: number;
  fps: number;
  p50: number;
  p95: number;
  worstMs: number;
  /** Share of frames later than a 60 fps frame × LATE_FACTOR, and than a 30 fps frame × LATE_FACTOR. */
  lateAt60: number;
  lateAt30: number;
}

function nearestRank(sorted: readonly number[], q: number): number {
  if (!sorted.length) return NaN;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))];
}

/** Pure: a capture's intervals (ms between rendered frames) → its summary. Non-finite and non-positive entries are dropped. */
export function summariseFrames(intervalsMs: readonly number[]): FrameSummary {
  const v = intervalsMs.filter((x) => Number.isFinite(x) && x > 0);
  const s = [...v].sort((a, b) => a - b);
  const total = v.reduce((a, b) => a + b, 0);
  const late = (fps: number) => (v.length ? v.filter((x) => x > (1000 / fps) * LATE_FACTOR).length / v.length : 0);
  return {
    frames: v.length,
    fps: total > 0 ? (v.length * 1000) / total : 0,
    p50: nearestRank(s, 0.5),
    p95: nearestRank(s, 0.95),
    worstMs: s.length ? s[s.length - 1] : NaN,
    lateAt60: late(FPS_TARGET),
    lateAt30: late(FPS_FLOOR),
  };
}

/** 'target' = held 60; 'floor' = held 30 (the plan's floor: a pass, said as such); 'fail' = under the floor. */
export type FrameVerdict = 'target' | 'floor' | 'fail' | 'no-data';

/** assumption: a capture shorter than this many frames is not a capture (10 s at 30 fps). */
export const MIN_CAPTURE_FRAMES = 300;

export function frameVerdict(s: FrameSummary, minFrames = MIN_CAPTURE_FRAMES): { verdict: FrameVerdict; why: string } {
  if (!(s.frames >= minFrames)) return { verdict: 'no-data', why: `${s.frames} frames: a capture needs at least ${minFrames}` };
  if (s.worstMs >= FREEZE_MS) return { verdict: 'fail', why: `a ${Math.round(s.worstMs)} ms frame (a freeze is ${FREEZE_MS} ms or more)` };
  if (s.fps >= FPS_TARGET * (1 - HOLD_SLACK) && s.lateAt60 <= MAX_LATE_SHARE) return { verdict: 'target', why: `${s.fps.toFixed(1)} fps, ${(s.lateAt60 * 100).toFixed(1)} % late at 60` };
  if (s.fps >= FPS_FLOOR * (1 - HOLD_SLACK) && s.lateAt30 <= MAX_LATE_SHARE) return { verdict: 'floor', why: `${s.fps.toFixed(1)} fps, ${(s.lateAt30 * 100).toFixed(1)} % late at 30` };
  return { verdict: 'fail', why: `${s.fps.toFixed(1)} fps, ${(s.lateAt30 * 100).toFixed(1)} % late at 30: under the ${FPS_FLOOR} fps floor` };
}

// ── the owner's PERF tab report (lib/babylon/core/perfReadout.ts readoutReport) ────────────────────────────────────────────
export interface PhoneReport {
  at: string;
  modeId: string;
  phase: string;
  path: string;
  os: string;
  tier: string;
  dpr: number;
  backing: string;
  fps: number;
  frameP50: number;
  frameP95: number;
  worstMs: number;
  frames: number;
  stalls: number;
  cpuP50: number;
  cpuP95: number;
  draws: number;
  drawsMax: number;
  activeMeshes: number;
  textureMb: number;
  /** null: the report said '-' (not reached). */
  readyPageMs: number | null;
  playPageMs: number | null;
  /** null: 'perf guard off'. cap null: 'off'. */
  guard: { cap: number | null; level: number } | null;
}

const num = (s: string | undefined): number => (s === undefined ? NaN : Number(s));
const secs = (s: string | undefined): number | null => (s === undefined || s === '-' ? null : Math.round(Number(s.replace(/\s*s$/, '')) * 1000));

/** Pure: every "FEL perf report" block in a pasted text. A block that does not parse is returned in `bad` (never dropped silently). */
export function parsePerfReports(text: string): { reports: PhoneReport[]; bad: string[] } {
  const blocks = text.split(/(?=^FEL perf report · )/m).filter((b) => b.startsWith('FEL perf report · '));
  const reports: PhoneReport[] = [];
  const bad: string[] = [];
  for (const b of blocks) {
    const at = b.match(/^FEL perf report · (.+)$/m)?.[1]?.trim() ?? '';
    const mode = b.match(/^mode (\S+) · phase (\S+) · page (.*)$/m);
    const dev = b.match(/^device (.*?) · gpu .* · tier (\S+) · dpr ([\d.]+) · backing (\S+)/m);
    const fr = b.match(/^fps ([\d.]+) · frame p50 ([\d.]+) ms · p95 ([\d.]+) ms · worst (\d+) ms · over (\d+) frames · stalls over 1 s: (\d+)/m);
    const cpu = b.match(/^cpu per frame p50 ([\d.]+) ms · p95 ([\d.]+) ms/m);
    const dr = b.match(/^draw calls (\d+) \(max (\d+)\) · active meshes (\d+) of (\d+)/m);
    const tx = b.match(/^textures (\d+) · about (\d+) MB/m);
    const rd = b.match(/^READY (-|[\d.]+ s) after the mode started · (-|[\d.]+ s) after the page opened.*? · first play (-|[\d.]+ s) after the page opened/m);
    const gd = b.match(/^perf guard cap (\S+) · level (\d+)/m);
    if (!mode || !dev || !fr || !dr || !tx) { bad.push(b.split('\n')[0]); continue; }
    reports.push({
      at, modeId: mode[1], phase: mode[2], path: mode[3].trim(),
      os: dev[1], tier: dev[2], dpr: num(dev[3]), backing: dev[4],
      fps: num(fr[1]), frameP50: num(fr[2]), frameP95: num(fr[3]), worstMs: num(fr[4]), frames: num(fr[5]), stalls: num(fr[6]),
      cpuP50: num(cpu?.[1]), cpuP95: num(cpu?.[2]),
      draws: num(dr[1]), drawsMax: num(dr[2]), activeMeshes: num(dr[3]),
      textureMb: num(tx[2]),
      readyPageMs: secs(rd?.[2]), playPageMs: secs(rd?.[3]),
      guard: gd ? { cap: gd[1] === 'off' ? null : Number(gd[1]), level: Number(gd[2]) } : null,
    });
  }
  return { reports, bad };
}

/** The per-mode limits a report is held to (lib/qa/modeBudgets.ts builds these from mobileBudget.json). */
export interface ReportLimits { drawCalls: number; activeMeshes: number; textureMb: number; readyMs: number }

export interface ReportCheck { name: string; ok: boolean | null; detail: string }
export interface ReportVerdict { modeId: string; verdict: 'pass-60' | 'pass-30' | 'fail' | 'unproven'; checks: ReportCheck[] }

/**
 * Pure: one phone report against the gate. `limits` null = the mode has no budget row (the budget checks read 'unproven').
 * The readout's window is the last ~5 s of the phase (300 frames at 60), so the frame bar here uses fps, p95 and worst,
 * the three figures the report carries.
 */
export function judgePhoneReport(r: PhoneReport, limits: ReportLimits | null): ReportVerdict {
  const checks: ReportCheck[] = [];
  const add = (name: string, ok: boolean | null, detail: string) => { checks.push({ name, ok, detail }); };
  add('phone tier', r.tier === 'mobile', `tier ${r.tier} (a phone proof is on the mobile tier)`);
  add('in play', r.phase === 'playing', `phase ${r.phase} (copy the report while playing)`);
  add('enough frames', r.frames >= 150, `${r.frames} frames in the window (assumption: 150 or more)`);
  const at60 = r.fps >= FPS_TARGET * (1 - HOLD_SLACK) && r.frameP95 <= (1000 / FPS_TARGET) * LATE_FACTOR;
  const at30 = r.fps >= FPS_FLOOR * (1 - HOLD_SLACK) && r.frameP95 <= (1000 / FPS_FLOOR) * LATE_FACTOR;
  add('frame rate', at60 || at30, `${r.fps} fps, p95 ${r.frameP95} ms (60 target, 30 floor)`);
  add('no freeze', r.stalls === 0 && r.worstMs < FREEZE_MS, `worst ${r.worstMs} ms, stalls over 1 s: ${r.stalls}`);
  if (limits) {
    add('draw calls', r.drawsMax <= limits.drawCalls, `max ${r.drawsMax} of ${limits.drawCalls}`);
    add('active meshes', r.activeMeshes <= limits.activeMeshes, `${r.activeMeshes} of ${limits.activeMeshes}`);
    add('texture memory', r.textureMb <= limits.textureMb, `about ${r.textureMb} MB of ${limits.textureMb}`);
    add('first play', r.playPageMs === null ? null : r.playPageMs <= limits.readyMs, r.playPageMs === null ? 'not in the report (open the link fresh)' : `${(r.playPageMs / 1000).toFixed(1)} s of ${(limits.readyMs / 1000).toFixed(0)} s`);
  } else {
    add('budget row', null, `no budget row for "${r.modeId}" in lib/babylon/config/mobileBudget.json`);
  }
  const failed = checks.some((c) => c.ok === false);
  const open = checks.some((c) => c.ok === null);
  return { modeId: r.modeId, verdict: failed ? 'fail' : open ? 'unproven' : at60 ? 'pass-60' : 'pass-30', checks };
}
