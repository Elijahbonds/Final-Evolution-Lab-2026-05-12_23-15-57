// loudnessProof — THE JUDGE OF A LOUDNESS CAPTURE (quality pass 30, wave 8; plan item #36; docs/QA-GATE-RUNBOOK.md "Loudness").
//
// The plan: "Target master loudness −16 LUFS integrated, true peak at or under −1 dBTP … Proof: a measured capture of a full
// session reports the loudness values; no effect is louder than the coach voice." The page records its own master (and, when
// asked, its four stems) with lib/audio/loudnessTap and hands back a LoudnessRecord. This file reads one record against the
// plan's numbers (lib/audio/mixOrder holds them) and says pass, fail, or that nothing could be judged.
//
// Pure: a record in, a verdict out. No audio, no DOM, no file.
//
// NOTHING HERE HAS BEEN RUN ON A REAL CAPTURE. The target and the peak are the plan's. The ±1 LU tolerance is pass 3's
// (mixOrder.MASTER_LUFS_TOLERANCE). LOUDNESS_MIN_SEC is this file's, and an assumption.
import type { LoudnessRecord } from '../audio/loudnessTap';
import { MASTER_LUFS_TOLERANCE, MASTER_MAX_TRUE_PEAK_DBTP, MASTER_TARGET_LUFS, MIX_ORDER, masterOnTarget } from '../audio/mixOrder';
import { shotUrl } from './shotPlan';

/** assumption: a capture shorter than this is not a session. An integrated reading of a few seconds is whatever played then. */
export const LOUDNESS_MIN_SEC = 30;

export type LoudnessVerdictWord = 'pass' | 'fail' | 'no-data' | 'not-run';
export interface LoudnessCheck { name: string; ok: boolean | null; detail: string }
export interface LoudnessVerdict { mode: string; verdict: LoudnessVerdictWord; why: string; checks: LoudnessCheck[]; lufs: number | null; truePeakDb: number | null; seconds: number }

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const f1 = (v: number): string => v.toFixed(1);

/** Pure: is this the shape the page's recorder hands back? (A file read back from disk has null where a silence read −∞.) */
export function isLoudnessRecord(v: unknown): v is LoudnessRecord {
  const r = v as LoudnessRecord | null;
  return !!r && typeof r === 'object' && r.version === 1 && typeof r.contextState === 'string' && typeof r.sampleRate === 'number'
    && typeof r.stems === 'object' && r.stems !== null && Array.isArray(r.violations) && Array.isArray(r.stemsRecorded);
}

/**
 * Pure: one capture against the plan.
 *   not-run   no record, no master, or the audio never ran (no gesture reached the page): nothing was recorded
 *   no-data   too short to be a session, or silent (sound off, or nothing played): a number exists and means nothing
 *   fail      the loudness is off the target by more than the tolerance, the true peak is over the limit, or a lower tier of
 *             the mix order measured louder than a higher one
 *   pass      all three hold. The order is judged only when the stems were recorded and at least two were not silent;
 *             without them the order check reads "not measured" and the verdict rests on the master alone.
 */
