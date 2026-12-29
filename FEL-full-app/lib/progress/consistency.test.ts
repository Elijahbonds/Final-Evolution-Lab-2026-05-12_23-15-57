// quality pass 5, item #61: from fixed training logs, each day's square matches that day's logged training, the monthly hour bars
// equal the logged totals, and the countdown shows the right days left to the saved target date.
import { describe, expect, it } from 'vitest';
import {
  BLOCKS, GRID_DAYS, MINUTES_DAY_MAX, MONTH_BARS, SHADE_LEVELS, SHADE_MINUTES, YEAR_STORE_KEY, addDays, addMinutes, blockTimeline,
  countdownText, dayTotals, daysBetween, daysLeft, emptyYearState, isDay, logsOf, monthlyHours, readYearState, setTarget, shadeOf,
  writeYearState, yearGrid, type Target, type TrainingLog, type YearStorage,
} from './consistency';
import { PROGRESS_YEAR_GRID, yearGridOn } from './switches';

const TODAY = '2026-12-22';
/** The fixed log: a year of entries with known totals. */
const LOGS: TrainingLog[] = [
  { day: '2025-12-23', minutes: 30 },                                   // the first square of the grid
  { day: '2025-12-22', minutes: 90 },                                   // one day before the grid: never drawn
  { day: '2026-01-05', minutes: 45 }, { day: '2026-01-05', minutes: 30 },   // two entries one day: 75
  { day: '2026-01-31', minutes: 60 },
  { day: '2026-02-28', minutes: 19 },
  { day: '2026-03-01', minutes: 20 },
  { day: '2026-06-15', minutes: 39 }, { day: '2026-06-16', minutes: 40 }, { day: '2026-06-17', minutes: 59 }, { day: '2026-06-18', minutes: 60 },
  { day: '2026-11-30', minutes: 120 },
  { day: '2026-12-01', minutes: 1 },
  { day: '2026-12-22', minutes: 50 },                                   // today
  { day: '2026-12-23', minutes: 200 },                                  // tomorrow: never drawn, never counted
  { day: '2026-02-30', minutes: 60 }, { day: 'yesterday', minutes: 60 }, { day: '2026-07-01', minutes: -5 }, { day: '2026-07-02', minutes: Number.NaN },   // junk
];

describe('days', () => {
  it('real calendar dates only; day arithmetic crosses months, years and a leap day', () => {
    expect(isDay('2026-12-22')).toBe(true); expect(isDay('2028-02-29')).toBe(true);
    for (const v of ['2026-02-30', '2026-13-01', '26-12-22', '', null, 20261222]) expect(isDay(v), String(v)).toBe(false);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01'); expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(daysBetween('2026-12-22', '2027-01-21')).toBe(30); expect(daysBetween('2026-12-22', '2026-12-20')).toBe(-2);
  });
});

