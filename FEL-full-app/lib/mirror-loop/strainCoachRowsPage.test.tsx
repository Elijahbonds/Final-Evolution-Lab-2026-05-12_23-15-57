// quality pass 30 (wave 8), item #59, owner 2026-12-28: "The muscle map's coach rows are for verified adults only. Under-18s keep a
// device-only map." The Train page is rendered here (app/ is outside the vitest include; lib/train-page-unlisted.test.tsx's way)
// and the map is stood in for, so what is measured is the one thing the page hands it: `coachRows`. NO SCREEN WAS SEEN.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const h = vi.hoisted(() => ({
  reads: [] as string[], args: [] as unknown[], userId: 'u1' as string | null,
  /** What user.findUnique answers: a row, null (no row), or 'throw'. */
  user: null as { dobYear: unknown } | null | 'throw',
  mapOn: false, props: [] as Record<string, unknown>[],
}));
vi.mock('next-auth', () => ({ getServerSession: async () => (h.userId ? { user: { id: h.userId, dobYear: 1980, age: 40, isAdult: true } } : null) }));
vi.mock('next/navigation', () => ({ redirect: (to: string) => { throw new Error(`NEXT_REDIRECT ${to}`); } }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({
  prisma: new Proxy({}, {
    get: (_t, table: string) => (table === 'then' ? undefined : new Proxy({}, {
      get: (_u, op: string) => async (arg: unknown) => {
        h.reads.push(`${table}.${op}`);
        if (table === 'user') {
          h.args.push(arg);
          if (h.user === 'throw') throw new Error('db down');
          return h.user;
        }
        return op === 'count' ? 0 : null;
      },
    })),
  }),
}));
vi.mock('@/components/shell/tab-page', () => ({ TabPage: (p: { children?: ReactNode }) => createElement('div', null, p.children) }));
vi.mock('@/components/shell/doors-row', () => ({ DoorsRow: () => null }));
// today's drill reads the account's age on purpose (tests/daily-drill); stood in for, so a `user.` read below is this pass's only
vi.mock('@/lib/daily-drill/load', async (orig) => ({ ...(await orig<typeof import('@/lib/daily-drill/load')>()), loadDailyDrill: async () => null }));
vi.mock('@/lib/mirror-loop/switches', async (orig) => ({ ...(await orig<typeof import('@/lib/mirror-loop/switches')>()), strainMapOn: () => h.mapOn }));
vi.mock('@/components/mirror-loop/strain-map', () => ({
  StrainMapPanel: (p: Record<string, unknown>) => { h.props.push({ ...p }); return createElement('i', { 'data-map-coach-rows': String(p.coachRows) }); },
}));

import TrainPage from '@/app/train/page';

const YEAR = new Date().getFullYear();
beforeEach(() => { h.reads = []; h.args = []; h.props = []; h.userId = 'u1'; h.user = null; h.mapOn = false; vi.spyOn(console, 'warn').mockImplementation(() => {}); });
const render = async () => renderToStaticMarkup(await TrainPage());
const userReads = () => h.reads.filter((r) => r.startsWith('user.'));

describe('/train hands the muscle map its coach rows only for a verified adult (owner 2026-12-28)', () => {
  it('the map switched off (as shipped): no age is read at all, and the map is told false, whoever is signed in', async () => {
    h.user = { dobYear: YEAR - 30 };
    const html = await render();
    expect(userReads()).toEqual([]);
    expect(h.props).toEqual([{ coachRows: false }]);
    expect(html).toContain('data-map-coach-rows="false"');
  });

  it('switched on, a verified adult: one read of the year of birth from the database, by the signed-in id, and true', async () => {
    h.mapOn = true; h.user = { dobYear: YEAR - 30 };
    await render();
    expect(userReads()).toEqual(['user.findUnique']);
    expect(h.args).toEqual([{ where: { id: 'u1' }, select: { dobYear: true } }]);
    expect(h.props).toEqual([{ coachRows: true }]);
  });

  it.each([
    ['a 15-year-old', { dobYear: YEAR - 15 }],
    ['a 17-year-old', { dobYear: YEAR - 17 }],
    ['an exact 18-year gap (may still be 17: not verified)', { dobYear: YEAR - 18 }],
    ['no year of birth on the account', { dobYear: null }],
    ['a year that is not a number', { dobYear: '1980' }],
    ['a year in the future', { dobYear: YEAR + 1 }],
    ['a placeholder year', { dobYear: 0 }],
    ['no user row', null],
    ['a failed read', 'throw' as const],
  ])('switched on, %s: false, so the map makes no server read', async (_name, user) => {
    h.mapOn = true; h.user = user;
    const html = await render();
    expect(h.props).toEqual([{ coachRows: false }]);                 // false itself, never undefined or a truthy stand-in
    expect(html).toContain('data-map-coach-rows="false"');
  });

  it('the session token\'s own word is never taken: a token that says adult, over a minor\'s database row, is false', async () => {
    h.mapOn = true; h.user = { dobYear: YEAR - 14 };                  // the mocked session above carries dobYear 1980 and isAdult
    await render();
    expect(h.props).toEqual([{ coachRows: false }]);
  });

  it('signed out: the page redirects to sign-in before anything is read or drawn', async () => {
    h.mapOn = true; h.userId = null; h.user = { dobYear: YEAR - 30 };
    await expect(render()).rejects.toThrow(/NEXT_REDIRECT/);
    expect(h.reads).toEqual([]);
    expect(h.props).toEqual([]);
  });

  it('the answer goes to the map and nowhere else: the page\'s cards are the same for the adult and the minor', async () => {
    h.mapOn = true;
    const strip = (s: string) => s.replace(/<i data-map-coach-rows="\w+"><\/i>/, '');
    h.user = { dobYear: YEAR - 30 };
    const adult = await render();
    h.user = { dobYear: YEAR - 15 };
    const minor = await render();
    expect(adult).not.toBe(minor);
    expect(strip(adult)).toBe(strip(minor));
  });
});
