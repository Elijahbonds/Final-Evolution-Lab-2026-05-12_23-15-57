// The Sanctuary's care rules (slice 2, docs/SANCTUARY-PLAN.md §4's bar): what each action does, the anti-grind cap, and that time away
// is cozy (nothing punishes neglect). Pure: the clock is handed in.
import { describe, expect, it } from 'vitest';
import {
  AFF_DAY_CAP, FRUIT_FILL, FULL_REFUSE_AT, HUNGRY_BELOW, MOOD_REST, applyCare, dayOf, freshCare, greets, hearts, moodWord, settle, type CareState,
} from './care';

const T0 = Date.UTC(2026, 10, 25, 9, 0, 0);
const H = 3_600_000;

describe('care: one action', () => {
  it('a fruit fills, cheers and endears; the basket fruit is used', () => {
    const s = { ...freshCare(T0, false), full: 40 };
    const r = applyCare(s, 'feed', { nowMs: T0, tSec: 10, lastSec: null, fruit: 'red' });
    expect(r.outcome).toBe('ok');
    expect(r.usedFruit).toBe(true);
    expect(r.state.full).toBe(40 + FRUIT_FILL);
    expect(r.state.mood).toBeGreaterThan(s.mood);
    expect(r.state.aff).toBeGreaterThan(s.aff);
  });

  it('a full creature turns the fruit down, and nothing is used or gained', () => {
    const s = { ...freshCare(T0, false), full: FULL_REFUSE_AT };
    const r = applyCare(s, 'feed', { nowMs: T0, tSec: 10, lastSec: null, fruit: 'gold' });
    expect(r).toMatchObject({ outcome: 'full', usedFruit: false, affGain: 0, moodGain: 0 });
  });

  it('pet and play lift the mood; play is refused while it sleeps, a pet is not', () => {
    const s = freshCare(T0, false);
    expect(applyCare(s, 'pet', { nowMs: T0, tSec: 0, lastSec: null, asleep: true }).outcome).toBe('ok');
    expect(applyCare(s, 'play', { nowMs: T0, tSec: 0, lastSec: null, asleep: true }).outcome).toBe('asleep');
    const p = applyCare(s, 'play', { nowMs: T0, tSec: 0, lastSec: null });
    expect(p.outcome).toBe('ok');
    expect(p.moodGain).toBeGreaterThan(0);
  });

  it('each action has a cooldown', () => {
    const s = freshCare(T0, false);
    expect(applyCare(s, 'pet', { nowMs: T0, tSec: 5, lastSec: 4.5 }).outcome).toBe('cooldown');
    expect(applyCare(s, 'pet', { nowMs: T0, tSec: 7, lastSec: 4.5 }).outcome).toBe('ok');
  });
});

describe('care: the attachment loop, not a grind', () => {
  it('1,000 pets in a minute give at most the day\'s cap of affinity', () => {
    let s: CareState = freshCare(T0, false);
    for (let i = 0; i < 1000; i++) {
      const r = applyCare(s, 'pet', { nowMs: T0 + i * 60, tSec: i * 0.06, lastSec: null });
      s = r.state;
    }
    expect(s.aff).toBe(AFF_DAY_CAP);
    expect(hearts(s.aff)).toBe(0);
  });

  it('the cap starts again the next day, so a heart takes a couple of days of visits', () => {
    let s: CareState = freshCare(T0, false);
    let day = 0;
    while (hearts(s.aff) < 1 && day < 30) {
      const now = T0 + day * 24 * H;
      for (let i = 0; i < 40; i++) s = applyCare(s, i % 2 ? 'pet' : 'play', { nowMs: now, tSec: i * 10, lastSec: null }).state;
      day++;
    }
    expect(day).toBe(2);
    expect(dayOf(T0 + 24 * H)).toBe(dayOf(T0) + 1);
  });

  it('affinity only grows, whatever the time away', () => {
    const s = { ...freshCare(T0, true), aff: 57 };
    expect(settle(s, T0 + 400 * 24 * H).aff).toBe(57);
  });
});

describe('care: time away is cozy', () => {
  it('a full belly is empty after three hours; half after an hour and a half', () => {
    const s = { ...freshCare(T0, false), full: 100 };
    expect(settle(s, T0 + 1.5 * H).full).toBeCloseTo(50, 0);
    expect(settle(s, T0 + 3 * H).full).toBe(0);
    expect(moodWord(settle(s, T0 + 3 * H), false)).toBe('hungry');
    expect(HUNGRY_BELOW).toBeGreaterThan(0);
  });

  it('mood drifts back to rest from above and from below, and never past it', () => {
    const hi = { ...freshCare(T0, false), mood: 100 }, lo = { ...freshCare(T0, false), mood: 20 };
    expect(settle(hi, T0 + 1 * H).mood).toBe(100 - 12);
    expect(settle(hi, T0 + 48 * H).mood).toBe(MOOD_REST);
    expect(settle(lo, T0 + 48 * H).mood).toBe(MOOD_REST);
  });

  it('a clock that went back changes nothing', () => {
    const s = freshCare(T0, false);
    expect(settle(s, T0 - 5 * H)).toEqual(s);
  });
});

describe('care: the readout', () => {
  it('hearts are a fifth of affinity, up to five', () => {
    expect([0, 19, 20, 59, 100].map(hearts)).toEqual([0, 0, 1, 2, 5]);
  });

  it('the mood word: asleep, hungry, then happy / content / calm', () => {
    const s = freshCare(T0, false);
    expect(moodWord(s, true)).toBe('sleepy');
    expect(moodWord({ ...s, full: 10 }, false)).toBe('hungry');
    expect(moodWord({ ...s, mood: 90 }, false)).toBe('happy');
    expect(moodWord({ ...s, mood: 50 }, false)).toBe('content');
    expect(moodWord({ ...s, mood: 30 }, false)).toBe('calm');
  });

  it('your partner already knows you (a heart) and always greets you; a resident greets you from a heart', () => {
    expect(hearts(freshCare(T0, true).aff)).toBe(1);
    expect(greets(freshCare(T0, true), true)).toBe(true);
    expect(greets(freshCare(T0, false), false)).toBe(false);
    expect(greets({ ...freshCare(T0, false), aff: 20 }, false)).toBe(true);
  });
});
