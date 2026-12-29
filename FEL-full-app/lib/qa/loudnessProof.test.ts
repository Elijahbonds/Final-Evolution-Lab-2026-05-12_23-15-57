// The loudness capture's judge (quality pass 30, wave 8). Made-up records: this proves how a capture is read against the plan's
// target, not that the game's mix meets it.
import { describe, expect, it } from 'vitest';
import type { LoudnessRecord } from '../audio/loudnessTap';
import { MASTER_LUFS_TOLERANCE, MASTER_MAX_TRUE_PEAK_DBTP, MASTER_TARGET_LUFS } from '../audio/mixOrder';
import { LOUDNESS_MIN_SEC, isLoudnessRecord, judgeLoudness, loudnessExitCode, loudnessMarkdown, loudnessUrl } from './loudnessProof';

const rec = (o: Partial<LoudnessRecord> = {}, m: Partial<NonNullable<LoudnessRecord['master']>> = {}): LoudnessRecord => ({
  version: 1, contextState: 'running', sampleRate: 48000, askedSec: 120, full: true,
  master: { lufs: -16.2, truePeakDb: -2.5, samplePeakDb: -3, durationSec: 120, blocks: 1197, gatedBlocks: 1100, onTarget: { loudness: true, peak: true }, targetLufs: -16, maxTruePeakDb: -1, ...m },
  stems: {}, stemsRecorded: [], violations: [], ...o,
});

describe('judgeLoudness', () => {
  it('the plan numbers are the ones judged against', () => {
    expect([MASTER_TARGET_LUFS, MASTER_MAX_TRUE_PEAK_DBTP]).toEqual([-16, -1]);
  });

  it('pass: on the target, under the peak; without stems the order reads not measured', () => {
    const v = judgeLoudness('onevone', rec());
    expect(v.verdict).toBe('pass');
    expect(v.checks.map((c) => [c.name, c.ok])).toEqual([['integrated loudness', true], ['true peak', true], ['mix order', null]]);
    expect(v.lufs).toBe(-16.2);
    expect(v.truePeakDb).toBe(-2.5);
  });

  it('fail: too loud, too quiet, or over the peak, each named', () => {
    expect(judgeLoudness('m', rec({}, { lufs: MASTER_TARGET_LUFS + MASTER_LUFS_TOLERANCE + 0.1 })).verdict).toBe('fail');
    expect(judgeLoudness('m', rec({}, { lufs: MASTER_TARGET_LUFS - MASTER_LUFS_TOLERANCE - 0.1 })).verdict).toBe('fail');
    expect(judgeLoudness('m', rec({}, { lufs: MASTER_TARGET_LUFS + MASTER_LUFS_TOLERANCE })).verdict).toBe('pass');
    const peak = judgeLoudness('m', rec({}, { truePeakDb: -0.4 }));
    expect(peak.verdict).toBe('fail');
    expect(peak.why).toMatch(/^true peak: -0\.4 dBTP/);
    expect(judgeLoudness('m', rec({}, { truePeakDb: MASTER_MAX_TRUE_PEAK_DBTP })).verdict).toBe('pass');
  });

  it('the order: judged when two stems made a sound; an effect over the voice fails it', () => {
    const inOrder = judgeLoudness('m', rec({ stems: { voice: -18, sfx: -22, music: -27 }, stemsRecorded: ['voice', 'sfx', 'music', 'crowd'] }));
    expect(inOrder.verdict).toBe('pass');
    expect(inOrder.checks.find((c) => c.name === 'mix order')).toMatchObject({ ok: true });
    const out = judgeLoudness('m', rec({ stems: { voice: -24, sfx: -18 }, stemsRecorded: ['voice', 'sfx', 'music', 'crowd'], violations: [{ louder: 'sfx', than: 'voice', byLu: 6 }] }));
    expect(out.verdict).toBe('fail');
    expect(out.why).toContain('sfx is 6.0 LU louder than voice');
    const one = judgeLoudness('m', rec({ stems: { sfx: -20 }, stemsRecorded: ['voice', 'sfx', 'music', 'crowd'] }));
    expect(one.verdict).toBe('pass');
    expect(one.checks.find((c) => c.name === 'mix order')).toMatchObject({ ok: null });
  });

  it('no-data, never a pass: too short, or silent', () => {
    expect(judgeLoudness('m', rec({}, { durationSec: LOUDNESS_MIN_SEC - 1 })).verdict).toBe('no-data');
    expect(judgeLoudness('m', rec({}, { lufs: -Infinity, gatedBlocks: 0 })).verdict).toBe('no-data');
    expect(judgeLoudness('m', rec({}, { lufs: null as unknown as number })).verdict).toBe('no-data');   // -Infinity read back from a JSON file
    expect(judgeLoudness('m', rec({}, { gatedBlocks: 0 })).verdict).toBe('no-data');
  });

  it('not-run, never a pass: no record, no master, or the audio never ran', () => {
    expect(judgeLoudness('m', null).verdict).toBe('not-run');
    expect(judgeLoudness('m', { nope: 1 } as unknown as LoudnessRecord).verdict).toBe('not-run');
    expect(judgeLoudness('m', rec({ master: null })).verdict).toBe('not-run');
    const parked = judgeLoudness('m', rec({ contextState: 'suspended' }));
    expect(parked.verdict).toBe('not-run');
    expect(parked.why).toContain('suspended');
  });

  it('a capture stopped early says so, and is still judged if it is long enough', () => {
    const v = judgeLoudness('m', rec({ full: false, askedSec: 120 }, { durationSec: 45 }));
    expect(v.verdict).toBe('pass');
    expect(v.checks.find((c) => c.name === 'length')).toMatchObject({ ok: null });
  });
});

describe('the script helpers', () => {
  it('isLoudnessRecord', () => {
    expect(isLoudnessRecord(rec())).toBe(true);
    expect(isLoudnessRecord(JSON.parse(JSON.stringify(rec({}, { lufs: -Infinity }))))).toBe(true);
    for (const bad of [null, 1, {}, { version: 2 }, { ...rec(), violations: null }]) expect(isLoudnessRecord(bad)).toBe(false);
  });

  it('the url asks for the recorder and keeps the route own flags', () => {
    expect(loudnessUrl('http://127.0.0.1:3000/', '/dev/mode/{mode}?agent=1&perf=off', 'onevone')).toBe('http://127.0.0.1:3000/dev/mode/onevone?agent=1&perf=off&loudness=1');
    expect(() => loudnessUrl('127.0.0.1:3000', '/dev/mode/{mode}', 'onevone')).toThrow();
  });

  it('exit codes: 0 all passed, 1 any failed, 2 anything that could not be judged or nothing at all', () => {
    const pass = judgeLoudness('a', rec()), fail = judgeLoudness('b', rec({}, { truePeakDb: 0 })), none = judgeLoudness('c', null);
    expect(loudnessExitCode([pass])).toBe(0);
    expect(loudnessExitCode([pass, fail, none])).toBe(1);
    expect(loudnessExitCode([pass, none])).toBe(2);
    expect(loudnessExitCode([])).toBe(2);
  });

  it('the report names the target, each mode and whether anyone played', () => {
    const md = loudnessMarkdown([judgeLoudness('onevone', rec()), judgeLoudness('football', null)], { at: '2026-12-28T00:00:00Z', machine: '', seconds: 120, played: 'NOBODY PLAYED' });
    expect(md).toContain('## onevone: PASS');
    expect(md).toContain('## football: NOT-RUN');
    expect(md).toContain('-16 LUFS');
    expect(md).toContain('NOT NAMED');
    expect(md).toContain('NOBODY PLAYED');
  });
});
