// PASSION-6: /work-with-us/demo and the entry card on /work-with-us, rendered for real with the viewer, the database and next/navigation
// mocked. OFF (the default): a 404 before any session, cookie or database read, and /work-with-us has no entry card. ON: adults and
// visitors get the form; a minor, a no-user session or a flagged browser gets one stop line with no links; no birth year goes to the age step.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const h = vi.hoisted(() => ({ strict: false, band: 'anon' as string, ready: true, reads: 0 }));
const guard = (what: string) => { if (h.strict) throw new Error(`must not read ${what} while the switch is off`); h.reads++; };
vi.mock('next/navigation', () => ({
  notFound: () => { throw new Error('NEXT_NOT_FOUND'); },
  redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); },
  useRouter: () => ({ replace: () => {}, push: () => {} }),
}));
vi.mock('@/lib/db', () => ({ prisma: new Proxy({}, { get: (_t, k) => { guard(`prisma.${String(k)}`); throw new Error(`unexpected prisma.${String(k)}`); } }) }));
vi.mock('next-auth', () => ({ getServerSession: async () => { guard('the session'); return null; } }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('next/headers', () => ({ cookies: () => { guard('the cookies'); return { get: () => undefined }; } }));
vi.mock('@/lib/marketing/b2bDemoViewer', () => ({ viewerBand: async () => { guard('the viewer'); return h.band; } }));
vi.mock('@/lib/creator/inquiryStore', () => ({ inquiriesReady: async () => { guard('the inquiry table'); return h.ready; } }));
vi.mock('@/lib/creator/creatorViewer', () => ({ currentViewer: async () => { guard('the viewer session'); return { signedIn: false }; } }));
vi.mock('@/components/public-chrome', () => ({ PublicTopBar: () => null }));

import DemoPage, * as PageModule from '@/app/work-with-us/demo/page';
import WorkWithUs from '@/app/work-with-us/page';
import { isSignedInOnly } from '@/lib/screen/config';

const ORIGINAL = process.env.B2B_MIRROR_DEMO_ENABLED;
const render = async () => renderToStaticMarkup(await DemoPage());
const hrefsIn = (html: string) => [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);

beforeEach(() => { delete process.env.B2B_MIRROR_DEMO_ENABLED; h.strict = false; h.band = 'anon'; h.ready = true; h.reads = 0; });
afterEach(() => { if (ORIGINAL === undefined) delete process.env.B2B_MIRROR_DEMO_ENABLED; else process.env.B2B_MIRROR_DEMO_ENABLED = ORIGINAL; });

describe('PASSION-6 switch OFF (the default)', () => {
  it.each([undefined, '', '0', 'false', 'off', 'no'])('B2B_MIRROR_DEMO_ENABLED=%j: the demo page is a 404 with no viewer, cookie or database read', async (v) => {
    if (v !== undefined) process.env.B2B_MIRROR_DEMO_ENABLED = v;
    h.strict = true;
    await expect(render()).rejects.toThrow('NEXT_NOT_FOUND');
  });
  it('/work-with-us has no entry card and no link to the demo', async () => {
    const html = renderToStaticMarkup(await WorkWithUs({ searchParams: {} }));
    expect(html).not.toContain('data-b2b-demo-entry');
    expect(html).not.toContain('/work-with-us/demo');
    expect(html).toContain('Inquiry');
  });
  it('the page stays public (it is not signed-in-only)', () => { expect(isSignedInOnly('/work-with-us/demo')).toBe(false); });
});

describe('PASSION-6 switch ON', () => {
  beforeEach(() => { process.env.B2B_MIRROR_DEMO_ENABLED = '1'; });

  it('/work-with-us gains one entry card linking to the demo page, and keeps its own inquiry form', async () => {
    const html = renderToStaticMarkup(await WorkWithUs({ searchParams: {} }));
    expect(html).toContain('data-b2b-demo-entry');
    expect(hrefsIn(html)).toContain('/work-with-us/demo');
    expect(html).toContain('Programs for ages 13 and up only.');
    expect(html).toContain('postural assessment');
    expect(html).not.toMatch(/href="\/(store|book|coach|shop|checkout)/);
  });
  it.each(['anon', 'adult'])('a %s viewer: the form, the honeypot and the adult box; no store, booking or coach link', async (band) => {
    h.band = band;
    const html = await render();
    expect(html).toContain(`data-b2b-demo="${band}"`);
    expect(html).toContain('data-b2b-demo-form');
    expect(html).toContain('name="adultContact"');
    expect(html).toContain('name="website"');
    expect(html).not.toMatch(/href="\/(store|book|coach|shop|checkout)/);
    expect(html).not.toMatch(/<video|getUserMedia|type="file"/);
  });
  it.each(['minor', 'no_user', 'flagged'])('a %s viewer: one stop line, no form, no link', async (band) => {
    h.band = band;
    const html = await render();
    expect(html).toContain(`data-b2b-demo="${band}"`);
    expect(html).not.toMatch(/data-b2b-demo-form|href=|<form|<input/);
  });
  it('no birth year: the age step first, returning here', async () => {
    h.band = 'age_required';
    await expect(render()).rejects.toThrow('REDIRECT /age?next=%2Fwork-with-us%2Fdemo');
  });
  it('the existing table not applied yet: the honest unavailable line, no form', async () => {
    h.ready = false;
    const html = await render();
    expect(html).toContain('data-b2b-demo-unavailable');
    expect(html).not.toContain('data-b2b-demo-form');
  });
  it('is not indexed and has no generateMetadata', () => {
    expect((PageModule as { metadata?: { robots?: unknown } }).metadata?.robots).toEqual({ index: false, follow: false });
    expect('generateMetadata' in PageModule).toBe(false);
  });
});