export function judgeLoudness(mode: string, rec: LoudnessRecord | null | undefined, minSec: number = LOUDNESS_MIN_SEC): LoudnessVerdict {
  const base = { mode, checks: [] as LoudnessCheck[], lufs: null as number | null, truePeakDb: null as number | null, seconds: 0 };
  if (!rec || !isLoudnessRecord(rec)) return { ...base, verdict: 'not-run', why: 'the page handed back no record' };
  if (rec.contextState !== 'running') return { ...base, verdict: 'not-run', why: `the audio context was "${rec.contextState}", not running: nothing was recorded (the page needs one real press, or the browser flag that lets audio start without one)` };
  const m = rec.master;
  if (!m) return { ...base, verdict: 'not-run', why: 'no sample reached the recorder' };
  const seconds = fin(m.durationSec) ? m.durationSec : 0;
  const lufs = fin(m.lufs) ? m.lufs : null, peak = fin(m.truePeakDb) ? m.truePeakDb : null;
  const got = { ...base, lufs, truePeakDb: peak, seconds };
  if (seconds < minSec) return { ...got, verdict: 'no-data', why: `${f1(seconds)} s recorded; a session is at least ${minSec} s` };
  if (lufs === null || peak === null || !(m.gatedBlocks > 0)) return { ...got, verdict: 'no-data', why: 'the capture is silent (sound switched off, or nothing played)' };

  const on = masterOnTarget({ lufs, truePeakDb: peak });
  const checks: LoudnessCheck[] = [
    { name: 'integrated loudness', ok: on.loudness, detail: `${f1(lufs)} LUFS against ${MASTER_TARGET_LUFS} LUFS, within ${MASTER_LUFS_TOLERANCE} LU` },
    { name: 'true peak', ok: on.peak, detail: `${f1(peak)} dBTP against at most ${MASTER_MAX_TRUE_PEAK_DBTP} dBTP` },
  ];
  const stems = MIX_ORDER.filter((t) => fin(rec.stems[t.bus])).map((t) => `${t.bus} ${f1(rec.stems[t.bus] as number)}`);
  if (stems.length >= 2) {
    checks.push({
      name: 'mix order', ok: rec.violations.length === 0,
      detail: rec.violations.length
        ? rec.violations.map((x) => `${x.louder} is ${f1(x.byLu)} LU louder than ${x.than}`).join('; ')
        : `in order (LUFS: ${stems.join(', ')})`,
    });
  } else {
    checks.push({ name: 'mix order', ok: null, detail: rec.stemsRecorded.length ? `not measured: ${stems.length} of the ${rec.stemsRecorded.length} recorded stems made a sound (no voice line in the capture reads here)` : 'not measured: the stems were not recorded (run with --stems)' });
  }
  if (!rec.full) checks.push({ name: 'length', ok: null, detail: `stopped early: ${f1(seconds)} s of the ${f1(rec.askedSec)} s asked for` });
  const bad = checks.filter((c) => c.ok === false);
  return {
    ...got, checks,
    verdict: bad.length ? 'fail' : 'pass',
    why: bad.length ? bad.map((c) => `${c.name}: ${c.detail}`).join(' · ') : `${f1(lufs)} LUFS, ${f1(peak)} dBTP over ${f1(seconds)} s`,
  };
}

/** Pure: the mode's page with the recorder asked for. */
export function loudnessUrl(baseUrl: string, routeTemplate: string, mode: string): string {
  const u = new URL(shotUrl(baseUrl, routeTemplate, mode));
  u.searchParams.set('loudness', '1');
  return u.toString();
}

/** Pure: the run's exit code. 0 every mode passed · 1 one failed · 2 one could not be judged (no data, or it did not run). */
export function loudnessExitCode(verdicts: readonly LoudnessVerdict[]): 0 | 1 | 2 {
  if (!verdicts.length) return 2;
  if (verdicts.some((v) => v.verdict === 'fail')) return 1;
  return verdicts.every((v) => v.verdict === 'pass') ? 0 : 2;
}

/** Pure: the report a person reads. */
export function loudnessMarkdown(verdicts: readonly LoudnessVerdict[], meta: { at: string; machine: string; seconds: number; played: string }): string {
  const lines = [
    '# Loudness capture', '',
    `${meta.at} · machine: ${meta.machine || 'NOT NAMED'} · ${meta.seconds} s a mode · ${meta.played}`, '',
    `Target: ${MASTER_TARGET_LUFS} LUFS integrated (within ${MASTER_LUFS_TOLERANCE} LU), true peak at most ${MASTER_MAX_TRUE_PEAK_DBTP} dBTP, voice over effects over music and crowd.`,
    'What is measured is the game\'s own mix (SoundKit\'s master, after its limiter). Sound that does not play through it is not in the number.', '',
  ];
  for (const v of verdicts) {
    lines.push(`## ${v.mode}: ${v.verdict.toUpperCase()}`, '', v.why, '');
    for (const c of v.checks) lines.push(`- ${c.ok === true ? 'ok' : c.ok === false ? 'FAIL' : 'NOTE'} · ${c.name}: ${c.detail}`);
    if (v.checks.length) lines.push('');
  }
  return lines.join('\n') + '\n';
}
