// PASSION-3: /welcome/mirror-intake, rendered for real with next-auth, prisma and next/navigation mocked (the switch is the
// real one, driven by env). OFF (the default): a 404 before any session or database read; /play/mirror and /screen are not
// touched by this lane. ON: adults get the existing screen's link and a next step; teens free training only; under 13 nothing.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const h = vi.hoisted(() => ({ strict: false, session: null as null | { user: { id?: string } }, dobYear: null as number | null, reads: 0 }));
const guard = (what: string) => { if (h.strict) throw new Error(`intake must not read ${what} while the switch is off`); h.reads++; };
vi.mock('next-auth', () => ({ getServerSession: async () => { guard('the session'); return h.session; } }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('next/navigation', () => ({
  notFound: () => { throw new Error('NEXT_NOT_FOUND'); },
  redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); },
  useRouter: () => ({ replace: () => {}, push: () => {} }),
}));
vi.mock('@/lib/db', () => ({
  prisma: new Proxy({ user: { findUnique: async () => { guard('the user'); return { dobYear: h.dobYear }; } } }, {
    get: (t, k) => { if (k in t) return (t as Record<string | symbol, unknown>)[k]; throw new Error(`intake must not read prisma.${String(k)}`); },
  }),
}));

import IntakePage, * as PageModule from '@/app/welcome/mirror-intake/page';
import { isSignedInOnly } from '@/lib/screen/config';

const ADULT = new Date().getFullYear() - 30;
const TEEN = new Date().getFullYear() - 16;
const U13 = new Date().getFullYear() - 10;
const ORIGINAL = process.env.COACH_MIRROR_INTAKE_ENABLED;
const render = async () => renderToStaticMarkup(await IntakePage());

beforeEach(() => { delete process.env.COACH_MIRROR_INTAKE_ENABLED; h.strict = false; h.session = { user: { id: 'u1' } }; h.dobYear = ADULT; h.reads = 0; });
afterEach(() => { if (ORIGINAL === undefined) delete process.env.COACH_MIRROR_INTAKE_ENABLED; else process.env.COACH_MIRROR_INTAKE_ENABLED = ORIGINAL; });

describe('PASSION-3 switch OFF (the default): exactly as today', () => {
  it.each([undefined, '', '0', 'false', 'off'])('COACH_MIRROR_INTAKE_ENABLED=%j: 404, no session or database read', async (v) => {
    if (v !== undefined) process.env.COACH_MIRROR_INTAKE_ENABLED = v;
    h.strict = true;
    await expect(render()).rejects.toThrow('NEXT_NOT_FOUND');
    h.session = null;
    await expect(render()).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('the intake stays signed-in only', () => {
    expect(isSignedInOnly('/welcome/mirror-intake')).toBe(true);
  });
});

describe('PASSION-3 switch ON', () => {
  beforeEach(() => { process.env.COACH_MIRROR_INTAKE_ENABLED = '1'; });

  it('a verified adult: postural assessment copy, a link to the EXISTING screen, the coach-preview line; no camera or upload here', async () => {
    const html = await render();
    expect(html).toContain('data-mirror-intake="open"');
    expect(html).toContain('postural assessment');
    expect(html).toContain('href="/play/mirror/assess"');
    expect(html).toContain('This is a free movement check, not a medical exam.');
    // Start is a plain anchor (Cyber F1: a full page load gets the screen's own headers); the only next/link left is the program link.
    expect(html).toMatch(/<a href="\/play\/mirror\/assess" data-intake-start/);
    expect(html).toContain('data-intake-coach-preview');
    expect(html).not.toMatch(/<video|<input|<form|getUserMedia/);
    expect(h.reads).toBe(2); // the session and the viewer's own birth year
  });

  it('a teen: free training only, no screen link, no intake', async () => {
    h.dobYear = TEEN;
    const html = await render();
    expect(html).toContain('data-mirror-intake="teen"');
    expect(html).not.toContain('data-mirror-intake="open"');
    expect(html).not.toContain('data-intake-start');
    expect(html).toContain('href="/train"');
    expect(html).not.toContain('/play/mirror/assess');
    expect(html).not.toContain('/screen/program/');
  });

  it('under 13: never enters coaching intake', async () => {
    h.dobYear = U13;
    const html = await render();
    expect(html).toContain('data-mirror-intake="blocked"');
    expect(html).not.toContain('data-mirror-intake="open"');
    expect(html).not.toMatch(/href=|data-intake-start|data-intake-program|postural/);
  });

  it('signed out: sign in and back; no birth year: the age step first', async () => {
    h.session = null;
    await expect(render()).rejects.toThrow('REDIRECT /login?next=%2Fwelcome%2Fmirror-intake');
    h.session = { user: { id: 'u1' } }; h.dobYear = null;
    await expect(render()).rejects.toThrow('REDIRECT /age?next=%2Fwelcome%2Fmirror-intake');
  });

  it('a session with no user id: the stop card, no birth-year read, and no redirect (no loop between /age and login) (Cyber F4)', async () => {
    for (const session of [{ user: {} }, { user: { id: '' } }]) {
      h.session = session; h.reads = 0;
      const html = await render();
      expect(html).toContain('data-mirror-intake="no-user"');
      expect(html).not.toContain('data-mirror-intake="open"');
      expect(html).not.toMatch(/href=/);
      expect(h.reads).toBe(1); // the session only
    }
  });

  it('every non-open branch renders without the open view, for each birth year from under 13 to 18 (Cyber F2)', async () => {
    const y = new Date().getFullYear();
    for (let gap = 0; gap <= 18; gap++) {
      h.dobYear = y - gap;
      const html = await render();
      expect(html, `gap ${gap}`).not.toContain('data-mirror-intake="open"');
      expect(html, `gap ${gap}`).not.toContain('/play/mirror/assess');
    }
    h.dobYear = y - 19;
    expect(await render()).toContain('data-mirror-intake="open"');
  });
});

describe('PASSION-3 page metadata (Cyber F5, F2)', () => {
  it('is not indexed and its links are not followed', () => {
    expect((PageModule as { metadata?: { robots?: unknown } }).metadata?.robots).toEqual({ index: false, follow: false });
  });
  it('is rendered per request: dynamic, with no generateMetadata that could read anything', () => {
    expect((PageModule as Record<string, unknown>).generateMetadata).toBeUndefined();
    expect((PageModule as { dynamic?: string }).dynamic).toBe('force-dynamic');
  });
});
