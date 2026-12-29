// lane/rewards-a (L4, R9): the streak counter may count past 7 and the Lab Credits it pays stay exactly the same. The proof the
// brief asks for: a 30-day simulation run twice, the counter capped (today) and uncapped, every streak payment compared.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const sw = vi.hoisted(() => ({ uncapped: false, ptDay: false }));
vi.mock('@/lib/rewards/switches', async (orig) => ({ ...(await orig<typeof import('@/lib/rewards/switches')>()), streakUncappedOn: () => sw.uncapped, streakPtDayOn: () => sw.ptDay }));

import { streakStep, creationNextDueAt, ptDaysBetween, STREAK_CAP_DAYS, STREAK_LC_PER_DAY, type StreakProfile } from '@/lib/session-payout';

const H = 3600_000;
const T0 = Date.parse('2026-11-01T16:00:00Z');

/** A month of sessions: daily play at drifting hours, two plays some days, creation-first days, a 3-day gap, a late night. */
function schedule(): Array<{ at: number; kind: 'play' | 'creation' }> {
  const out: Array<{ at: number; kind: 'play' | 'creation' }> = [];
  let t = T0;
  for (let d = 0; d < 30; d++) {
    if (d === 17 || d === 18 || d === 19) { t += 24 * H; continue; }          // a three-day break: the streak restarts
    t += 24 * H + ((d * 37) % 7) * H;                                            // 24–30 h after the last day's first session
    if (d % 5 === 2) out.push({ at: t, kind: 'creation' }, { at: t + 2 * H, kind: 'play' });   // a Studio save first, then a game
    else out.push({ at: t, kind: 'play' });
    if (d % 3 === 0) out.push({ at: t + 5 * H, kind: 'play' });                 // a second game the same day: no second streak pay
  }
  return out;
}

/** Run the month through streakStep exactly as the route and the creation branch write the profile. */
function simulate(): { lc: number[]; counter: number[]; total: number } {
  const p: { streakDays: number; lastStreakAt: number; lastActiveAt: number } = { streakDays: 0, lastStreakAt: T0 - 48 * H, lastActiveAt: T0 - 48 * H };
  const lc: number[] = [];
  const counter: number[] = [];
  for (const s of schedule()) {
    const step = streakStep(p as StreakProfile, s.at, s.kind);
    if (s.kind === 'creation') {
      if (step.due) { p.streakDays = step.streakDays; p.lastStreakAt = s.at; }
    } else if (step.due) {
      p.streakDays = step.streakDays; p.lastStreakAt = s.at; p.lastActiveAt = s.at; lc.push(step.streakBonus);
    } else if (step.owed) {
      p.lastActiveAt = s.at; lc.push(step.streakBonus);
    } else {
      p.lastActiveAt = Math.max(p.lastActiveAt, s.at); lc.push(0);
    }
    counter.push(p.streakDays);
  }
  return { lc, counter, total: lc.reduce((a, b) => a + b, 0) };
}

beforeEach(() => { sw.uncapped = false; sw.ptDay = false; });

describe('R9: the streak counter uncapped, the Lab Credits unchanged', () => {
  it('30 days: every streak payment identical; the counter tells the truth past 7', () => {
    sw.uncapped = false;
    const capped = simulate();
    sw.uncapped = true;
    const uncapped = simulate();
    expect(uncapped.lc).toEqual(capped.lc);
    expect(uncapped.total).toBe(capped.total);
    expect(capped.total).toBeGreaterThan(0);
    expect(Math.max(...capped.counter)).toBe(STREAK_CAP_DAYS);
    expect(Math.max(...uncapped.counter)).toBeGreaterThan(STREAK_CAP_DAYS);   // 17 days in a row before the break
    expect(Math.max(...capped.lc)).toBe(STREAK_LC_PER_DAY * STREAK_CAP_DAYS);
    expect(Math.max(...uncapped.lc)).toBe(STREAK_LC_PER_DAY * STREAK_CAP_DAYS);
  });
  it('day 12 pays day 7\'s 35 Lab Credits; a gap still restarts at day 1', () => {
    sw.uncapped = true;
    const p = { streakDays: 11, lastStreakAt: T0, lastActiveAt: T0 };
    expect(streakStep(p, T0 + 25 * H)).toEqual({ due: true, streakDays: 12, streakBonus: 35, owed: false });
    expect(streakStep(p, T0 + 49 * H)).toEqual({ due: true, streakDays: 1, streakBonus: 5, owed: false });
    // owed after a creation opened day 12: still 35
    expect(streakStep({ streakDays: 12, lastStreakAt: T0, lastActiveAt: T0 - H }, T0 + H).streakBonus).toBe(35);
  });
  it('off (today): the counter stops at 7, as before', () => {
    expect(streakStep({ streakDays: 7, lastStreakAt: T0, lastActiveAt: T0 }, T0 + 25 * H).streakDays).toBe(7);
  });
});

describe('R11: the Pacific-day streak (built at 0)', () => {
  it('off: the rolling 24 h, exactly as before (23 h later is not due)', () => {
    expect(streakStep({ streakDays: 3, lastStreakAt: T0, lastActiveAt: T0 }, T0 + 23 * H).due).toBe(false);
  });
  it('on: the next Pacific calendar day is due whatever the hours; two days on restarts', () => {
    sw.ptDay = true;
    const late = Date.parse('2026-12-16T07:00:00Z');   // 23:00 PT on the 15th
    const p = { streakDays: 3, lastStreakAt: late, lastActiveAt: late };
    expect(streakStep(p, Date.parse('2026-12-16T09:00:00Z')).streakDays).toBe(4);         // 01:00 PT on the 16th: 2 h later, a new day
    expect(streakStep(p, Date.parse('2026-12-16T07:30:00Z')).due).toBe(false);            // 23:30 PT the same day
    expect(streakStep(p, Date.parse('2026-12-18T09:00:00Z')).streakDays).toBe(1);         // the 18th: a day missed
    expect(creationNextDueAt(p, late, { counted: false, due: false })).toBe(Date.parse('2026-12-16T08:00:00Z'));   // PT midnight
    expect(ptDaysBetween(late, Date.parse('2026-12-16T08:00:00Z'))).toBe(1);
  });
});
