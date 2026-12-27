// GROUP-SESSIONS (2026-12-26): a whole session, one coach and eight phones, in memory: every message goes through the
// real encoders and parsers over a jittered link, on clocks that disagree, with people dropping and coming back.
import { describe, expect, it } from 'vitest';
import { rng, simSession, type SimSession } from './sim';
import { bestKey } from './scoring';
import { stationsOf } from './template';
import { STATION_CIRCUIT as T } from './templates/stationCircuit';
import { buildTimeline, locate } from './timeline';
import { COACH } from './transport';
import { encodeCtl, POSE_BYTES } from './wire';

// The owner's session: block 1 is 25 visits of 40 s over five stations (blocks 0 to 24), block 2 is 30 visits of 30 s
// (25 to 54), and block 55 is the vertical jump test. About 52 minutes.
const tl = buildTimeline(T);
const ST = stationsOf(T);
const NAMES: Record<string, string> = { a1: 'Ari', a2: 'Bo', a3: 'Cam', a4: 'Dee', a5: 'Eli', a6: 'Fay', a7: 'Gus', a8: 'Hana' };
const IDS = Object.keys(NAMES);

function make(seed = 1, mode: 'raw' | 'graded' | 'percentBest' = 'graded', bests = {}): SimSession {
  const roll = rng(seed * 7919);
  return simSession({
    template: T, seed, coachScores: true,
    coach: { mode, bests, invited: NAMES },
    latency: () => 30 + roll() * 90,                      // 30 to 120 ms each way
    poseLost: () => roll() < 0.02,                        // 2% of pose frames lost
    skewOf: (id) => (id === COACH ? 1_700_000_000_000 : 1_700_000_000_000 + (id.charCodeAt(1) - 52) * 37_000),   // every phone's clock is off the coach's
  });
}
const START = 2_000;
const end = () => START + tl.totalMs;

