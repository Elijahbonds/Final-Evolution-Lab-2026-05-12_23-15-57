// Garden Exhibitions (slice 5, planned; docs/SANCTUARY-PLAN.md §4's bar): the run is decided by stats and the course only, replays
// exactly, and a win changes nothing in the save but a ribbon.
import { describe, expect, it } from 'vitest';
import { emptyAdventureSave } from '@/lib/babylon/adventure/contracts';
import { COURSE, race, readRibbons, runTime, withRibbon, type Runner } from './exhibition';
import { creatureCanStand } from './layout';

const base: Runner = { id: 'a', shape: 'quad', attrs: { speed: 50, agility: 50, endurance: 50 } };

describe('the garden run', () => {
  it('every point of the course is open ground', () => {
    for (const [x, z] of COURSE) expect(creatureCanStand(x, z), `${x},${z}`).toBe(true);
  });

  it('more speed, agility or endurance is faster; nothing else matters', () => {
    const t = runTime(base);
    for (const k of ['speed', 'agility', 'endurance'] as const) expect(runTime({ ...base, attrs: { ...base.attrs, [k]: 90 } })).toBeLessThan(t);
    expect(runTime({ ...base, attrs: { ...base.attrs, mental: 99, power: 99 } })).toBe(t);
  });

  it('the same runners give the same result, whatever order they line up in', () => {
    const rs: Runner[] = [base, { id: 'b', shape: 'strider', attrs: { speed: 60 } }, { id: 'c', shape: 'round', attrs: { speed: 95, endurance: 95 } }];
    expect(race(rs)).toEqual(race([...rs].reverse()));
    expect(race([{ ...base, id: 'z' }, { ...base, id: 'y' }]).order).toEqual(['y', 'z']);
  });

  it('a win is a ribbon and nothing else', () => {
    const s = emptyAdventureSave(0);
    const w = withRibbon(withRibbon(s));
    expect(readRibbons(w)).toBe(2);
    expect({ ...w, story: { ...w.story, flags: {} } }).toEqual({ ...s, story: { ...s.story, flags: {} } });
    expect(Object.keys(w.story.flags)).toEqual(['sanctuary.ribbons']);
  });
});

// lane/sanctuary-finish: the run on screen (sanctuary.exhibitionsOn). What the screen shows is the race's own result, in lanes on open
// ground, and a whole run through the garden's life changes nothing in the save but the ribbon.
import { COURSE_M, GardenRun, RACE_COUNT_SEC, RACE_FINISH_HOLD_SEC, RACE_GATHER_MAX_SEC, SANCTUARY_EXHIBITIONS_ON, laneOffset, raceMarks, runnerOf, startLine, startSlot, trackAt } from './exhibition';
import { COURSE as C2 } from './exhibition';
import { GardenLife } from './life';
import { gardenRoster, PARTNER_DWELLER_ID } from './roster';
import { createCreaturePartner } from '@/lib/babylon/adventure/partner/defs';

const garden = () => {
  const partner = createCreaturePartner({ id: 'partner', speciesId: 'cinderpup' })!;
  const save = emptyAdventureSave(0);
  for (const id of ['shellhopper', 'embergull', 'palmglider', 'reefstone']) save.story.flags[`coast.log.${id}`] = 2;
  return { partner, save, roster: gardenRoster(partner, save, { residents: true }) };
};

