// GROUP-SESSIONS (2026-12-26): the default template is the owner's two 25-minute blocks, its stations are approved
// library entries, only what the camera grades is scored, and no coach line has words in it yet.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { reviewMovementOf } from '@/lib/library/demo';
import { GROUP_ROTATE_SEC, GROUP_SESSIONS_ON, GROUP_SKILL_WORK_SEC, GROUP_STRENGTH_WORK_SEC } from './switches';
import { MAX_ATHLETES, MIN_ATHLETES, openVoiceSlots, PLACEHOLDER, stationCounts, stationsOf, templateProblems, voiceLine, withTimings, type SessionTemplate } from './template';
import { SHORT_SESSION } from './templates/short';
import { STATION_CIRCUIT } from './templates/stationCircuit';
import { buildTimeline } from './timeline';

interface Entry { id: string; name: string; pattern: string; family: string; laterality: string; equipment: string[]; review: { status: string } }
function library(): Map<string, Entry> {
  const root = join(process.cwd(), 'data/library');
  const out = new Map<string, Entry>();
  for (const dir of readdirSync(root)) {
    for (const f of readdirSync(join(root, dir))) {
      if (!f.endsWith('.json')) continue;
      const rows = JSON.parse(readFileSync(join(root, dir, f), 'utf8')) as unknown;
      if (Array.isArray(rows)) for (const e of rows) if (e && typeof e === 'object' && typeof (e as Entry).id === 'string') out.set((e as Entry).id, e as Entry);
    }
  }
  return out;
}