describe('a full session: one coach, eight athletes', () => {
  const sim = make(1);
  for (const id of IDS) sim.add(id);
  sim.run(START);
  sim.coach.start();
  // scripted trouble:
  //   a3 drops in the middle of block 1 and is back for block 3
  //   a8's page reloads in block 1 (a fresh page: it lost its counts)
  //   the coach's page reloads in block 4 and carries on from what it saved
  const at = (block: number, intoSec: number) => START + tl.segments.find((s) => s.block === block)!.startMs + intoSec * 1000;
  sim.run(at(1, 20)); sim.drop('a3');
  sim.run(at(1, 30));
  const a8Before = sim.coach.view().tiles.find((t) => t.athleteId === 'a8')!.tally;
  sim.drop('a8'); sim.run(at(1, 31)); sim.add('a8', 4242);
  sim.run(at(3, 1)); sim.add('a3', 3131);
  sim.run(at(4, 10));
  const beforeCoachDrop = { elapsed: sim.coach.view().elapsedMs, a2: sim.coach.view().tiles[1].tally.reps };
  sim.dropCoach();
  sim.run(at(4, 25));                                    // 15 seconds with nobody leading
  const phonesAlone = IDS.map((id) => sim.athletes.get(id)!.session.view());
  sim.returnCoach('restore');
  sim.run(at(4, 30));
  const afterCoachBack = sim.coach.view();
  sim.run(end() + 3_000);
  const view = sim.coach.view();
  const recap = view.recap!;

  it('runs to the end by the clock alone and ends itself', () => {
    expect(view.phase).toBe('ended');
    expect(view.at.seg.kind).toBe('done');
    expect(recap).toBeTruthy();
    for (const id of IDS) expect(sim.athletes.get(id)!.session.view().phase, id).toBe('ended');
  });

  it('every phone was on the coach\'s second all the way, on clocks hours apart', () => {
    // sampled mid-session in a fresh run, so the comparison is taken while the clock is running
    const s = make(3);
    for (const id of IDS) s.add(id);
    s.run(START); s.coach.start();
    for (const t of [30_000, 700_000, 2_000_000, 3_090_000]) {
      s.run(START + t);
      const coachEl = s.coach.view().elapsedMs;
      for (const id of IDS) expect(Math.abs(s.athletes.get(id)!.session.elapsed() - coachEl), `${id} at ${t}`).toBeLessThan(120);
    }
  });

  it('the rotation held: everyone who stayed was there for all 55 moves, and the group moved together', () => {
    const stay = IDS.filter((id) => id !== 'a3');
    for (const id of stay) expect(recap.attendance.find((a) => a.athleteId === id)).toMatchObject({ status: 'full', visits: 55, of: 55 });
    // a3 missed visit 2 entirely
    expect(recap.attendance.find((a) => a.athleteId === 'a3')).toMatchObject({ status: 'part', visits: 54, of: 55 });
    expect(view.tiles.map((t) => t.seat)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('counts are the phones\' own, and every phone\'s count reached the coach exactly', () => {
    for (const id of IDS) {
      if (id === 'a8') continue;                          // its page reloaded: checked on its own below
      const mine = sim.athletes.get(id)!.session;
      const { reps, clean } = recap.totals.find((t) => t.athleteId === id)!;
      expect(reps).toBeGreaterThan(150);                  // 20 visits of 40 s at camera stations, a rep every ~3 s
      expect(clean).toBeLessThanOrEqual(reps);
      expect(clean / reps).toBeGreaterThan(0.6);
      expect(mine.view().recap!.standings.find((r) => r.you)!.reps).toBe(recap.standings.find((r) => r.athleteId === id)!.reps);
    }
  });

  it('a DROPPED athlete (a3) keeps their seat and their counts, misses only what they missed, and is back at the right station', () => {
    const seat = view.tiles.find((t) => t.athleteId === 'a3')!;
    expect(seat.seat).toBe(2);
    expect(seat.here).toBe(true);
    const b1 = recap.totals.find((t) => t.athleteId === 'a3')!;
    const b1Others = recap.totals.find((t) => t.athleteId === 'a2')!;
    expect(b1.reps).toBeGreaterThan(100);
    expect(b1.reps).toBeLessThan(b1Others.reps + 30);     // they missed a block and a half (a2 is a different athlete: a margin, not an equation)
  });

  it('an athlete whose PAGE RELOADED (a8) carries on from the count the coach held, not from zero', () => {
    expect(a8Before.reps).toBeGreaterThan(2);
    const a8 = recap.totals.find((t) => t.athleteId === 'a8')!;
    const a7 = recap.totals.find((t) => t.athleteId === 'a7')!;
    expect(a8.reps).toBeGreaterThan(a7.reps * 0.8);       // one second lost, not a block
  });

  it('with the COACH gone the phones carried on: same segment, still counting; and the coach came back to the same second with every count', () => {
    for (const v of phonesAlone) {
      expect(v.coachHere).toBe(false);
      expect(v.phase).toBe('live');
      expect(v.at.seg.block).toBe(4);
      if (v.grading === 'camera') expect(v.tally.reps).toBeGreaterThan(5);   // 25 seconds into the block, 15 of them alone
      else expect(v.tally.reps).toBe(0);                                      // the station that is not scored counted nothing
    }
    expect(phonesAlone.filter((v) => v.grading === 'none')).toHaveLength(2);
    expect(afterCoachBack.phase).toBe('live');
    expect(Math.abs(afterCoachBack.elapsedMs - (beforeCoachDrop.elapsed + 20_000))).toBeLessThan(60);
    expect(afterCoachBack.tiles.every((t) => t.here)).toBe(true);
    expect(afterCoachBack.tiles[1].tally.reps).toBeGreaterThan(beforeCoachDrop.a2);
    expect(afterCoachBack.tiles.map((t) => t.seat)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('the recap names winners for every graded block, the best at each measured station, first marks (nobody had a best on record), the test, and nothing it did not see', () => {
    // block 1's 25 visits each have a winner on clean reps; block 2's stations are a jump and coach numbers: no block winner
    expect(recap.blockWinners.map((w) => w.block)).toEqual(Array.from({ length: 25 }, (_, i) => i));
    expect(recap.stationWinners.map((w) => w.stationIdx)).toEqual([5, 6, 7, 8]);   // rocket jump (cm), then the three the coach scored
    expect(recap.stationWinners.every((w) => w.value > 0 && w.athleteIds.length >= 1)).toBe(true);
    expect(recap.firstMarks.some((m) => m.stationIdx === 4 || m.stationIdx === 9)).toBe(false);   // the two that are not scored
    expect(recap.bests).toEqual([]);                      // a first session: nothing to beat, so no "best" is claimed
    expect(recap.firstMarks.length).toBeGreaterThanOrEqual(8 * 4);
    expect(recap.test).toHaveLength(8);
    expect(recap.test.every((t) => t.stationIdx === 5 && t.seconds === 60 && t.tally.reps >= 28 && t.tally.reps <= 60)).toBe(true);   // the vertical jump, in cm
    expect(recap.standings.map((r) => r.place)).toEqual([...recap.standings.map((r) => r.place)].sort((x, y) => x! - y!));
    expect(recap.nextBests.a1[bestKey(ST, 5, 60, 'test')]).toBe(recap.test.find((t) => t.athleteId === 'a1')!.tally.clean);
    // each phone was told the same result
    for (const id of IDS) {
      const r = sim.athletes.get(id)!.session.view().recap!;
      expect(r.standings.map((x) => [x.name, x.points])).toEqual(recap.standings.map((x) => [NAMES[x.athleteId], x.points]));
      expect(r.marks.length).toBeGreaterThanOrEqual(4);
      expect(r.marks.every((m) => m.was === null)).toBe(true);
    }
  });

  it('PRIVACY: it is a star. No phone could send to another phone, the coach sent no pose, and no phone received a pose frame', () => {
    expect(sim.hub.refused).toBe(0);
    expect(sim.hub.stats.get(COACH)!.poseFrames).toBe(0);
    for (const id of IDS) expect(sim.athletes.get(id)!.session.view().board.every((r) => Object.keys(r).sort().join() === 'clean,here,name,place,points,reps,seat,stationIdx,you')).toBe(true);
  });

  it('NETWORK, measured over the whole session: what each phone sends, and what the coach sends each phone', () => {
    const secs = tl.totalMs / 1000;
    const a1 = sim.hub.stats.get('a1')!;
    const coach = sim.hub.stats.get(COACH)!;
    // pose: 10 frames a second of 105 bytes from each phone
    expect(a1.poseBytes / a1.poseFrames).toBe(POSE_BYTES);
    expect(a1.poseFrames / secs).toBeGreaterThan(9.5);
    expect(a1.poseFrames / secs).toBeLessThan(10.5);
    expect(a1.poseBytes / secs).toBeLessThan(1100);                 // ~1.05 KB a second, 8.4 kbit/s
    // control from one phone: pings and running counts, well under 100 characters a second
    expect(a1.ctlChars / secs).toBeLessThan(100);
    expect(a1.ctlMsgs / secs).toBeLessThan(1.5);
    // control from the coach to ALL EIGHT phones together: boards, pongs, the clock
    expect(coach.ctlChars / secs).toBeLessThan(1800);
    expect(coach.ctlMsgs / secs).toBeLessThan(12);
    // the coach's whole download from eight phones: under 10 KB a second
    const down = IDS.reduce((n, id) => n + sim.hub.stats.get(id)!.poseBytes + sim.hub.stats.get(id)!.ctlChars, 0) / secs;
    expect(down).toBeLessThan(10_000);
  });
});

describe('the door, late joiners, and a coach who comes back with nothing', () => {
  it('INVITE ONLY: a phone that is not on the list is not seated, is sent nothing, and its messages are dropped', () => {
    const sim = make(2);
    for (const id of IDS.slice(0, 3)) sim.add(id);
    const stranger = sim.hub.connect('stranger');
    const got: string[] = [];
    stranger.onCtl = (_f, text) => got.push(text);
    sim.run(START); sim.coach.start();
    stranger.sendCtl(COACH, encodeCtl({ t: 'ty', b: 0, n: 50, c: 50, u: 0, f: [] }));
    stranger.sendCtl(COACH, encodeCtl({ t: 'rx', k: 'fire' }));
    sim.run(START + 60_000);
    expect(got).toEqual([]);
    expect(sim.coach.view().tiles.map((t) => t.athleteId)).toEqual(['a1', 'a2', 'a3']);
    expect(sim.coach.view().feed).toEqual([]);
  });

  it('a ninth invited phone is not seated: a session holds eight', () => {
    const sim = simSession({ template: T, coach: { mode: 'graded', bests: {}, invited: { ...NAMES, a9: 'Ines' } } });
    for (const id of [...IDS, 'a9']) sim.add(id);
    sim.run(START);
    expect(sim.coach.view().tiles).toHaveLength(8);
    expect(sim.athletes.get('a9')!.session.view().phase).toBe('waiting');
  });

  it('a LATE JOINER comes in at the step the group is on, in the next slot, and their counts start there', () => {
    const sim = make(4);
    for (const id of IDS.slice(0, 5)) sim.add(id);       // slots 0 to 4
    sim.run(START); sim.coach.start();
    const block2 = START + tl.segments.find((s) => s.block === 2)!.startMs;
    sim.run(block2 + 5_000);
    sim.add('a6');
    sim.run(block2 + 38_000);
    const late = sim.coach.view().tiles.find((t) => t.athleteId === 'a6')!;
    expect(late.here).toBe(true);
    expect(late.stationIdx).toBe((5 + 2) % 5);            // slot 5, on step 2: the hip hinge
    expect(late.tally.reps).toBeGreaterThan(5);
    const v = sim.athletes.get('a6')!.session.view();
    expect(v.stationIdx).toBe(2);
    expect(v.at.seg.block).toBe(2);
    sim.run(START + tl.totalMs + 2000);
    expect(sim.coach.view().recap!.attendance.find((a) => a.athleteId === 'a6')).toMatchObject({ status: 'late', visits: 53, of: 55 });
  });

  it('a rep outside work is not counted, and a count for a block that has not begun is refused', () => {
    const sim = make(5);
    for (const id of IDS.slice(0, 3)) sim.add(id);
    sim.run(START);
    const a1 = sim.athletes.get('a1')!.session;
    expect(a1.rep({ read: true, faults: [] })).toBe(-1);  // before the coach starts
    sim.coach.start();
    sim.run(START + 5_000);
    expect(a1.rep({ read: true, faults: [] })).toBe(-1);  // get ready
    sim.run(START + 55_000);
    expect(locate(tl, sim.coach.view().elapsedMs).seg.kind).toBe('rotate');
    expect(a1.rep({ read: true, faults: [] })).toBe(-1);  // moving on
    expect(a1.measure(50)).toBe(-1);                      // and a jump is only kept at a jump station
    sim.hub.connect('a2').sendCtl(COACH, encodeCtl({ t: 'ty', b: 7, n: 99, c: 99, u: 0, f: [] }));   // a2's page, forging block 7
    sim.run(START + 56_000);
    sim.run(START + tl.totalMs + 2000);
    const a2 = sim.coach.view().recap!;
    expect(a2.totals.find((t) => t.athleteId === 'a2')!.reps).toBeLessThan(99);
  });

  it('pause holds every phone on the same second; skip moves the whole group on', () => {
    const sim = make(6);
    for (const id of IDS.slice(0, 4)) sim.add(id);
    sim.run(START); sim.coach.start();
    sim.run(START + 20_000);
    sim.coach.pause();
    sim.run(START + 80_000);
    const held = sim.coach.view().elapsedMs;
    expect(sim.coach.view().phase).toBe('paused');
    for (const a of sim.athletes.values()) { expect(a.session.view().phase).toBe('paused'); expect(Math.abs(a.session.elapsed() - held)).toBeLessThan(1); }
    const reps = sim.coach.view().tiles.map((t) => t.tally.reps);
    sim.run(START + 100_000);
    expect(sim.coach.view().tiles.map((t) => t.tally.reps)).toEqual(reps);   // nobody counts on a paused clock
    sim.coach.start();
    sim.coach.skip();                                     // out of the work, into the move
    sim.run(START + 100_500);
    expect(sim.coach.view().at.seg.kind).toBe('rotate');
    for (const a of sim.athletes.values()) expect(a.session.view().at.seg.kind).toBe('rotate');
  });

  it('a coach who comes back on ANOTHER DEVICE with nothing asks the phones: same second (within a message\'s travel), same seats, every count', () => {
    const sim = make(8);
    for (const id of IDS) sim.add(id);
    sim.run(START); sim.coach.start();
    sim.run(START + 400_000);
    const before = sim.coach.view();
    sim.dropCoach();
    sim.skew.set(COACH, 5_000_000);                       // the new device's clock is nothing like the old one's
    sim.run(START + 420_000);
    sim.returnCoach('ask');
    sim.run(START + 421_000);
    expect(sim.coach.view().phase).toBe('collecting');
    sim.run(START + 425_000);
    const after = sim.coach.view();
    expect(after.phase).toBe('live');
    expect(Math.abs(after.elapsedMs - (before.elapsedMs + 25_000))).toBeLessThan(400);
    // the seats are the ones the phones said they had
    const slotOf = (v: typeof after, id: string) => v.tiles.find((t) => t.athleteId === id)!.stationIdx;
    sim.run(START + 440_000);
    const now = sim.coach.view();
    for (const id of IDS) expect(slotOf(now, id), id).toBe(sim.athletes.get(id)!.session.view().stationIdx);
    for (const id of IDS) expect(now.tiles.find((t) => t.athleteId === id)!.here).toBe(true);
    // the phones are on the new coach's second
    for (const a of sim.athletes.values()) expect(Math.abs(a.session.elapsed() - now.elapsedMs)).toBeLessThan(400);
    // and the counts came back with them: the standings are not empty
    expect(now.standings.every((r) => r.reps > 50)).toBe(true);
    sim.run(START + tl.totalMs + 5_000);
    expect(sim.coach.view().phase).toBe('ended');
  });

  it('shout-outs are keys from the fixed list, reach the group, and are rate-limited per person', () => {
    const sim = make(9);
    for (const id of IDS.slice(0, 3)) sim.add(id);
    sim.run(START); sim.coach.start(); sim.run(START + 15_000);
    const a1 = sim.athletes.get('a1')!.session;
    for (let i = 0; i < 20; i++) a1.shoutOut('fire');
    a1.shoutOut('you are slow' as never);
    sim.run(START + 15_500);
    sim.coach.shoutOut('strong', 'a2');
    sim.run(START + 16_000);
    const feed = sim.coach.view().feed;
    expect(feed.filter((f) => f.from === 0)).toHaveLength(5);          // the feed keeps the last six; a1 was let through 8 times
    expect(sim.athletes.get('a2')!.session.view().shout).toMatchObject({ key: 'strong', from: -1 });
    expect(sim.athletes.get('a3')!.session.view().shout).toMatchObject({ key: 'fire', from: 0 });   // the coach's was for a2 alone
    expect(a1.view().shout).toBeNull();                                // you are not shown your own
  });

  it('percent of best: with bests on record the board is in percent, and a best beaten is named as one', () => {
    const bests = Object.fromEntries(IDS.slice(0, 3).map((id) => [id, { [bestKey(ST, 0, 40, 'station')]: 5, [bestKey(ST, 1, 40, 'station')]: 5, [bestKey(ST, 2, 40, 'station')]: 5, [bestKey(ST, 3, 40, 'station')]: 5 }]));
    const sim = make(10, 'percentBest', bests);
    for (const id of IDS.slice(0, 3)) sim.add(id);
    sim.run(START); sim.coach.start();
    sim.run(START + tl.totalMs + 2000);
    const recap = sim.coach.view().recap!;
    expect(recap.mode).toBe('percentBest');
    expect(recap.bests.length).toBeGreaterThan(0);
    expect(recap.bests.every((m) => m.was === 5 && m.clean > 5)).toBe(true);
    expect(recap.standings.every((r) => r.points !== null && r.points > 100)).toBe(true);
  });

  it('is deterministic: the same seed gives the same session', () => {
    const run = () => { const s = make(11); for (const id of IDS) s.add(id); s.run(START); s.coach.start(); s.run(START + 300_000); return JSON.stringify(s.coach.view().standings); };
    expect(run()).toBe(run());
  });
});

describe('stations the camera cannot grade', () => {
  const sim = make(12);
  for (const id of IDS.slice(0, 5)) sim.add(id);   // five athletes, five stations: one each
  sim.run(START); sim.coach.start();
  const block2 = START + tl.parts[1].startMs;

  it('NOT SCORED: a phone at that station counts nothing, and a count sent for it is not taken', () => {
    sim.run(START + 10_000 + 20_000);                 // 20 s into the first visit: a5 (slot 4) is at mountain climbers
    const a5 = sim.athletes.get('a5')!.session;
    expect(a5.view().grading).toBe('none');
    expect(a5.rep({ read: true, faults: [] })).toBe(-1);
    const tile = sim.coach.view().tiles.find((t) => t.athleteId === 'a5')!;
    expect([tile.grading, tile.tally.reps, tile.place]).toEqual(['none', 0, null]);
    expect(sim.coach.enterScore('a5', 9)).toBe(false);   // and the coach cannot give it a number either
  });

  it('JUMP: the phone\'s measure is the score, the best of the visit; reps are not taken there', () => {
    sim.run(block2 + 25_000);                         // 25 s into block 2's first visit: a1 (slot 0) is at the rocket jump
    const a1 = sim.athletes.get('a1')!.session;
    const v = a1.view();
    expect(v.grading).toBe('jump');
    expect(a1.rep({ read: true, faults: [] })).toBe(-1);
    expect(a1.measure(71.4)).toBe(25);
    expect(a1.measure(40)).toBe(25);                  // a lower jump changes nothing
    sim.run(block2 + 27_000);
    const tile = sim.coach.view().tiles.find((t) => t.athleteId === 'a1')!;
    expect([tile.grading, tile.tally.clean]).toEqual(['jump', 71]);
    expect(tile.place).toBeNull();                    // beside other stations' numbers it has no place
  });

  it('COACH-ENTERED: only the coach can say; a phone cannot score itself; the coach can put a slip right', () => {
    const a2 = sim.athletes.get('a2')!;               // slot 1: the standing long jump
    expect(a2.session.view().grading).toBe('coach');
    expect(a2.session.measure(250)).toBe(-1);
    sim.hub.connect('a2').sendCtl(COACH, encodeCtl({ t: 'ty', b: 25, n: 99, c: 99, u: 0, f: [] }));   // a2's page, forging a score
    sim.run(block2 + 28_000);
    const got = sim.coach.view().tiles.find((t) => t.athleteId === 'a2')!.tally.clean;
    expect(got).toBeLessThan(20);                     // what the scripted coach entered, not 99
    expect(sim.coach.enterScore('a2', 212)).toBe(true);
    expect(sim.coach.enterScore('a2', 210)).toBe(true);   // corrected down
    expect(sim.coach.enterScore('a2', 9999)).toBe(false);
    expect(sim.coach.view().tiles.find((t) => t.athleteId === 'a2')!.tally.clean).toBe(210);
    sim.run(START + tl.totalMs + 2_000);
    const recap = sim.coach.view().recap!;
    expect(recap.stationWinners.find((w) => w.stationIdx === 6)).toEqual({ stationIdx: 6, athleteIds: ['a2'], value: 210 });
    expect(recap.stationWinners.find((w) => w.stationIdx === 5)!.value).toBe(71);
    // none of it is in the standings: those are clean reps
    for (const r of recap.standings) expect(r.points).toBe(recap.totals.find((t) => t.athleteId === r.athleteId)!.clean);
    expect(sim.athletes.get('a1')!.session.view().recap!.stationsWon).toContainEqual({ stationIdx: 5, value: 71 });
  });
});
