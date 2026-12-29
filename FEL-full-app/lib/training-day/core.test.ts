// lane/rewards-a (L1): the training day is one tick a Pacific day, a week needs 3, and the view carries no row's numbers.
import { describe, expect, it } from 'vitest';
import { kindOf, trainingDays, trainingView, trainingWeeks, weekStartOf, shiftWeek, trainLineText, trainingDayKey, TRAINING_WEEK_DAYS } from './core';

// 2026-12-16 is a Wednesday; Pacific is UTC−8 in December
// Pacific (PST, UTC-8 in December) wall time on a day; hours past 16 roll into the next UTC day
const pt = (day: string, hh = 12) => new Date(Date.parse(`${day}T00:00:00Z`) + (hh + 8) * 3_600_000);

describe('training days (R1)', () => {
  it('a day with three sources is ONE tick, its kinds listed once each', () => {
    const days = trainingDays([
      { at: pt('2026-12-16', 7), source: 'drill', focus: 'jump' },
      { at: pt('2026-12-16', 12), source: 'coach' },
      { at: pt('2026-12-16', 15), source: 'mirror' },
      { at: pt('2026-12-16', 20), source: 'mirror' },
    ]);
    expect(days).toEqual([{ day: '2026-12-16', kinds: ['jump', 'form', 'strength'] }]);
  });
  it('the day is the Pacific calendar day: 23:30 PT and 00:30 PT the next day are two days', () => {
    const late = new Date('2026-12-17T07:30:00Z');   // 23:30 PT on the 16th
    const early = new Date('2026-12-17T08:30:00Z');  // 00:30 PT on the 17th
    expect(trainingDays([{ at: late, source: 'coach' }, { at: early, source: 'coach' }]).map((d) => d.day)).toEqual(['2026-12-16', '2026-12-17']);
  });
  it('unknown sources and unreadable stamps are skipped', () => {
    expect(trainingDays([{ at: 'not a date', source: 'coach' }, { at: pt('2026-12-16'), source: 'game' as never }])).toEqual([]);
  });
  it('kinds (assumption, new): drill by focus; coach and program strength; Mirror form; screen mobility', () => {
    expect(kindOf({ source: 'drill', focus: 'jump' })).toBe('jump');
    expect(kindOf({ source: 'drill', focus: 'mobility' })).toBe('mobility');
    expect(kindOf({ source: 'drill', focus: 'shot' })).toBe('form');
    expect(kindOf({ source: 'drill', focus: 'starter' })).toBe('form');
    expect(kindOf({ source: 'coach' })).toBe('strength');
    expect(kindOf({ source: 'program' })).toBe('strength');
    expect(kindOf({ source: 'mirror' })).toBe('form');
    expect(kindOf({ source: 'screen' })).toBe('mobility');
  });
});

describe('training weeks (R10)', () => {
  it('weeks run Monday to Sunday', () => {
    expect(weekStartOf('2026-12-16')).toBe('2026-12-14');   // Wednesday → Monday
    expect(weekStartOf('2026-12-14')).toBe('2026-12-14');
    expect(weekStartOf('2026-12-20')).toBe('2026-12-14');   // Sunday
    expect(weekStartOf('2026-12-21')).toBe('2026-12-21');
    expect(shiftWeek('2026-12-14', -1)).toBe('2026-12-07');
    expect(weekStartOf('2027-01-01')).toBe('2026-12-28');   // across the year
  });
  it('3 days make a week; a week under way never breaks the run; a short finished week ends it', () => {
    expect(TRAINING_WEEK_DAYS).toBe(3);
    const two = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-07', '2026-12-09', '2026-12-11'];
    // this week (Dec 14) has 1 day so far: the run is the two finished weeks before it
    expect(trainingWeeks([...two, '2026-12-15'], '2026-12-16')).toEqual({ thisWeek: 1, need: 3, run: 2, weeksDone: 2 });
    // this week reaches 3: it joins the run
    expect(trainingWeeks([...two, '2026-12-14', '2026-12-15', '2026-12-16'], '2026-12-16').run).toBe(3);
    // the week of Dec 7 had 2 days: the run restarts after it
    expect(trainingWeeks(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-07', '2026-12-09', '2026-12-14', '2026-12-15', '2026-12-16'], '2026-12-16'))
      .toEqual({ thisWeek: 3, need: 3, run: 1, weeksDone: 2 });
  });
  it('repeats and future days do not count', () => {
    expect(trainingWeeks(['2026-12-14', '2026-12-14', '2026-12-14', '2026-12-18'], '2026-12-16')).toEqual({ thisWeek: 1, need: 3, run: 0, weeksDone: 0 });
  });
});

describe('the view and the line', () => {
  it('yes or no per day and the kinds: no number from any row', () => {
    const v = trainingView([{ at: pt('2026-12-16', 9), source: 'drill', focus: 'jump' }, { at: pt('2026-12-15'), source: 'coach' }], pt('2026-12-16', 18));
    expect(v.trainedToday).toBe(true);
    expect(v.kindsToday).toEqual(['jump']);
    expect(Object.keys(v).sort()).toEqual(['days', 'kindsToday', 'today', 'trainedToday', 'weeks']);
    expect(JSON.stringify(v.days)).toBe('[{"day":"2026-12-15","kinds":["strength"]},{"day":"2026-12-16","kinds":["jump"]}]');
  });
  it('the line is warm and plain', () => {
    expect(trainLineText({ trainedToday: true, weeks: { thisWeek: 2, need: 3, run: 0, weeksDone: 0 } })).toEqual({ today: 'Trained today', week: 'This week: 2 of 3 training days' });
    expect(trainLineText({ trainedToday: false, weeks: { thisWeek: 3, need: 3, run: 4, weeksDone: 4 } }).week).toBe('This week counts: 3 training days · 4 training weeks in a row');
    expect(trainLineText({ trainedToday: false, weeks: { thisWeek: 0, need: 3, run: 1, weeksDone: 1 } }).today).not.toMatch(/miss|fail|lazy|broke/i);
  });
  it('the tick key is one per player per Pacific day', () => {
    expect(trainingDayKey('u1', '2026-12-16')).toBe('training_day:2026-12-16:u1');
  });
});
