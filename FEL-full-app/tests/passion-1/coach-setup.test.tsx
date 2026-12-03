// PASSION-1: /welcome/coach-setup and the link to it on /welcome, rendered for real with next-auth, prisma and
// next/navigation mocked (the switch is the real one, driven by env). Off (the default): the page is a 404 for everyone,
// signed in or not, and /welcome's teach path renders no link. On: verified adults get the five steps.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const h = vi.hoisted(() => ({ session: null as null | { user: { id: string } }, dobYear: null as number | null, reads: 0 }));
vi.mock('next-auth', () => ({ getServerSession: async () => h.session }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('next/navigation', () => ({
  notFound: () => { throw new Error('NEXT_NOT_FOUND'); },
  redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); },
}));
vi.mock('@/lib/db', () => ({ prisma: { user: { findUnique: async () => { h.reads++; return { dobYear: h.dobYear }; } } } }));

import CoachSetupPage from '@/app/welcome/coach-setup/page';
import WelcomePage from '@/app/welcome/page';
import { isSignedInOnly } from '@/lib/screen/config';

const ADULT = new Date().getFullYear() - 30;
const TEEN = new Date().getFullYear() - 16;
const ORIGINAL = process.env.COACH_SETUP_ENABLED;

const setup = async () => renderToStaticMarkup(await CoachSetupPage());
const welcome = async (path: string) => renderToStaticMarkup(await WelcomePage({ searchParams: { path } }));

beforeEach(() => { h.session = { user: { id: 'u1' } }; h.dobYear = ADULT; h.reads = 0; delete process.env.COACH_SETUP_ENABLED; });
afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.COACH_SETUP_ENABLED;
  else process.env.COACH_SETUP_ENABLED = ORIGINAL;
});

describe('PASSION-1 switch OFF (the default): exactly as today', () => {
  it('/welcome/coach-setup is a 404 for a signed-in adult, a signed-out visitor, and every falsy value; nothing is read', async () => {
    await expect(setup()).rejects.toThrow('NEXT_NOT_FOUND');
    h.session = null;
    await expect(setup()).rejects.toThrow('NEXT_NOT_FOUND');
    h.session = { user: { id: 'u1' } };
    for (const v of ['', '0', 'false', 'off']) {
      process.env.COACH_SETUP_ENABLED = v;
      await expect(setup()).rejects.toThrow('NEXT_NOT_FOUND');
    }
    expect(h.reads).toBe(0);
  });

  it('/welcome teach has no link to the setup (no nav entry), and keeps its three-step first run', async () => {
    const html = await welcome('teach');
    expect(html).toContain('data-coach-first-run');
    expect(html).toContain('data-invite-make');
    expect(html).not.toContain('data-coach-setup-link');
    expect(html).not.toContain('/welcome/coach-setup');
    expect(html.match(/data-coach-step=/g)).toHaveLength(3);
  });

  it('the page stays signed-in only under /welcome', () => {
    expect(isSignedInOnly('/welcome/coach-setup')).toBe(true);
  });
});

describe('PASSION-1 switch ON', () => {
  beforeEach(() => { process.env.COACH_SETUP_ENABLED = '1'; });

  it('a verified adult gets the five steps, starting at the brand, with no logo upload and no camera', async () => {
    const html = await setup();
    expect(html).toContain('data-coach-setup-steps="5"');
    expect([...html.matchAll(/data-coach-setup-step="([a-z]+)"/g)].map((m) => m[1])).toEqual(['brand', 'offer', 'price', 'invite', 'program']);
    expect(html).toContain('data-coach-setup-brand');
    expect(html).not.toMatch(/type="file"|getUserMedia|<video/);
  });

  it('signed out goes to sign in and back; no birth year goes to the age step; a teen goes to /welcome teach (held)', async () => {
    h.session = null;
    await expect(setup()).rejects.toThrow('REDIRECT /login?next=%2Fwelcome%2Fcoach-setup');
    h.session = { user: { id: 'u1' } };
    h.dobYear = null;
    await expect(setup()).rejects.toThrow('REDIRECT /age?next=%2Fwelcome%2Fcoach-setup');
    h.dobYear = TEEN;
    await expect(setup()).rejects.toThrow('REDIRECT /welcome?path=teach');
  });

  it('/welcome teach shows the link for a verified adult; a teen sees train and no link', async () => {
    expect(await welcome('teach')).toMatch(/data-coach-setup-link[\s\S]*href="\/welcome\/coach-setup"/);
    h.dobYear = TEEN;
    const teen = await welcome('teach');
    expect(teen).toContain('data-first-win="train"');
    expect(teen).not.toContain('data-coach-setup-link');
  });
});