describe('the year grid: each day\'s square matches that day\'s logged training', () => {
  const grid = yearGrid(LOGS, TODAY);
  const sq = (day: string) => grid.days.find((d) => d.day === day)!;

  it('one square per day: 365 of them, in order, the last one today, the first 364 days before', () => {
    expect(grid.days.length).toBe(GRID_DAYS);
    expect(grid.days[0].day).toBe('2025-12-23');
    expect(grid.days[GRID_DAYS - 1].day).toBe(TODAY);
    for (let i = 1; i < grid.days.length; i++) expect(daysBetween(grid.days[i - 1].day, grid.days[i].day)).toBe(1);
    expect(new Set(grid.days.map((d) => d.day)).size).toBe(GRID_DAYS);
  });
  it('every square holds exactly that day\'s logged minutes (entries on one day added), and every other square holds none', () => {
    const expected: Record<string, number> = {
      '2025-12-23': 30, '2026-01-05': 75, '2026-01-31': 60, '2026-02-28': 19, '2026-03-01': 20, '2026-06-15': 39, '2026-06-16': 40,
      '2026-06-17': 59, '2026-06-18': 60, '2026-11-30': 120, '2026-12-01': 1, '2026-12-22': 50,
    };
    for (const d of grid.days) {
      expect(d.minutes, d.day).toBe(expected[d.day] ?? 0);
      expect(d.trained, d.day).toBe(d.day in expected);
      expect(d.level, d.day).toBe(shadeOf(expected[d.day] ?? 0));
    }
    expect(grid.trainedDays).toBe(Object.keys(expected).length);
    expect(grid.days.some((d) => d.day === '2025-12-22' || d.day === '2026-12-23')).toBe(false);   // outside the year
  });
  it('the shade steps at 1, 20, 40 and 60 minutes, each edge on the stronger side', () => {
    expect(SHADE_MINUTES).toEqual([1, 20, 40, 60]); expect(SHADE_LEVELS).toBe(4);
    expect([0, 1, 19, 20, 39, 40, 59, 60, 600].map((m) => shadeOf(m))).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
    expect([sq('2026-12-01').level, sq('2026-02-28').level, sq('2026-03-01').level, sq('2026-06-15').level, sq('2026-06-16').level, sq('2026-06-17').level, sq('2026-06-18').level, sq('2026-11-30').level])
      .toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
    expect(sq('2026-04-10').level).toBe(0);
  });
  it('the columns are Monday to Sunday weeks holding every square once, padded only at the two ends', () => {
    const flat = grid.weeks.flat();
    expect(flat.filter(Boolean).map((d) => d!.day)).toEqual(grid.days.map((d) => d.day));
    for (const col of grid.weeks) expect(col.length).toBe(7);
    expect(grid.weeks.length).toBe(53);
    for (const col of grid.weeks) col.forEach((d, row) => { if (d) expect((new Date(`${d.day}T00:00:00Z`).getUTCDay() + 6) % 7, d.day).toBe(row); });
    expect(grid.weeks.slice(1, -1).every((col) => col.every(Boolean))).toBe(true);
    // 2025-12-23 and 2026-12-22 are both Tuesdays: one pad before, five after
    expect(grid.weeks[0].map(Boolean)).toEqual([false, true, true, true, true, true, true]);
    expect(grid.weeks[52].map(Boolean)).toEqual([true, true, false, false, false, false, false]);
  });
  it('a day the server ticked with no minutes logged is the lightest shade and adds no minutes; ticks outside the year are ignored', () => {
    const g = yearGrid(LOGS, TODAY, ['2026-10-10', '2026-06-18', '2027-01-01', 'junk']);
    const d = g.days.find((x) => x.day === '2026-10-10')!;
    expect([d.minutes, d.trained, d.level]).toEqual([0, true, 1]);
    expect(g.days.find((x) => x.day === '2026-06-18')!.level).toBe(4);   // logged minutes still decide the shade
    expect(g.trainedDays).toBe(grid.trainedDays + 1);
    expect(shadeOf(0, true)).toBe(1); expect(shadeOf(0, false)).toBe(0);
  });
  it('a day holds at most 10 hours, and an empty log is an empty year', () => {
    expect(dayTotals([{ day: TODAY, minutes: 500 }, { day: TODAY, minutes: 500 }]).get(TODAY)).toBe(MINUTES_DAY_MAX);
    const empty = yearGrid([], TODAY);
    expect(empty.trainedDays).toBe(0); expect(empty.days.every((d) => d.level === 0 && d.minutes === 0)).toBe(true);
  });
});