describe('the garden run on screen (lane/sanctuary-finish)', () => {
  it('ships as measured: the code constant is 0 or 1', () => {
    expect([0, 1]).toContain(SANCTUARY_EXHIBITIONS_ON);
  });

  it('every leg of the course is open ground, sampled every 10 cm', () => {
    for (let i = 1; i < C2.length; i++) {
      const [ax, az] = C2[i - 1], [bx, bz] = C2[i];
      const d = Math.hypot(bx - ax, bz - az);
      for (let s = 0; s <= d; s += 0.1) expect(creatureCanStand(ax + (bx - ax) * s / d, az + (bz - az) * s / d), `leg ${i} at ${s.toFixed(1)} m`).toBe(true);
    }
  });

  it('the marks are runTime step for step: the last mark is the finish time, and they only go up', () => {
    const rs: Runner[] = [base, { id: 'b', shape: 'strider', attrs: { speed: 80, agility: 10 } }, { id: 'c', shape: 'round', attrs: { endurance: 99 } }];
    for (const r of rs) {
      const m = raceMarks(r);
      expect(m.length).toBe(C2.length);
      expect(Math.round(m[m.length - 1] * 1000) / 1000).toBe(runTime(r));
      for (let i = 1; i < m.length; i++) expect(m[i]).toBeGreaterThan(m[i - 1]);
    }
  });

  it('a runner in every lane of the fullest garden stays on open ground the whole run, and moves without a jump', () => {
    const { roster, partner } = garden();
    expect(roster.length).toBe(7);
    roster.forEach((d, k) => {
      const marks = raceMarks(runnerOf(d, partner)), off = laneOffset(k, roster.length);
      let prev = trackAt(marks, off, 0);
      for (let t = 0.05; t <= marks[marks.length - 1] + 0.1; t += 0.05) {
        const p = trackAt(marks, off, t);
        expect(creatureCanStand(p.x, p.z), `${d.id} at ${t.toFixed(2)} s`).toBe(true);
        expect(Math.hypot(p.x - prev.x, p.z - prev.z), `${d.id} step at ${t.toFixed(2)} s`).toBeLessThan(0.45);   // ~6 m/s × 0.05 s; a squeeze slides (0.6 of the lane a metre)
        prev = p;
      }
      expect(prev.finished).toBe(true);
    });
  });

  it('the start marks and the line are on open ground, one lane each', () => {
    for (const n of [1, 3, 7]) {
      const seen = new Set<string>();
      for (let k = 0; k < n; k++) { const s = startSlot(k, n); expect(creatureCanStand(s.x, s.z)).toBe(true); seen.add(`${s.x.toFixed(2)},${s.z.toFixed(2)}`); }
      expect(seen.size).toBe(n);
      expect(startLine(n).length).toBeGreaterThanOrEqual(n * 0.6);
    }
  });

  it('the runner the screen shows first over the line is the race\'s winner, and the standings end as the result', () => {
    const { roster, partner } = garden();
    const run = new GardenRun(roster.map((d) => runnerOf(d, partner)));
    run.step(0.1, true); expect(run.phase).toBe('count');
    expect(run.count()).toBe(3);
    run.step(RACE_COUNT_SEC, false); expect(run.phase).toBe('run');
    let firstOver: string | null = null;
    while (run.phase === 'run') {
      run.step(1 / 30, false);
      if (!firstOver) firstOver = run.ids.find((id) => run.pose(id).finished) ?? null;
    }
    expect(firstOver).toBe(run.result.order[0]);
    expect(run.standings()).toEqual(run.result.order);
    expect(run.last).toBeGreaterThan(COURSE_M / 6);
  });

  it('gathering waits for the runners, but never longer than its cap', () => {
    const run = new GardenRun([base]);
    run.step(RACE_GATHER_MAX_SEC - 0.1, false); expect(run.phase).toBe('gather');
    run.step(0.2, false); expect(run.phase).toBe('count');
    run.step(RACE_COUNT_SEC, false); run.step(run.last + RACE_FINISH_HOLD_SEC, false);
    expect(run.phase).toBe('done');
  });

  it('runners: your partner on its own attributes, a resident on its species start, a visitor on the baseline', () => {
    const { roster, partner } = garden();
    const me = runnerOf(roster.find((d) => d.id === PARTNER_DWELLER_ID)!, partner);
    expect(me.attrs).toEqual(partner.attrs);
    expect(runnerOf(roster.find((d) => d.kind === 'resident')!, partner).attrs.speed).toBeGreaterThanOrEqual(30);
    expect(runnerOf(roster.find((d) => d.kind === 'visitor')!, partner).attrs).toEqual({});
    // care that trains speed makes your partner faster on the course
    const faster = { ...partner, attrs: { ...partner.attrs, speed: partner.attrs.speed + 20 } };
    expect(runTime(runnerOf(roster[0], faster))).toBeLessThan(runTime(me));
  });

  it('a whole run through the garden\'s life: everyone gathers, runs in its lane and ends where the race put it', () => {
    const { roster, partner } = garden();
    const life = new GardenLife(roster, () => true);
    const player = { x: 0, z: -16, yaw: 0 };
    for (let i = 0; i < 60 * 5; i++) life.step(1 / 60, player, { noticeM: 7 });   // a visit under way (the partner has greeted you)
    const run = new GardenRun(roster.map((d) => runnerOf(d, partner)));
    for (const id of run.ids) { const s = run.slot(id); life.raceGather(id, s.x, s.z, s.yaw); }
    let steps = 0;
    while (run.phase !== 'done' && steps++ < 60 * 90) {
      life.step(1 / 60, player, { noticeM: 7 });
      run.step(1 / 60, run.phase === 'gather' && run.ids.every((id) => life.raceReady(id)));
      if (run.phase === 'count' || run.phase === 'run') for (const id of run.ids) { const p = run.pose(id); life.racePlace(id, p.x, p.z, p.yaw, p.speed, 1 / 60); }
      if (run.phase === 'run') for (const id of run.ids) expect(life.state(id)!.act).toBe('race');
    }
    expect(run.phase).toBe('done');
    for (const id of run.ids) { const s = life.state(id)!, p = run.pose(id); expect(Math.hypot(s.x - p.x, s.z - p.z)).toBeLessThan(0.05); }
    const winner = run.result.order[0];
    for (const id of run.ids) life.raceEnd(id, id === winner);
    expect(life.state(winner)!.act).toBe('happy');
    for (const id of run.ids.filter((x) => x !== winner)) expect(life.state(id)!.act).toBe('idle');
    // and the garden goes on: a few seconds later nobody is stuck in the race
    for (let i = 0; i < 60 * 15; i++) life.step(1 / 60, player, { noticeM: 7 });
    for (const id of run.ids) expect(['race', 'toStart']).not.toContain(life.state(id)!.act);
  });

  it('the same garden runs the same race, whatever order it lines up in', () => {
    const { roster, partner } = garden();
    const a = new GardenRun(roster.map((d) => runnerOf(d, partner))).result;
    const b = new GardenRun([...roster].reverse().map((d) => runnerOf(d, partner))).result;
    expect(a).toEqual(b);
  });
});
