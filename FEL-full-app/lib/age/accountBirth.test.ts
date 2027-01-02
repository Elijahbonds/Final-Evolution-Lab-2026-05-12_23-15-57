import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { accountBirth, addBirthday, adultByBirthday, birthdayWouldMatter, isAccountAdult, memoryBirthStore, prismaBirthStore } from './accountBirth';
import { BIRTHDAY_WORDS } from './birthdayWords';
import { resetUserDobProbe } from './userDob';
import { isBirthDateEnabled } from '@/lib/flags';
import { canWriteHealthData } from '@/lib/privacy/healthWriteGate';
import { canSaveScanNumbers } from '@/lib/privacy/scanSaveGate';
import { buyerAgeRefusal } from '@/lib/stripe/adult-gate';

const ON = { dateOn: true }, OFF = { dateOn: false };
/** A local-time instant, the way the server's `new Date()` reads. */
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);

describe('the switch', () => {
  it('is off unless BIRTH_DATE_ENABLED says on', () => {
    expect(isBirthDateEnabled({} as NodeJS.ProcessEnv)).toBe(false);
    expect(isBirthDateEnabled({ BIRTH_DATE_ENABLED: '' } as unknown as NodeJS.ProcessEnv)).toBe(false);
    expect(isBirthDateEnabled({ BIRTH_DATE_ENABLED: 'off' } as unknown as NodeJS.ProcessEnv)).toBe(false);
    expect(isBirthDateEnabled({ BIRTH_DATE_ENABLED: '1' } as unknown as NodeJS.ProcessEnv)).toBe(true);
    expect(isBirthDateEnabled()).toBe(false);                    // this test run, and production today
  });
});

describe('an account\'s birth', () => {
  it('switch off: the year, and the date is not even read', async () => {
    const s = memoryBirthStore({ u: { year: 2008, date: '2008-03-01' } });
    expect(await accountBirth(s, 'u', OFF)).toBe(2008);
    expect(s.reads).toEqual(['year:u']);
  });
  it('switch on: the date when its year is the year on file', async () => {
    expect(await accountBirth(memoryBirthStore({ u: { year: 2008, date: '2008-03-01' } }), 'u', ON)).toBe('2008-03-01');
  });
  it('a date in another year is ignored and the year stands', async () => {
    expect(await accountBirth(memoryBirthStore({ u: { year: 2008, date: '1990-03-01' } }), 'u', ON)).toBe(2008);
  });
  it('year only, a malformed date, or before the column exists: the year', async () => {
    expect(await accountBirth(memoryBirthStore({ u: { year: 2008 } }), 'u', ON)).toBe(2008);
    expect(await accountBirth(memoryBirthStore({ u: { year: 2008, date: '2008-02-30' } }), 'u', ON)).toBe(2008);
    expect(await accountBirth(memoryBirthStore({ u: { year: 2008, date: '2008-03-01' } }, { column: false }), 'u', ON)).toBe(2008);
  });
  it('no year is unknown, even with a date on file; so is no account and no id', async () => {
    expect(await accountBirth(memoryBirthStore({ u: { year: null, date: '1990-03-01' } }), 'u', ON)).toBeNull();
    expect(await accountBirth(memoryBirthStore({}), 'nobody', ON)).toBeNull();
    expect(await accountBirth(memoryBirthStore({}), '', ON)).toBeNull();
    expect(await isAccountAdult(memoryBirthStore({ u: { year: null, date: '1990-03-01' } }), 'u', { ...ON, now: at(2026, 6, 15) })).toBe(false);
  });
});

