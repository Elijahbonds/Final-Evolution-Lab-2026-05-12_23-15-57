// PASSION-6: viewerBand(session, cookie jar), the one server read behind the page and the route: the signed-in account's own birth year (one column) decides;
// a signed-out browser is refused only when it carries an age-block cookie.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ session: null as null | { user: { id?: string } }, dobYear: null as number | null, cookies: {} as Record<string, string>, selects: [] as unknown[], wheres: [] as unknown[], reads: 0 }));
vi.mock('@/lib/db', () => ({
  prisma: new Proxy({ user: { findUnique: async (a: { select?: unknown; where?: unknown }) => { h.reads++; h.selects.push(a.select); h.wheres.push(a.where); return { dobYear: h.dobYear }; } } }, {
    get: (t, k) => { if (k in t) return (t as Record<string | symbol, unknown>)[k]; throw new Error(`unexpected prisma.${String(k)}`); },
  }),
}));

import { viewerBand as band } from '@/lib/marketing/b2bDemoViewer';

const viewerBand = () => band(h.session, { get: (n: string) => (n in h.cookies ? { value: h.cookies[n] } : undefined) });

const Y = new Date().getFullYear();
beforeEach(() => { h.session = null; h.dobYear = null; h.cookies = {}; h.selects = []; h.wheres = []; h.reads = 0; });

describe('PASSION-6 viewerBand', () => {
  it('a signed-in verified adult is adult; 13–17 and 13 and under are minor', async () => {
    h.session = { user: { id: 'u1' } };
    h.dobYear = Y - 30; expect(await viewerBand()).toBe('adult');
    for (const gap of [0, 10, 13, 14, 17, 18]) { h.dobYear = Y - gap; expect(await viewerBand(), String(gap)).toBe('minor'); }
  });
  it('no or impossible birth year is age_required', async () => {
    h.session = { user: { id: 'u1' } };
    for (const bad of [null, Y + 1, 1700]) { h.dobYear = bad; expect(await viewerBand(), String(bad)).toBe('age_required'); }
  });
  it('a session with no user id is no_user, and reads no birth year', async () => {
    for (const session of [{ user: {} }, { user: { id: '' } }]) { h.session = session; h.reads = 0; expect(await viewerBand()).toBe('no_user'); expect(h.reads).toBe(0); }
  });
  it('the only database read is the account\'s own birth year, with an explicit select', async () => {
    h.session = { user: { id: 'u1' } }; h.dobYear = Y - 30;
    await viewerBand();
    expect(h.selects).toEqual([{ dobYear: true }]);
    expect(h.wheres).toEqual([{ id: 'u1' }]);
  });
  it('signed out: anon, unless an age-block or minor cookie is present (then flagged); no database read', async () => {
    expect(await viewerBand()).toBe('anon');
    h.cookies = { fel_age_gate: '1' }; expect(await viewerBand()).toBe('flagged');
    h.cookies = { fel_try_minor: '1' }; expect(await viewerBand()).toBe('flagged');
    expect(h.selects).toEqual([]);
  });
  it('a signed-in adult is not held back by a stale cookie (the account decides)', async () => {
    h.session = { user: { id: 'u1' } }; h.dobYear = Y - 30; h.cookies = { fel_age_gate: '1' };
    expect(await viewerBand()).toBe('adult');
  });
});