describe('monthly hours equal the logged totals', () => {
  const bars = monthlyHours(LOGS, TODAY);
  const bar = (m: string) => bars.find((b) => b.month === m)!;

  it('twelve bars, oldest first, ending this month', () => {
    expect(bars.length).toBe(MONTH_BARS);
    expect(bars.map((b) => b.month)).toEqual(['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
    expect(bars.map((b) => b.label)).toEqual(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);
  });
  it('each bar is the sum of that month\'s logs: minutes exactly, hours to one decimal', () => {
    expect(bars.map((b) => b.minutes)).toEqual([135, 19, 20, 0, 0, 198, 0, 0, 0, 0, 120, 51]);
    expect(bars.map((b) => b.hours)).toEqual([2.3, 0.3, 0.3, 0, 0, 3.3, 0, 0, 0, 0, 2, 0.9]);
    expect(bar('2026-01').minutes).toBe(45 + 30 + 60);
    expect(bar('2026-12').minutes).toBe(1 + 50);            // tomorrow's 200 is not counted
    for (const b of bars) expect(b.hours).toBe(Math.round((b.minutes / 60) * 10) / 10);
  });
  it('the bars and the grid agree: every drawn minute inside the twelve months is in exactly one bar', () => {
    const grid = yearGrid(LOGS, TODAY);
    const inBars = grid.days.filter((d) => d.day >= '2026-01-01').reduce((a, d) => a + d.minutes, 0);
    expect(bars.reduce((a, b) => a + b.minutes, 0)).toBe(inBars);
    expect(inBars).toBe(543);
  });
  it('the window follows today across a year end', () => {
    const b = monthlyHours([{ day: '2026-11-15', minutes: 60 }, { day: '2027-01-02', minutes: 90 }, { day: '2026-01-31', minutes: 60 }], '2027-01-10');
    expect(b[0].month).toBe('2026-02'); expect(b[11].month).toBe('2027-01');
    expect([b[9].minutes, b[11].minutes, b[11].hours]).toEqual([60, 90, 1.5]);
    expect(b.reduce((a, x) => a + x.minutes, 0)).toBe(150);   // January 2026 has left the window
  });
});

describe('the countdown shows the correct days left to the saved target date', () => {
  const target = (date: string, setOn = TODAY, kind: Target['kind'] = 'tryout'): Target => ({ date, kind, setOn });

  it('days left, by the calendar', () => {
    expect(daysLeft(target('2026-12-22'), TODAY)).toBe(0);
    expect(daysLeft(target('2026-12-23'), TODAY)).toBe(1);
    expect(daysLeft(target('2027-01-21'), TODAY)).toBe(30);
    expect(daysLeft(target('2027-12-22'), TODAY)).toBe(365);
    expect(daysLeft(target('2028-03-01'), '2028-02-28')).toBe(2);   // a leap day in between
    expect(daysLeft(target('2026-12-19'), TODAY)).toBe(-3);
  });
  it('the words name the event the athlete picked', () => {
    expect(countdownText(target('2027-01-21'), TODAY)).toBe('30 days to your tryout');
    expect(countdownText(target('2026-12-23', TODAY, 'showcase'), TODAY)).toBe('1 day to your dunk showcase');
    expect(countdownText(target('2026-12-22', TODAY, 'opener'), TODAY)).toBe('Your season opener is today');
    expect(countdownText(target('2026-12-21'), TODAY)).toBe('Your tryout was 1 day ago');
    expect(countdownText(target('2026-12-19'), TODAY)).toBe('Your tryout was 3 days ago');
  });
  it('the count moves one day at a time as today moves', () => {
    const t = target('2027-01-21', TODAY);
    for (let i = 0; i <= 30; i++) expect(blockTimeline(t, addDays(TODAY, i)).daysLeft).toBe(30 - i);
  });
  it('the blocks are cut back from the event day: rest up 7, sharpen 14, build 28, base before that', () => {
    expect(BLOCKS.map((b) => [b.id, b.days])).toEqual([['base', null], ['build', 28], ['sharpen', 14], ['rest', 7]]);
    const line = blockTimeline(target('2027-03-02', TODAY), TODAY);          // 70 days out
    expect(line.daysLeft).toBe(70);
    expect(line.blocks.map((b) => [b.id, b.from, b.to, b.days, b.current])).toEqual([
      ['base', '2026-12-22', '2027-01-11', 21, true],
      ['build', '2027-01-12', '2027-02-08', 28, false],
      ['sharpen', '2027-02-09', '2027-02-22', 14, false],
      ['rest', '2027-02-23', '2027-03-01', 7, false],
    ]);
    expect(line.blocks.reduce((a, b) => a + b.days, 0)).toBe(70);
    // later on, today sits in a later block
    expect(blockTimeline(target('2027-03-02', TODAY), '2027-02-10').blocks.find((b) => b.current)!.id).toBe('sharpen');
    expect(blockTimeline(target('2027-03-02', TODAY), '2027-03-01').blocks.find((b) => b.current)!.id).toBe('rest');
  });
  it('a near target holds only the blocks it has room for; the day itself and a past target have none', () => {
    expect(blockTimeline(target('2027-01-01', TODAY), TODAY).blocks.map((b) => [b.id, b.days])).toEqual([['sharpen', 3], ['rest', 7]]);
    expect(blockTimeline(target('2026-12-25', TODAY), TODAY).blocks.map((b) => [b.id, b.days])).toEqual([['rest', 3]]);
    expect(blockTimeline(target(TODAY, TODAY), TODAY)).toEqual({ daysLeft: 0, text: 'Your tryout is today', blocks: [] });
    expect(blockTimeline(target('2026-12-25', TODAY), '2026-12-28')).toMatchObject({ daysLeft: -3, blocks: [] });
  });
});

describe('the athlete\'s own minutes and target, kept on the device', () => {
  const mem = (init: Record<string, string> = {}): YearStorage => { const m = new Map(Object.entries(init)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }; };

  it('minutes add up on a day, a target saves with the day it was set, and both come back after a reload', () => {
    const st = mem();
    let s = emptyYearState();
    s = addMinutes(s, TODAY, 30); s = addMinutes(s, TODAY, 25.9); s = addMinutes(s, '2026-12-20', 45);
    s = setTarget(s, { date: '2027-01-21', kind: 'tryout' }, TODAY);
    writeYearState(s, st);
    const back = readYearState(st);
    expect(back).toEqual({ v: 1, minutes: { '2026-12-22': 55, '2026-12-20': 45 }, target: { date: '2027-01-21', kind: 'tryout', setOn: TODAY } });
    expect(logsOf(back)).toEqual([{ day: '2026-12-20', minutes: 45 }, { day: '2026-12-22', minutes: 55 }]);
    expect(blockTimeline(back.target!, TODAY).text).toBe('30 days to your tryout');
    expect(yearGrid(logsOf(back), TODAY).days[GRID_DAYS - 1].minutes).toBe(55);
    expect(setTarget(back, null, TODAY).target).toBeNull();
  });
  it('junk is refused: a bad day, no minutes, a kind off the list, a date that is not a day', () => {
    const s = emptyYearState();
    expect(addMinutes(s, '2026-02-30', 30)).toBe(s); expect(addMinutes(s, TODAY, 0)).toBe(s); expect(addMinutes(s, TODAY, Number.NaN)).toBe(s);
    expect(addMinutes(addMinutes(s, TODAY, 590), TODAY, 590).minutes[TODAY]).toBe(MINUTES_DAY_MAX);
    expect(setTarget(s, { date: '2027-01-21', kind: 'my cousin Marisol in Fresno' }, TODAY)).toBe(s);   // no free text
    expect(setTarget(s, { date: 'soon', kind: 'tryout' }, TODAY)).toBe(s);
    expect(readYearState(mem({ [YEAR_STORE_KEY]: '{bad' }))).toEqual(s);
    expect(readYearState(mem({ [YEAR_STORE_KEY]: JSON.stringify({ v: 9, minutes: { [TODAY]: 5 } }) }))).toEqual(s);
    expect(readYearState(null)).toEqual(s);
    const dirty = { v: 1, minutes: { [TODAY]: 9999, nope: 5, '2026-12-01': -1, '2026-12-02': '40' }, target: { date: '2027-01-21', kind: 'party', setOn: TODAY }, name: 'x' };
    expect(readYearState(mem({ [YEAR_STORE_KEY]: JSON.stringify(dirty) }))).toEqual({ v: 1, minutes: { [TODAY]: MINUTES_DAY_MAX }, target: null });
    expect(() => writeYearState(s, { getItem: () => null, setItem: () => { throw new Error('full'); } })).not.toThrow();
  });
  it('ships off (the item: behind a new switch, off by default)', () => {
    expect(PROGRESS_YEAR_GRID).toBe(0);
    expect(yearGridOn()).toBe(false);
  });
});