describe('adult or not, around the 18th birthday', () => {
  const store = (date?: string) => memoryBirthStore({ u: { year: 2008, date } });
  it('year only is read strictly: not an adult at any point in the year they turn 18', async () => {
    for (const now of [at(2026, 1, 1), at(2026, 6, 15), at(2026, 12, 31)]) expect(await isAccountAdult(store(), 'u', { ...ON, now })).toBe(false);
    expect(await isAccountAdult(store(), 'u', { ...ON, now: at(2027, 1, 1) })).toBe(true);    // the year rule every door uses today
  });
  it('with a date: not the day before, and an adult once the birthday has arrived everywhere on Earth', async () => {
    expect(await isAccountAdult(store('2008-06-15'), 'u', { ...ON, now: new Date('2026-06-15T00:30:00Z') })).toBe(false);   // the birthday in UTC, not yet everywhere
    const s = store('2008-06-15');
    expect(await isAccountAdult(s, 'u', { ...ON, now: at(2026, 6, 14) })).toBe(false);
    expect(await isAccountAdult(s, 'u', { ...ON, now: at(2026, 6, 17) })).toBe(true);
    expect(await isAccountAdult(s, 'u', { ...ON, now: at(2026, 12, 31) })).toBe(true);
  });
  it('the same account with the switch off is still not an adult that year', async () => {
    expect(await isAccountAdult(store('2008-06-15'), 'u', { ...OFF, now: at(2026, 12, 31) })).toBe(false);
  });
  it('born 29 February: 18 on 1 March in a year with no 29 February, never on 28 February', async () => {
    const s = memoryBirthStore({ u: { year: 2008, date: '2008-02-29' } });
    expect(await isAccountAdult(s, 'u', { ...ON, now: at(2026, 2, 28) })).toBe(false);
    expect(await isAccountAdult(s, 'u', { ...ON, now: at(2026, 3, 3) })).toBe(true);
  });
  it('time zones: an instant that is the birthday in Tokyo but the day before in Honolulu is not yet 18', async () => {
    const s = store('2008-06-15');
    const tokyoMorning = new Date('2026-06-14T23:30:00Z');       // 15 June 08:30 in Tokyo, 14 June 13:30 in Honolulu
    expect(await isAccountAdult(s, 'u', { ...ON, now: tokyoMorning })).toBe(false);
    expect(await isAccountAdult(s, 'u', { ...ON, now: new Date('2026-06-15T11:30:00Z') })).toBe(false);   // still 14 June at UTC-12
    const everywhere = new Date('2026-06-15T12:30:00Z');         // 15 June even at UTC-12
    expect(await isAccountAdult(s, 'u', { ...ON, now: everywhere })).toBe(true);
  });
});

describe('who is asked for a birthday', () => {
  const now = at(2026, 6, 15);
  it('only an account whose year leaves "18 or not" open, and only when no date is on file', () => {
    expect(birthdayWouldMatter(2008, false, now)).toBe(true);
    expect(birthdayWouldMatter(2008, true, now)).toBe(false);
    for (const year of [1990, 2007, 2009, 2012, 2014]) expect(birthdayWouldMatter(year, false, now), String(year)).toBe(false);
    expect(birthdayWouldMatter(null, false, now)).toBe(false);
  });
});

