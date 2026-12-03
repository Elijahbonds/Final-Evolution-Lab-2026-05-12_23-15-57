// PASSION-5: /welcome/first-win, rendered for real with next-auth, prisma and next/navigation mocked (the switch is the real one,
// driven by env). OFF (the default): a 404 before any session or database read. ON: adults and 13–17 get the one free step; 13 and
// under get a stop line with no links; no birth year goes to the age step; a session with no user id gets the stop line (no loop).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const h = vi.hoisted(() => ({ strict: false, session: null as null | { user: { id?: string } }, dobYear: null as number | null, reads: 0, selects: [] as unknown[], whereIds: [] as unknown[] }));
const guard = (what: string) => { if (h.strict) throw new Error(`first win must not read ${what} while the switch is off`); h.reads++; };
vi.mock('next-auth', () => ({ getServerSession: async () => { guard('the session'); return h.session; } }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('next/navigation', () => ({
  notFound: () => { throw new Error('NEXT_NOT_FOUND'); },
  redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); },
  useRouter: () => ({ replace: () => {}, push: () => {} }),
}));
vi.mock('@/lib/db', () => ({
  prisma: new Proxy({
    user: { findUnique: async (a: { select?: unknown; where?: { id?: unknown } }) => { guard('the user'); h.selects.push(a.select); h.whereIds.push(a.where?.id); return { dobYear: h.dobYear }; } },
  }, {
    get: (t, k) => { if (k in t) return (t as Record<string | symbol, unknown>)[k]; throw new Error(`first win must not touch prisma.${String(k)}`); },
  }),
}));

import FirstWinPage, * as PageModule from '@/app/welcome/first-win/page';
import { isSignedInOnly } from '@/lib/screen/config';

const Y = new Date().getFullYear();
const ORIGINAL = process.env.COACH_FIRST_WIN_ENABLED;
const render = async () => renderToStaticMarkup(await FirstWinPage());
const hrefsIn = (html: string) => [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);

beforeEach(() => { delete process.env.COACH_FIRST_WIN_ENABLED; h.strict = false; h.session = { user: { id: 'u1' } }; h.dobYear = Y - 30; h.reads = 0; h.selects = []; h.whereIds = []; });
afterEach(() => { if (ORIGINAL === undefined) delete process.env.COACH_FIRST_WIN_ENABLED; else process.env.COACH_FIRST_WIN_ENABLED = ORIGINAL; });

describe('PASSION-5 switch OFF (the default): exactly as today', () => {
  it.each([undefined, '', '0', 'false', 'off', 'no'])('COACH_FIRST_WIN_ENABLED=%j: 404, no session or database read', async (v) => {
    if (v !== undefined) process.env.COACH_FIRST_WIN_ENABLED = v;
    h.strict = true;
    await expect(render()).rejects.toThrow('NEXT_NOT_FOUND');
    h.session = null;
    await expect(render()).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('the page stays signed-in only (under /welcome)', () => {
    expect(isSignedInOnly('/welcome/first-win')).toBe(true);
  });
});

describe('PASSION-5 switch ON', () => {
  beforeEach(() => { process.env.COACH_FIRST_WIN_ENABLED = '1'; });

  it('a verified adult: the one step, and nothing is sold', async () => {
    const html = await render();
    expect(html).toContain('data-first-win-page="adult"');
    expect(html).toContain('data-mirror-first-win');
    expect(html).toContain('data-breath-start');
    expect(html).toContain('data-first-win-done="false"');
    expect(hrefsIn(html)).toEqual([]); // nothing to follow until the win is done
    expect(h.reads).toBe(2); // the session and the viewer's own birth year
  });

  it('13–17: the same free step, and no store, booking, coach or 1:1 link', async () => {
    for (const gap of [14, 15, 16, 17, 18]) { // exactly 18 by year still reads as a teen (shared rule)
      h.dobYear = Y - gap;
      const html = await render();
      expect(html, `gap ${gap}`).toContain('data-first-win-page="teen"');
      expect(html).toContain('data-breath-start');
      expect(html).not.toMatch(/href="\/(store|book|coach|shop|checkout)/);
      expect(html).not.toMatch(/book|checkout|1:1|price|\$/i);
    }
  });

  it('13 and under: a stop line, no step, no link', async () => {
    for (const gap of [0, 5, 10, 13]) {
      h.dobYear = Y - gap;
      const html = await render();
      expect(html, `gap ${gap}`).toContain('data-first-win-page="blocked"');
      expect(html).not.toMatch(/data-mirror-first-win|data-breath-start|href=/);
    }
  });

  it('signed out: sign in and back; no birth year (or an impossible one): the age step first', async () => {
    h.session = null;
    await expect(render()).rejects.toThrow('REDIRECT /login?next=%2Fwelcome%2Ffirst-win');
    h.session = { user: { id: 'u1' } };
    for (const bad of [null, Y + 1, 1700]) { h.dobYear = bad; await expect(render()).rejects.toThrow('REDIRECT /age?next=%2Fwelcome%2Ffirst-win'); }
  });

  it('a session with no user id: the stop line, only the session read, and no redirect (no /age <-> login loop)', async () => {
    for (const session of [{ user: {} }, { user: { id: '' } }]) {
      h.session = session; h.reads = 0;
      const html = await render();
      expect(html).toContain('data-first-win-page="no-user"');
      expect(html).not.toMatch(/data-mirror-first-win|href=/);
      expect(h.reads).toBe(1);
    }
  });

  it('the only database read is the viewer\'s own birth year, with an explicit select; nothing else exists on the client', async () => {
    await render();
    expect(h.selects).toEqual([{ dobYear: true }]);
    expect(h.whereIds).toEqual(['u1']);
  });

  it('is not indexed and has no generateMetadata', () => {
    expect((PageModule as { metadata?: { robots?: unknown } }).metadata?.robots).toEqual({ index: false, follow: false });
    expect('generateMetadata' in PageModule).toBe(false);
  });
});