describe('the Station circuit template', () => {
  it('is the owner\'s session: two blocks, strength and conditioning then skill, movement and plyometrics, about 25 minutes each', () => {
    expect(templateProblems(STATION_CIRCUIT)).toEqual([]);
    expect(templateProblems(SHORT_SESSION)).toEqual([]);
    expect([MIN_ATHLETES, MAX_ATHLETES]).toEqual([3, 8]);
    expect(STATION_CIRCUIT.parts.map((p) => p.name)).toEqual(['Strength and conditioning', 'Skill, movement and plyometrics']);
    const tl = buildTimeline(STATION_CIRCUIT);
    for (const p of tl.parts) {
      const min = (p.endMs - p.startMs) / 60000;
      expect(min).toBeGreaterThanOrEqual(24);
      expect(min).toBeLessThanOrEqual(26);
    }
    expect(tl.parts.map((p) => (p.endMs - p.startMs) / 1000)).toEqual([1480, 1480]);   // 24:40 each
    expect(tl.totalMs / 1000).toBe(10 + 1480 + 60 + 1480 + 20 + 60);                    // 51:50 with get-ready, the break and the test
    // "5-6 stations, quick rotations": five a block, one set, 20 seconds to move
    expect(STATION_CIRCUIT.parts.map((p) => [p.stations.length, p.setsPerStation, p.rotateSec])).toEqual([[5, 1, 20], [5, 1, 20]]);
    // "Body weight and a band": nothing else is needed anywhere
    expect([...new Set(stationsOf(STATION_CIRCUIT).flatMap((s) => [...s.equipment]))]).toEqual(['band']);
    // it ends on what he tracks: the vertical jump, measured by the phone
    expect([STATION_CIRCUIT.test, STATION_CIRCUIT.finisher]).toEqual([{ stationId: 'jump', seconds: 60 }, null]);
  });

  it('every station is an APPROVED library entry under its own name; a station is camera-graded only where the library says the camera grades it', () => {
    const lib = library();
    expect(lib.size).toBeGreaterThan(4000);
    for (const s of stationsOf(STATION_CIRCUIT)) {
      const e = lib.get(s.libraryId);
      expect(e, s.libraryId).toBeTruthy();
      expect(e!.review.status, s.libraryId).toBe('approved');
      expect(e!.name).toBe(s.name);
      expect([...s.equipment]).toEqual(e!.equipment);
      // the honest line: what the camera cannot grade is not scored, and nothing is marked gradable that is not
      const cam = reviewMovementOf(e as never);
      if (s.grading === 'camera') expect(cam, s.libraryId).toBe(s.movement);
      else { expect(cam, s.libraryId).toBeNull(); expect(s.movement).toBeNull(); }
    }
    expect(stationsOf(STATION_CIRCUIT).map((s) => [s.id, s.grading])).toEqual([
      ['squat', 'camera'], ['pushup', 'camera'], ['hinge', 'camera'], ['lunge', 'camera'], ['climbers', 'none'],
      ['jump', 'jump'], ['broad', 'coach'], ['bound', 'coach'], ['kick', 'coach'], ['stretch', 'none'],
    ]);
    const tl = buildTimeline(STATION_CIRCUIT);
    expect(tl.counts).toEqual([true, true, true, true, false, false, false, false, false, false]);
    expect(tl.measured).toEqual([false, false, false, false, false, true, true, true, true, false]);
  });

  it('a block switched to "not scored" counts nothing, whatever its stations are', () => {
    const [a, b] = STATION_CIRCUIT.parts;
    expect(stationCounts(a, a.stations[0])).toBe(true);
    expect(stationCounts({ scored: false }, a.stations[0])).toBe(false);
    expect(buildTimeline({ ...STATION_CIRCUIT, parts: [a, { ...b, scored: false }] }).measured.slice(5)).toEqual([false, false, false, false, false]);
  });

  it('its timings are the switches file\'s first values, and the feature ships off', () => {
    expect(GROUP_SESSIONS_ON).toBe(0);
    const [a, b] = STATION_CIRCUIT.parts;
    expect([a.workSec, a.rotateSec]).toEqual([GROUP_STRENGTH_WORK_SEC, GROUP_ROTATE_SEC]);
    expect([b.workSec, b.rotateSec]).toEqual([GROUP_SKILL_WORK_SEC, GROUP_ROTATE_SEC]);
    expect([GROUP_STRENGTH_WORK_SEC, GROUP_SKILL_WORK_SEC, GROUP_ROTATE_SEC]).toEqual([40, 30, 20]);
  });

  it('EVERY coach line is a placeholder slot: no words were written for the owner, and none can be shown', () => {
    expect(STATION_CIRCUIT.voice.length).toBe(22);
    for (const v of STATION_CIRCUIT.voice) { expect(v.text).toBe(PLACEHOLDER); expect(v.audioUrl).toBeNull(); }
    expect(openVoiceSlots(STATION_CIRCUIT)).toHaveLength(22);
    for (const when of ['welcome', 'work', 'tenLeft', 'rest', 'rotate', 'roundBreak', 'partBreak', 'test', 'finisher', 'wrap'] as const) expect(voiceLine(STATION_CIRCUIT, when)).toBeNull();
    for (const s of stationsOf(STATION_CIRCUIT)) expect(voiceLine(STATION_CIRCUIT, 'station', s.id)).toBeNull();
    for (const p of STATION_CIRCUIT.parts) expect(voiceLine(STATION_CIRCUIT, 'part', p.id)).toBeNull();
    // a slot the owner has written is shown; one that still holds a marker is not
    const written: SessionTemplate = { ...STATION_CIRCUIT, voice: [{ id: 'w', when: 'work', text: 'Words he wrote.', audioUrl: null }, { id: 'r', when: 'rest', text: 'Half [PLACEHOLDER]', audioUrl: null }, { id: 'o', when: 'wrap', text: '[OWNER: write]', audioUrl: null }] };
    expect(voiceLine(written, 'work')?.text).toBe('Words he wrote.');
    expect(voiceLine(written, 'rest')).toBeNull();
    expect(voiceLine(written, 'wrap')).toBeNull();
  });

  it('a template that cannot run says why, in plain words', () => {
    const [a, b] = STATION_CIRCUIT.parts;
    const bad: SessionTemplate = {
      ...STATION_CIRCUIT,
      parts: [{ ...a, stations: a.stations.slice(0, 1), workSec: 5 }, { ...b, stations: [{ ...b.stations[0], grading: 'camera' }, b.stations[4]] }],
      test: { stationId: 'stretch', seconds: 60 },
    };
    const p = templateProblems(bad);
    expect(p).toContain('Block "Strength and conditioning": 2 to 8 stations.');
    expect(p).toContain('Block "Strength and conditioning", work: 10 to 180 seconds.');
    expect(p).toContain('Station "Rocket Jump" is marked as camera-graded but is not a movement the camera grades.');
    expect(p).toContain('The test must use a station that is scored.');
  });

  it('withTimings takes the feel numbers for one block when they are in range and keeps the template\'s when they are not', () => {
    const t = withTimings(STATION_CIRCUIT, 'skill', { workSec: 25, restSec: 15.4, rotateSec: 9999, rounds: 0 });
    const [a, b] = t.parts;
    expect(a).toEqual(STATION_CIRCUIT.parts[0]);
    expect([b.workSec, b.restSec, b.rotateSec, b.rounds]).toEqual([25, 15, 20, 6]);
  });
});