describe('adding a birthday', () => {
  const now = at(2026, 6, 15);
  const go = (s: ReturnType<typeof memoryBirthStore>, month: unknown, day: unknown, opts = ON) => addBirthday(s, 'u', { month, day }, { ...opts, now });

  it('stores month and day in the year already on file, and says only whether the account is now an adult', async () => {
    const s = memoryBirthStore({ u: { year: 2008 } });
    expect(await go(s, 3, 1)).toEqual({ ok: true, adult: true });
    expect(s.rows.u).toEqual({ year: 2008, date: '2008-03-01' });
    const later = memoryBirthStore({ u: { year: 2008 } });
    expect(await go(later, 11, 30)).toEqual({ ok: true, adult: false });
  });
  it('the year cannot be chosen: there is no year input, and the result never carries a date or a year', async () => {
    const s = memoryBirthStore({ u: { year: 2008 } });
    const r = await addBirthday(s, 'u', { month: 3, day: 1, year: 1990, birthYear: 1990 } as never, { ...ON, now });
    expect(s.rows.u.date).toBe('2008-03-01');
    expect(JSON.stringify(r)).not.toMatch(/2008|1990|03-01/);
  });
  it('set once: a second answer is refused and the first stands', async () => {
    const s = memoryBirthStore({ u: { year: 2008 } });
    await go(s, 11, 30);
    expect(await go(s, 1, 1)).toEqual({ ok: false, why: 'already' });
    expect(s.rows.u.date).toBe('2008-11-30');
  });
  it('refuses a date that is not real, including 29 February in a year without one', async () => {
    for (const [m, d] of [[2, 30], [13, 1], [0, 1], [4, 31], ['3', 1], [3.5, 1], [null, null]] as const) {
      const s = memoryBirthStore({ u: { year: 2008 } });
      expect(await go(s, m, d), `${m}/${d}`).toEqual({ ok: false, why: 'bad_date' });
      expect(s.rows.u.date).toBeUndefined();
    }
    const leap = memoryBirthStore({ u: { year: 2008 } });
    expect((await go(leap, 2, 29)).ok).toBe(true);
    const notLeap = memoryBirthStore({ u: { year: 2007 } });
    expect(await go(notLeap, 2, 29)).toEqual({ ok: false, why: 'bad_date' });
  });
  it('an under-13 year is never opened by a date, and nothing is stored', async () => {
    for (const year of [2013, 2014, 2020]) {
      const s = memoryBirthStore({ u: { year } });
      expect(await go(s, 1, 1)).toEqual({ ok: false, why: 'under_13' });
      expect(s.rows.u.date).toBeUndefined();
    }
  });
  it('no year on file: refused', async () => {
    expect(await go(memoryBirthStore({ u: { year: null } }), 3, 1)).toEqual({ ok: false, why: 'no_year' });
    expect(await go(memoryBirthStore({}), 3, 1)).toEqual({ ok: false, why: 'no_year' });
  });
  it('switch off: refused, nothing read, nothing stored', async () => {
    const s = memoryBirthStore({ u: { year: 2008 } });
    expect(await go(s, 3, 1, OFF)).toEqual({ ok: false, why: 'off' });
    expect(s.reads).toEqual([]);
    expect(s.rows.u.date).toBeUndefined();
  });
  it('before the column exists: "not ready", nothing stored', async () => {
    const s = memoryBirthStore({ u: { year: 2008 } }, { column: false });
    expect(await go(s, 3, 1)).toEqual({ ok: false, why: 'not_ready' });
  });
  it('every refusal has words, and no words carry a date', () => {
    for (const why of ['bad_date', 'already', 'no_year', 'under_13', 'not_ready'] as const) expect(BIRTHDAY_WORDS.errors[why].length).toBeGreaterThan(10);
    expect(JSON.stringify(BIRTHDAY_WORDS)).not.toMatch(/\d{4}/);
  });
});

/** A stand-in for the route's prisma: dobYear by the client, the date by raw SQL, as production will have it. */
function fakeDb(row: { dobYear: number | null; dob?: string | null } | null, opts: { column?: boolean; optIn?: boolean } = {}) {
  const calls: string[] = [];
  return {
    calls,
    user: { findUnique: async () => { calls.push('user.findUnique'); return row ? { dobYear: row.dobYear } : null; } },
    scanSaveOptIn: { findUnique: async () => { calls.push('optIn'); return opts.optIn === false ? null : { userId: 'u', optedIn: true, revokedAt: null }; } },
    async $queryRawUnsafe(sql: string) {
      calls.push(sql.includes('information_schema') ? 'probe' : 'dob.read');
      if (sql.includes('information_schema')) return opts.column === false ? [] : [{ ok: 1 }];
      return [{ dob: row?.dob ?? null }];
    },
    async $executeRawUnsafe() { calls.push('dob.write'); return 1; },
  };
}

