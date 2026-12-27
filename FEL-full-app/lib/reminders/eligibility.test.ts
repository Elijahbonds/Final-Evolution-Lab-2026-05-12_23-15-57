import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DAILY_LIMIT, DEFAULT_QUIET_HOURS, REMINDERS_ENABLED, REMINDER_TYPES, inQuietHours, localClock, mayRemind,
  reminderDecision, type ReminderInput,
} from './eligibility';

// Noon in Los Angeles on 15 June 2026 (PDT, UTC-7).
const NOON_LA = new Date('2026-06-15T19:00:00Z');
const ok: ReminderInput = {
  type: 'training_day', now: NOON_LA, birth: 1990, optedIn: true, timeZone: 'America/Los_Angeles', sentToday: 0, enabled: true,
};
const why = (over: Partial<ReminderInput>) => {
  const d = reminderDecision({ ...ok, ...over });
  return d.send ? 'send' : d.why;
};

describe('reminders: the switch', () => {
  it('ships off, and off refuses everything', () => {
    expect(REMINDERS_ENABLED).toBe(false);
    for (const type of REMINDER_TYPES) expect(reminderDecision({ ...ok, type, enabled: undefined })).toEqual({ send: false, why: 'off' });
    expect(mayRemind({ ...ok, enabled: undefined })).toBe(false);
  });
  it('with everything in order and the switch on, a reminder may be sent', () => {
    for (const type of REMINDER_TYPES) expect(why({ type }), type).toBe('send');
  });
});

describe('reminders: never to an under-18 or an unknown age', () => {
  it('an unknown age gets nothing', () => {
    for (const birth of [null, undefined, NaN, 0, 1899, 3000, 'not a date', '']) expect(why({ birth: birth as never }), String(birth)).toBe('not_adult');
  });
  it('a birth year gets the strict reading: the year someone turns 18 is not enough', () => {
    expect(why({ birth: 2009 })).toBe('not_adult');   // could be 16
    expect(why({ birth: 2008 })).toBe('not_adult');   // 17 or 18: not known to be 18
    expect(why({ birth: 2007 })).toBe('send');        // 18 at the least
  });
  it('a full date of birth turns on the birthday', () => {
    expect(why({ birth: '2008-06-16' })).toBe('not_adult');
    expect(why({ birth: '2008-06-15' })).toBe('send');
  });
  it('the birthday is read on the person\'s own calendar day', () => {
    // 05:00 UTC on 16 June is still 15 June in Los Angeles: someone born 16 June 2008 is 17 there.
    const at = new Date('2026-06-16T05:00:00Z');
    expect(why({ now: at, birth: '2008-06-16', quietHours: { start: 0, end: 0 } })).toBe('not_adult');
    // and already 16 June in Tokyo: they are 18 there.
    expect(why({ now: at, birth: '2008-06-16', timeZone: 'Asia/Tokyo', quietHours: { start: 0, end: 0 } })).toBe('send');
  });
  it('no choice, type or setting gets a reminder to a teen', () => {
    for (const type of REMINDER_TYPES) {
      for (const birth of [2012, 2010, '2009-01-01', null]) {
        expect(mayRemind({ ...ok, type, birth, optedIn: true, typesOff: [], quietHours: { start: 0, end: 0 }, dailyLimit: 1000 }), `${type} ${birth}`).toBe(false);
      }
    }
  });
  it('the age is checked before the opt-in, so a teen is never answered "not opted in"', () => {
    expect(why({ birth: 2012, optedIn: false })).toBe('not_adult');
  });
});

describe('reminders: the person\'s own choices', () => {
  it('needs a yes', () => {
    expect(why({ optedIn: false })).toBe('not_opted_in');
    expect(why({ optedIn: 'yes' as never })).toBe('not_opted_in');
  });
  it('a type switched off is not sent, and the others still are', () => {
    expect(why({ type: 'checkin_due', typesOff: ['checkin_due'] })).toBe('type_off');
    expect(why({ type: 'training_day', typesOff: ['checkin_due'] })).toBe('send');
  });
  it('an unknown type is refused', () => {
    expect(why({ type: 'streak_at_risk' as never })).toBe('type_off');
  });
});

