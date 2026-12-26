// Owner 2026-12-26, "Hide the unfinished sections": on /team, /work-with-us, /press and /media-kit the public is shown no [OWNER: …]
// marker, no EXAMPLE, no red draft bar and no "pending confirmation" line; the signed-in admin still sees every one of them; nothing
// was deleted from the data; and each page still has finished content of its own (no page went empty, so no words were invented).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Session = { user: { id: string; email: string; role?: string } } | null;
const h = vi.hoisted(() => ({ session: null as Session }));
vi.mock('next-auth', () => ({ getServerSession: async () => h.session }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({ prisma: {} }));
vi.mock('@/lib/creator/inquiryStore', () => ({ inquiriesReady: async () => true }));
vi.mock('next/navigation', () => ({ usePathname: () => '/', useRouter: () => ({ push() {}, replace() {}, refresh() {} }), useSearchParams: () => new URLSearchParams(), notFound: () => { throw new Error('notFound'); }, redirect: () => { throw new Error('redirect'); } }));

import TeamPage from '@/app/team/page';
import WorkWithUsPage from '@/app/work-with-us/page';
import PressPage from '@/app/press/page';
import MediaKitPage from '@/app/media-kit/page';
import { AUDIENCE_STATS, MEDIA_KIT, PROFILES, PUBLIC_PAGE_COPY, mediaKitProfile, ownerBlanks } from '@/lib/creator/creatorCatalog';
import { copyFinished, linePending, mediaKitShown, seesOwnerMarks } from '@/lib/creator/publicSections';
import { PublicCopy } from '@/components/public-copy/owner-copy';

const ROOT = join(__dirname, '..', '..');
const read = (f: string): string => readFileSync(join(ROOT, f), 'utf8');
const PUBLIC: Session = null, PLAYER: Session = { user: { id: 'u1', email: 'p@fel.test', role: 'user' } }, COACH: Session = { user: { id: 'c1', email: 'c@fel.test', role: 'coach' } };
const ADMIN: Session = { user: { id: 'a1', email: 'owner@fel.test', role: 'admin' } };

const PAGES: Record<string, () => Promise<ReactElement>> = {
  '/team': () => TeamPage() as Promise<ReactElement>,
  '/work-with-us': () => WorkWithUsPage({ searchParams: {} }) as Promise<ReactElement>,
  '/press': () => PressPage() as Promise<ReactElement>,
  '/media-kit': () => MediaKitPage() as Promise<ReactElement>,
};
const render = async (route: string, session: Session): Promise<string> => { h.session = session; return renderToStaticMarkup(await PAGES[route]()); };
/** The words a reader sees (tags and attributes dropped). */
const words = (html: string): string => html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');

/** What must never reach the public: a marker, an EXAMPLE, the red bar's words, a pending line. */
const OWNER_MARKS = [/\[OWNER/i, /\[PLACEHOLDER\]/i, /\bEXAMPLE\b/i, /draft rate/i, /Not a live price/i, /pending confirmation/i, /\bUnconfirmed\b/i, /draft information/i];
/** The red owner styling: the bar and the badge (bg #3a1214), the press card's red "Example" (#ff6b6b), the dashed yellow marker. */
const OWNER_LOOK = [/3a1214/i, /ff6b6b/i, /data-owner-blank/, /data-owner-note/];

const KEYS = ['BOOK_STORE_ENABLED', 'VIRTUAL_PURCHASES_ENABLED', 'PURCHASES_ALLOWLIST', 'COACH_STORE_ENABLED', 'B2B_MIRROR_DEMO_ENABLED'] as const;
const SAVED: Record<string, string | undefined> = {};
beforeEach(() => { for (const k of KEYS) { SAVED[k] = process.env[k]; delete process.env[k]; } });
afterEach(() => { for (const k of KEYS) { if (SAVED[k] === undefined) delete process.env[k]; else process.env[k] = SAVED[k]; } h.session = null; });

describe('the public sees no unfinished section', () => {
  for (const route of Object.keys(PAGES)) {
    for (const [who, session] of [['signed out', PUBLIC], ['a signed-in player', PLAYER], ['a coach', COACH]] as const) {
      it(`${route}, ${who}: no [OWNER, no EXAMPLE, no red draft bar, no pending line`, async () => {
        const html = await render(route, session), text = words(html);
        for (const re of OWNER_MARKS) expect(text, `${route} ${re}`).not.toMatch(re);
        for (const re of OWNER_LOOK) expect(html, `${route} ${re}`).not.toMatch(re);
      });
    }
  }

  it('GUARD: no public page under these routes draws "[OWNER:" or "[PLACEHOLDER]"', async () => {
    for (const route of Object.keys(PAGES)) {
      const html = await render(route, PUBLIC);
      expect(html, route).not.toContain('[OWNER:');
      expect(html, route).not.toContain('[PLACEHOLDER]');
    }
    // and the pages cannot go round the gate: each mounts PublicCopy with the viewer, never OwnerCopy itself
    for (const f of ['app/team/page.tsx', 'app/work-with-us/page.tsx', 'app/press/page.tsx', 'app/media-kit/page.tsx']) {
      const src = read(f);
      expect(src, f).not.toMatch(/<OwnerCopy\b/);
      expect(src, f).toMatch(/<PublicCopy ownerView=\{ownerView\}/);
      expect(src, f).toContain('seesOwnerMarks(');
    }
  });

  it('each page still reads as a page: its title, its own finished content, and no heading left over an empty section', async () => {
    const team = await render('/team', PUBLIC);
    expect(words(team)).toContain('Meet the people behind FEL.');
    expect(team).toContain('Profiles');
    expect(team).toContain('href="/team/elijah-bonds"');
    const work = await render('/work-with-us', PUBLIC);
    expect(words(work)).toContain(PUBLIC_PAGE_COPY.workWithUs.lede);
    expect(work).toContain('Inquiry');
    expect(work).toContain('<form');
    const press = await render('/press', PUBLIC);
    for (const title of ['Audiobooks', 'My Library', 'More from Elijah', 'Join the Lab']) expect(press, title).toContain(title);
    expect(press).toContain('data-product-card="book"');
    expect(press).not.toContain('About Final Evolution Lab');          // the heading went with its copy
    expect(press).not.toContain('data-price');                         // an EXAMPLE price is not a price to show
    const kit = await render('/media-kit', PUBLIC);
    expect(words(kit)).toContain(PUBLIC_PAGE_COPY.mediaKit.lede);
    expect(kit).toContain('Elijah Bonds');
    expect(kit).toContain('href="/work-with-us?source=media-kit"');
    for (const gone of ['Highlights', 'Past partners', 'Packages and rates', 'Audience', '>Bio<', 'From $']) expect(kit, gone).not.toContain(gone);
    // no heading directly followed by the end of its section (an empty section)
    for (const html of [team, work, press, kit]) expect(html).not.toMatch(/<\/h2>\s*(?:<div[^>]*>\s*<\/div>\s*)?<\/section>/);
  });
});

describe('the owner (the signed-in admin) still sees every marker', () => {
  it('/team: the red bar and [OWNER: profiles]', async () => {
    const html = await render('/team', ADMIN);
    expect(html).toContain('[OWNER: profiles]');
    expect(words(html)).toContain("EXAMPLE — draft rate pending Elijah's decision. Not a live price.");
    expect(html).toContain('3a1214');
    expect(words(html)).toContain('Profiles, rates and stats marked EXAMPLE are draft information.');
  });
  it('/work-with-us: its three blanks', async () => {
    const html = await render('/work-with-us', ADMIN);
    for (const b of ['link to the application, P2', 'brand policy link', 'days']) expect(html).toContain(`[OWNER: ${b}]`);
    expect(words(html)).toContain('EXAMPLE — draft rate pending');
  });
  it('/press: the red bar, the Example price and the About copy with its two blanks', async () => {
    const html = await render('/press', ADMIN);
    expect(html).toContain('About Final Evolution Lab');
    for (const b of ['number', 'press email']) expect(html).toContain(`[OWNER: ${b}]`);
    expect(words(html)).toContain("EXAMPLE — rate awaiting Elijah's final approval. Not a live price. Checkout is Stripe test mode.");
    expect(html).toContain('data-price');
    expect(html).toMatch(/ff6b6b[^>]*>Example</);
  });
  it('/media-kit: every section as before, with its EXAMPLE and Unconfirmed badges', async () => {
    const html = await render('/media-kit', ADMIN), text = words(html);
    for (const b of ['monthly players, as of date', 'packages and rates']) expect(html).toContain(`[OWNER: ${b}]`);
    for (const s of ['Bio', 'Highlights', 'Past partners', 'Packages and rates']) expect(html, s).toContain(`>${s}</h2>`);
    expect(text).toContain('Bio details are pending confirmation.');
    expect(text).toContain('Highlights are pending confirmation.');
    expect(text).toContain('Unconfirmed');
    expect(text).toContain('Sponsored reel (EXAMPLE)');
    expect(text).toContain('From $1000.00');
    expect(html).not.toContain('>Audience</h2>');                       // fixture audience numbers stay hidden from everyone (TRY-AGE-PLACEHOLDER-1), as before
  });
});

describe('/press: the red bar is a buyer\'s notice the moment something can be bought', () => {
  it('with book sales switched on, the public gets the test-mode bar and the Example price back', async () => {
    process.env.VIRTUAL_PURCHASES_ENABLED = '1'; process.env.BOOK_STORE_ENABLED = '1';
    const html = await render('/press', PUBLIC);
    expect(html).toContain('data-state="buy"');                         // control: something really is on sale in this render
    expect(words(html)).toContain('Checkout is Stripe test mode. Buy buttons do not charge a live card.');
    expect(html).toContain('data-price');
    expect(html).not.toContain('[OWNER:');                              // the About blanks stay the admin's
  });
});

describe('the rule (lib/creator/publicSections.ts)', () => {
  it('only the admin is the owner\'s view: the same rule as lib/admin/requireAdmin.ts', () => {
    expect(seesOwnerMarks({ role: 'admin' })).toBe(true);
    for (const v of [null, undefined, {}, { role: null }, { role: 'user' }, { role: 'coach' }, { role: 'owner' }, { role: 'ADMIN' }]) expect(seesOwnerMarks(v), JSON.stringify(v)).toBe(false);
    expect(read('lib/admin/requireAdmin.ts')).toContain("return role === 'admin'");
  });
  it('PublicCopy: unfinished copy is nothing for the public and the marked copy for the owner; finished copy is the same for both', () => {
    const open = PUBLIC_PAGE_COPY.press.body, done = ['Finished words.'] as const;
    expect(renderToStaticMarkup(<PublicCopy parts={open} ownerView={false} />)).toBe('');
    expect(renderToStaticMarkup(<PublicCopy parts={open} ownerView />)).toContain('[OWNER: number]');
    expect(renderToStaticMarkup(<PublicCopy parts={done} ownerView={false} />)).toBe(renderToStaticMarkup(<PublicCopy parts={done} ownerView />));
    expect(renderToStaticMarkup(<PublicCopy parts={done} ownerView={false} />)).toContain('Finished words.');
  });
  it('a section comes back by itself when its blank is filled (nothing else to switch on)', () => {
    const p = mediaKitProfile();
    const now = mediaKitShown(MEDIA_KIT, p, false);
    expect(now).toEqual({ bio: false, highlights: false, partners: false, packages: [] });
    const filled = mediaKitShown(
      { ...MEDIA_KIT, highlights: ['A real highlight.'], highlightsArePlaceholder: false, partnersConfirmed: true, packages: MEDIA_KIT.packages.map((k, i) => ({ ...k, priceIsExample: i !== 0 })) },
      p && { ...p, bio: 'A real bio.' }, false);
    expect(filled.bio && filled.highlights && filled.partners).toBe(true);
    expect(filled.packages.map((k) => k.id)).toEqual([MEDIA_KIT.packages[0].id]);
    expect(linePending('Bio details are pending confirmation.')).toBe(true);
    expect(linePending('  ')).toBe(true);
    expect(linePending('Dunk coach since 2012.')).toBe(false);
    expect(copyFinished(['a', 'b'])).toBe(true);
    expect(copyFinished(PUBLIC_PAGE_COPY.team.body)).toBe(false);
  });
  it('nothing the owner wrote was deleted: every blank, flag and example is still in the data', () => {
    expect(Object.values(PUBLIC_PAGE_COPY).flatMap((c) => ownerBlanks(c.body))).toEqual(['number', 'press email', 'monthly players, as of date', 'packages and rates', 'profiles',
      'link to the application, P2', 'brand policy link', 'days']);
    expect(MEDIA_KIT.packages.map((k) => [k.name, k.priceCents, k.priceIsExample])).toEqual([['Sponsored reel (EXAMPLE)', 100000, true], ['Story set (EXAMPLE)', 50000, true], ['Event appearance (EXAMPLE)', 250000, true]]);
    expect(MEDIA_KIT.highlights).toEqual(['Highlights are pending confirmation.']);
    expect(MEDIA_KIT.partnersConfirmed).toBe(false);
    expect(MEDIA_KIT.pastPartners.length).toBeGreaterThan(0);
    expect(PROFILES[0].bio).toBe('Bio details are pending confirmation.');
    expect(AUDIENCE_STATS.isExample).toBe(true);
  });
});