describe('the real store', () => {
  beforeEach(() => resetUserDobProbe());
  it('reads the year by the client and the date by raw SQL', async () => {
    const db = fakeDb({ dobYear: 2008, dob: '2008-03-01' });
    const s = prismaBirthStore(db as never);
    expect(await s.readYear('u')).toBe(2008);
    expect(await s.readDate('u')).toBe('2008-03-01');
    expect(db.calls).toEqual(['user.findUnique', 'probe', 'dob.read']);
  });
  it('before the column exists: no date, and only the probe ran', async () => {
    const db = fakeDb({ dobYear: 2008, dob: '2008-03-01' }, { column: false });
    const s = prismaBirthStore(db as never);
    expect(await s.readDate('u')).toBeNull();
    expect(await s.writeDate('u', '2008-03-01')).toBe(false);
    expect(db.calls.filter((c) => c !== 'probe')).toEqual([]);
  });
  it('a failed year read, or a stand-in with no raw queries, answers null and never throws', async () => {
    const s = prismaBirthStore({ user: { findUnique: async () => { throw new Error('down'); } } });
    expect(await s.readYear('u')).toBeNull();
    expect(await s.readDate('u')).toBeNull();
    expect(await s.writeDate('u', '2008-03-01')).toBe(false);
  });
});