describe('reminders: quiet hours', () => {
  it('the default is 9 pm to 8 am, local', () => {
    expect(DEFAULT_QUIET_HOURS).toEqual({ start: 21, end: 8 });
    const quiet = Array.from({ length: 24 }, (_, h) => h).filter((h) => inQuietHours(h));
    expect(quiet).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 21, 22, 23]);
  });
  it('a window that does not pass midnight', () => {
    expect([12, 13, 14, 15].map((h) => inQuietHours(h, { start: 13, end: 15 }))).toEqual([false, true, true, false]);
  });
  it('start equal to end is no quiet hours', () => {
    for (let h = 0; h < 24; h++) expect(inQuietHours(h, { start: 0, end: 0 })).toBe(false);
  });
  it('a broken setting reads as quiet', () => {
    expect(inQuietHours(12, { start: -1, end: 8 })).toBe(true);
    expect(inQuietHours(12, { start: 21, end: 24 })).toBe(true);
    expect(inQuietHours(12, { start: 21.5, end: 8 })).toBe(true);
    expect(inQuietHours(NaN)).toBe(true);
    expect(inQuietHours(12, null as never)).toBe(true);
  });
  it('is read where the person is, not where the server is', () => {
    const at = new Date('2026-06-16T05:30:00Z');                 // 10:30 pm in Los Angeles, 2:30 pm in Tokyo
    expect(why({ now: at })).toBe('quiet_hours');
    expect(why({ now: at, timeZone: 'Asia/Tokyo' })).toBe('send');
    expect(why({ now: new Date('2026-06-15T15:00:00Z') })).toBe('send');          // 8:00 am in Los Angeles: quiet hours are over
    expect(why({ now: new Date('2026-06-15T14:59:00Z') })).toBe('quiet_hours');   // 7:59 am
    expect(why({ now: new Date('2026-06-16T03:59:00Z') })).toBe('send');          // 8:59 pm
    expect(why({ now: new Date('2026-06-16T04:00:00Z') })).toBe('quiet_hours');   // 9:00 pm
  });
  it('follows the clock change', () => {
    // 15 January, Los Angeles is UTC-8: 16:00 UTC is 8 am, 15:30 UTC is 7:30 am.
    expect(why({ now: new Date('2026-01-15T16:00:00Z') })).toBe('send');
    expect(why({ now: new Date('2026-01-15T15:30:00Z') })).toBe('quiet_hours');
  });
  it('an unknown time zone or a bad time sends nothing', () => {
    for (const timeZone of [null, undefined, '', '  ', 'Mars/Olympus', 42 as never]) expect(why({ timeZone }), String(timeZone)).toBe('bad_clock');
    expect(reminderDecision({ ...ok, now: new Date(NaN) }).send).toBe(false);
    expect(localClock(new Date(NaN), 'UTC')).toBeNull();
    expect(localClock(NOON_LA, 'America/Los_Angeles')).toEqual({ hour: 12, year: 2026, month: 6, day: 15 });
    expect(localClock(new Date('2026-06-15T07:00:00Z'), 'America/Los_Angeles')?.hour).toBe(0);   // midnight is 0, not 24
  });
});

describe('reminders: the daily limit', () => {
  it('the default is 2 a day', () => {
    expect(DEFAULT_DAILY_LIMIT).toBe(2);
    expect([0, 1, 2, 3].map((sentToday) => why({ sentToday }))).toEqual(['send', 'send', 'daily_limit', 'daily_limit']);
  });
  it('a limit of 0 sends nothing; a bad count or limit sends nothing', () => {
    expect(why({ dailyLimit: 0 })).toBe('daily_limit');
    for (const sentToday of [-1, 0.5, NaN, '0' as never, null as never]) expect(why({ sentToday }), String(sentToday)).toBe('daily_limit');
    for (const dailyLimit of [-1, 1.5, NaN, Infinity]) expect(why({ dailyLimit }), String(dailyLimit)).toBe('daily_limit');
  });
});

describe('reminders: no pressure, and wired to nothing', () => {
  it('has no streak, countdown or comparison type', () => {
    expect([...REMINDER_TYPES]).toEqual(['training_day', 'coach_message', 'session_soon', 'checkin_due', 'review_ready']);
    for (const t of REMINDER_TYPES) expect(t).not.toMatch(/streak|lose|last_chance|expire|friend|rank|behind/);
  });
  it('the file has no DOM, database or network in it', () => {
    const src = readFileSync('lib/reminders/eligibility.ts', 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(src).not.toMatch(/prisma|fetch\(|window\.|navigator\.|Notification|localStorage/);
    expect([...src.matchAll(/from '([^']+)'/g)].map((m) => m[1])).toEqual(['@/lib/age/ageOn']);
  });
});