describe('the doors (scan save, health writes, purchases)', () => {
  beforeEach(() => resetUserDobProbe());
  const now = at(2026, 6, 20);

  it('SWITCH OFF, which is today: a full date changes nothing and is never read', async () => {
    const today = new Date();
    const dobYear = today.getFullYear() - 15;
    // 29 February never exists 15 years earlier; use 28 February so the player is still 15.
    const day = today.getMonth() === 1 && today.getDate() === 29 ? 28 : today.getDate();
    const dob = [dobYear, String(today.getMonth() + 1).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
    const db = fakeDb({ dobYear, dob });
    expect(await canWriteHealthData(db as never, 'u')).toBe(false);
    expect(await canSaveScanNumbers(db as never, 'u')).toBe(false);
    expect(await buyerAgeRefusal(db as never, 'u', now)).toBe('under_18');
    expect(db.calls.every((c) => c === 'user.findUnique')).toBe(true);
    expect(await adultByBirthday(db, 'u', 2008, now)).toBe(false);
  });

  describe('adultByBirthday with the switch on', () => {
    it('opens for a birthday that has passed, in the year on file', async () => {
      expect(await adultByBirthday(fakeDb({ dobYear: 2008, dob: '2008-03-01' }), 'u', 2008, now, true)).toBe(true);
    });
    it('stays shut before the birthday, with no date, with a date in another year, and before the column exists', async () => {
      expect(await adultByBirthday(fakeDb({ dobYear: 2008, dob: '2008-11-30' }), 'u', 2008, now, true)).toBe(false);
      expect(await adultByBirthday(fakeDb({ dobYear: 2008, dob: null }), 'u', 2008, now, true)).toBe(false);
      expect(await adultByBirthday(fakeDb({ dobYear: 2008, dob: '1990-03-01' }), 'u', 2008, now, true)).toBe(false);
      resetUserDobProbe();
      expect(await adultByBirthday(fakeDb({ dobYear: 2008, dob: '2008-03-01' }, { column: false }), 'u', 2008, now, true)).toBe(false);
    });
    it('never reads a date for a year that settles the answer, a blank year, or a stand-in without raw queries', async () => {
      for (const year of [1990, 2009, 2012, 2014, null, undefined]) {
        const db = fakeDb({ dobYear: year ?? null, dob: '1990-01-01' });
        expect(await adultByBirthday(db, 'u', year, now, true), String(year)).toBe(false);
        expect(db.calls).toEqual([]);
      }
      expect(await adultByBirthday({ user: {} }, 'u', 2008, now, true)).toBe(false);
      expect(await adultByBirthday(null, 'u', 2008, now, true)).toBe(false);
    });
    it('can only add adults: for every year and date, "adult by year" is never undone', async () => {
      for (let year = 2000; year <= 2014; year++) {
        const byYear = await isAccountAdult(memoryBirthStore({ u: { year } }), 'u', { ...ON, now });
        for (const date of [`${year}-01-01`, `${year}-06-20`, `${year}-12-31`]) {
          const byDate = await isAccountAdult(memoryBirthStore({ u: { year, date } }), 'u', { ...ON, now });
          if (byYear) expect(byDate, date).toBe(true);
        }
      }
    });
  });

  it('each door asks adultByBirthday only after the year has failed, so the year stays the first word', () => {
    for (const [file, needle] of [
      ['lib/privacy/scanSaveGate.ts', '!verifiedAdult(dobYear) && !(await adultByBirthday(db, userId, dobYear))'],
      ['lib/privacy/healthWriteGate.ts', 'verifiedAdult(dobYear) || adultByBirthday(db, userId, dobYear)'],
      ['lib/stripe/adult-gate.ts', 'verifiedAdult(dobYear, now) || (await adultByBirthday(db, userId, dobYear, now))'],
      ['lib/coach/live/server.ts', 'verifiedAdult(year, now) || adultByBirthday(db, id, year, now)'],
    ] as const) expect(readFileSync(file, 'utf8'), file).toContain(needle);
  });
});

describe('the date stays out of sight', () => {
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : [];
  });
  it('the route and page are 404s before anything else while the switch is off', () => {
    const route = readFileSync('app/api/account/birth-date/route.ts', 'utf8');
    for (const m of ['GET', 'POST']) {
      const fn = route.slice(route.indexOf(`export async function ${m}(`));
      expect(fn.indexOf('if (!isBirthDateEnabled())'), m).toBeGreaterThan(-1);
      expect(fn.indexOf('if (!isBirthDateEnabled())'), m).toBeLessThan(fn.indexOf('userId()'));
    }
    const page = readFileSync('app/account/birthday/page.tsx', 'utf8');
    expect(page.indexOf('if (!isBirthDateEnabled()) notFound();')).toBeLessThan(page.indexOf('getServerSession('));
  });
  it('the route answers with "ask", "ok", "adult" or an error name, and nothing else', () => {
    const route = readFileSync('app/api/account/birth-date/route.ts', 'utf8');
    const bodies = [...route.matchAll(/NextResponse\.json\(\{([^}]*)\}/g)].map((m) => m[1]);
    expect(bodies.length).toBeGreaterThanOrEqual(6);
    for (const b of bodies) expect(b).toMatch(/^\s*(error:|ask:|ok: true, adult: r\.adult)/);
    expect(route).not.toMatch(/console\./);
  });
  it('the page and the form are never handed the year or the date', () => {
    const page = readFileSync('app/account/birthday/page.tsx', 'utf8');
    expect(page).toContain('<BirthdayForm />');
    const form = readFileSync('components/account/birthday-form.tsx', 'utf8');
    expect(form).toContain('export function BirthdayForm() {');           // no props: nothing can be handed in
    expect(form).toContain('JSON.stringify({ month, day })');             // and only month and day go out
    expect(form).not.toMatch(/dobYear|birthYear|\bdob\b/);
  });
  it('nothing a coach sees reads the date: no file under the coach lanes names a date reader', () => {
    const files = ['lib/coach', 'lib/coach-store', 'lib/coach-business', 'components/coach', 'components/coach-store', 'app/coach', 'app/api/coach', 'app/api/coach-store']
      .flatMap((d) => { try { return walk(d); } catch { return []; } });
    expect(files.length).toBeGreaterThan(100);
    const readers = files.filter((f) => /readUserDob|readDate\(|accountBirth\(|"dob"/.test(readFileSync(f, 'utf8')));
    expect(readers).toEqual([]);
    // The one coach-lane file that touches the date at all gets a yes or no back, never the date.
    const live = readFileSync('lib/coach/live/server.ts', 'utf8');
    expect(files.filter((f) => /adultByBirthday/.test(readFileSync(f, 'utf8')))).toEqual(['lib/coach/live/server.ts']);
    expect(live).toMatch(/async function adult\(db: LiveDb, id: string, now: Date\): Promise<boolean>/);
  });
  it('the stored date is read by this lane and the four camera pages that had it already, and by nothing new', () => {
    const readers = ['lib', 'app', 'components'].flatMap(walk).filter((f) => /\breadUserDob\(/.test(readFileSync(f, 'utf8'))).sort();
    expect(readers).toEqual([
      'app/play/karate-vs/page.tsx', 'app/play/mirror/assess/page.tsx', 'app/play/mixedcombat/page.tsx', 'app/play/showdown/page.tsx',
      'lib/age/accountBirth.ts', 'lib/age/userDob.ts',
    ]);
  });
});
