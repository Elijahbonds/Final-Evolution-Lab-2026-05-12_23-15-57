// Owner 2026-12-26, "Hide the unfinished sections": on /team, /work-with-us, /press and /media-kit the public is shown no [OWNER: …]
// marker, no EXAMPLE, no red draft bar and no "pending confirmation" line; the signed-in admin still sees every one of them; nothing
// was deleted from the data; and each page still has finished content of its own (no page went empty, so no words were invented).
//
// Owner 2026-12-26, later: "Hide only the sentence with the blank". A copy paragraph is hidden a sentence at a time: the finished
// sentences are public again, word for word; the ones with a blank are not. The guard above is unchanged.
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
import { OWNER_HELD_SENTENCES, copyFinished, copySentences, linePending, mediaKitShown, publicCopyText, seesOwnerMarks, sentenceFinished } from '@/lib/creator/publicSections';
import type { CopyPart } from '@/lib/creator/creatorCatalog';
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
    // TEST CHANGED (owner, decision card 2026-12-26: "Hide until you rewrite"): these two lines required the About heading over the one
    // finished sentence, "The books behind it are below." The owner holds that sentence, so the public gets neither it nor a heading
    // over nothing; the admin still gets both.
    expect(press).not.toContain('About Final Evolution Lab');
    expect(words(press)).not.toContain('The books behind it are below.');
    expect(words(await render('/press', ADMIN))).toContain('The books behind it are below.');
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
  it('PublicCopy: copy with no finished sentence is nothing for the public and the marked copy for the owner; finished copy is the same for both', () => {
    const open = PUBLIC_PAGE_COPY.press.body, done = ['Finished words.'] as const;
    // owner 2026-12-26 ("hide only the sentence with the blank"): the whole paragraph is nothing only when no sentence of it is finished
    expect(renderToStaticMarkup(<PublicCopy parts={PUBLIC_PAGE_COPY.workWithUs.body} ownerView={false} />)).toBe('');
    expect(renderToStaticMarkup(<PublicCopy parts={PUBLIC_PAGE_COPY.team.body} ownerView={false} />)).toBe('');
    // TEST CHANGED (owner, decision card 2026-12-26: "Hide until you rewrite"): was toBe('The books behind it are below.'); that
    // sentence is owner-held, so the public gets nothing of this paragraph and the admin gets the sentence, word for word
    expect(renderToStaticMarkup(<PublicCopy parts={open} ownerView={false} />)).toBe('');
    expect(words(renderToStaticMarkup(<PublicCopy parts={open} ownerView />))).toContain('The books behind it are below.');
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

describe('owner 2026-12-26: only the sentence with the blank is hidden', () => {
  const text = (parts: readonly CopyPart[]): string => publicCopyText(parts);
  const split = (parts: readonly CopyPart[]): string[] => copySentences(parts).map((s) => s.map((p) => (typeof p === 'string' ? p : `[${p.owner}]`)).join('').trim());
  const B = (owner: string): CopyPart => ({ owner });

  it('the four pages, sentence by sentence: what is public again and what stays hidden', () => {
    expect(text(PUBLIC_PAGE_COPY.mediaKit.body)).toBe("We don't run ads. Brands appear as credited, family-safe sponsorships: a venue players play in, a weekly challenge, or a team page. Sponsors receive aggregate results only, never player data.");
    // TEST CHANGED (owner, decision card 2026-12-26: "Hide until you rewrite"): these two were toBe('The books behind it are below.')
    // and toBe('The people building Final Evolution Lab.'). Both sentences are owner-held: nothing of either paragraph is public.
    expect(text(PUBLIC_PAGE_COPY.press.body)).toBe('');
    expect(text([PUBLIC_PAGE_COPY.team.lede, ' ', ...PUBLIC_PAGE_COPY.team.body])).toBe('');
    expect(OWNER_HELD_SENTENCES).toEqual(['The books behind it are below.', 'The people building Final Evolution Lab.']);
    expect(PUBLIC_PAGE_COPY.team.lede).toBe('The people building Final Evolution Lab.');                 // the words are untouched
    expect(PUBLIC_PAGE_COPY.press.body.some((p) => typeof p === 'string' && p.includes('The books behind it are below.'))).toBe(true);
    expect(text(PUBLIC_PAGE_COPY.workWithUs.body)).toBe('');           // every sentence of it holds a blank: the paragraph is not drawn
    expect(split(PUBLIC_PAGE_COPY.mediaKit.body)).toEqual(["We don't run ads.", 'Brands appear as credited, family-safe sponsorships: a venue players play in, a weekly challenge, or a team page.',
      '[monthly players, as of date], [packages and rates].', 'Sponsors receive aggregate results only, never player data.']);
    expect(split(PUBLIC_PAGE_COPY.workWithUs.body)).toEqual(['Teachers can apply to teach on FEL [link to the application, P2].',
      'Brands: we work with family-safe partners only (see our brand policy[brand policy link]).', 'We reply within [days].']);
  });

  it('the pages draw exactly that for the public, and everything for the admin', async () => {
    const kit = words(await render('/media-kit', PUBLIC));
    expect(kit).toContain("We don't run ads. Brands appear as credited, family-safe sponsorships: a venue players play in, a weekly challenge, or a team page. Sponsors receive aggregate results only, never player data.");
    const team = words(await render('/team', PUBLIC));
    // TEST CHANGED (owner, decision card 2026-12-26: "Hide until you rewrite"): both were toContain; the public no longer reads
    // either sentence, and the admin (below) still does
    expect(team).not.toContain('The people building Final Evolution Lab.');
    const press = words(await render('/press', PUBLIC));
    expect(press).not.toContain('The books behind it are below.');
    expect(words(await render('/team', ADMIN))).toContain('The people building Final Evolution Lab.');
    expect(words(await render('/press', ADMIN))).toContain('The books behind it are below.');
    for (const gone of ['sports and movement modes', 'Press and partnership questions']) expect(press).not.toContain(gone);
    const work = words(await render('/work-with-us', PUBLIC));
    for (const gone of ['Teachers can apply to teach on FEL', 'family-safe partners only', 'We reply within']) expect(work).not.toContain(gone);
    // the admin still reads the whole paragraph, blanks marked, in the catalog's own parts
    const adminKit = await render('/media-kit', ADMIN);
    expect(adminKit).toContain('[OWNER: monthly players, as of date]'); expect(words(adminKit)).toContain('Sponsors receive aggregate results only, never player data.');
    expect(words(await render('/press', ADMIN))).toContain('Press and partnership questions:');
    expect(words(await render('/work-with-us', ADMIN))).toContain('We reply within');
  });

  it('nothing is lost or reordered by the split: the sentences joined back are the copy, part for part', () => {
    for (const c of Object.values(PUBLIC_PAGE_COPY)) {
      const flat = (ps: readonly CopyPart[]): string => ps.map((p) => (typeof p === 'string' ? p : `\u0001${p.owner}\u0001`)).join('');
      expect(flat(copySentences(c.body).flat())).toBe(flat(c.body));
      expect(copySentences(c.body).flatMap((s) => ownerBlanks(s))).toEqual(ownerBlanks(c.body));
    }
  });

  it('a full stop that does not end a sentence does not split it: abbreviations, initials, decimals, addresses', () => {
    expect(split(['Brands appear in places, e.g. a venue or a team page. We reply fast.'])).toEqual(['Brands appear in places, e.g. a venue or a team page.', 'We reply fast.']);
    expect(split(['We work with brands, e.g. Nike and others. Next one.'])).toEqual(['We work with brands, e.g. Nike and others.', 'Next one.']);
    expect(split(['Coached by Dr. Bonds and J. Smith since 2012. Ask us.'])).toEqual(['Coached by Dr. Bonds and J. Smith since 2012.', 'Ask us.']);
    expect(split(['Sessions start at $49.50 a month. Version 2.0 is out. Write to press@fel.app today.'])).toEqual(['Sessions start at $49.50 a month.', 'Version 2.0 is out.', 'Write to press@fel.app today.']);
    expect(split(['Venues, challenges, etc. are credited. Done.'])).toEqual(['Venues, challenges, etc. are credited.', 'Done.']);
    expect(split(['Is it free? Yes! It is.'])).toEqual(['Is it free?', 'Yes!', 'It is.']);
    expect(split(['Wait... what? OK.'])).toEqual(['Wait... what?', 'OK.']);
    expect(split(['One sentence with no stop'])).toEqual(['One sentence with no stop']);
    expect(split([])).toEqual([]);
  });

  it('quotes and brackets: the stop inside them ends the sentence after the closing mark', () => {
    expect(split(['He said "We play." Then he left.'])).toEqual(['He said "We play."', 'Then he left.']);
    expect(split(['They call it \u201Cthe Lab.\u201D It is ours.'])).toEqual(['They call it \u201Cthe Lab.\u201D', 'It is ours.']);
    expect(split(['We are small (for now.) We grow.'])).toEqual(['We are small (for now.)', 'We grow.']);
    expect(split(['It is done. "Quoted start." (Bracket start.)'])).toEqual(['It is done.', '"Quoted start."', '(Bracket start.)']);
  });

  it('a blank is one piece whatever it says: a full stop inside its own words never ends a sentence, and never reaches the public', () => {
    const parts: CopyPart[] = ['We are open. Write to ', B('e.g. press@fel.app. Ask Dr. Bonds. Now'), ' for rates. We reply soon.'];
    expect(split(parts)).toEqual(['We are open.', 'Write to [e.g. press@fel.app. Ask Dr. Bonds. Now] for rates.', 'We reply soon.']);
    expect(text(parts)).toBe('We are open. We reply soon.');
    expect(text(parts)).not.toMatch(/Bonds|press@|Write to|for rates/);
    // a sentence that STARTS or ENDS with a blank, two blanks in a row, a blank as the whole copy
    expect(text(['Done. ', B('a'), ' is next. ', B('b'), B('c'), '. Last one.'])).toBe('Done. Last one.');
    expect(text([B('only')])).toBe('');
    expect(text([B('x'), '.'])).toBe('');
    expect(text(['. ', B('x'), ' . '])).toBe('');                       // punctuation left on its own is not a sentence
  });

  it('a sentence with an EXAMPLE, a pending line or a typed marker is hidden like a blank; its neighbours are not', () => {
    expect(text(['We sell reels. A reel is $1000 (EXAMPLE). We reply soon.'])).toBe('We sell reels. We reply soon.');
    expect(text(['Good news. Bio details are pending confirmation. More soon.'])).toBe('Good news. More soon.');
    expect(text(['First. This is a placeholder line. Third.'])).toBe('First. Third.');
    expect(text(['First. Rates: [OWNER: rates]. Third.'])).toBe('First. Third.');
    expect(text(['First. [PLACEHOLDER] Second half. Third.'])).toBe('First. Third.');
    // and in copy with NO blank at all (found by the generated paragraphs below: such copy used to be drawn whole)
    expect(words(renderToStaticMarkup(<PublicCopy parts={['Good news. ', 'Bio details are pending confirmation. ', 'More soon.']} ownerView={false} />)).trim()).toBe('Good news. More soon.');
    expect(words(renderToStaticMarkup(<PublicCopy parts={['Good news. ', 'Bio details are pending confirmation. ', 'More soon.']} ownerView />))).toContain('pending confirmation');
    expect(sentenceFinished(['Real words.'])).toBe(true);
    expect(sentenceFinished(['Real ', B('x'), ' words.'])).toBe(false);
  });

  it('whatever the copy, what the public is given holds no marker (2 000 generated paragraphs)', () => {
    let s = 4242; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const bits: CopyPart[] = ['We play. ', 'Ask Dr. Bonds, e.g. today. ', 'It costs $2.50 a day. ', 'He said "go." ', 'A reel is an EXAMPLE. ', 'Bio is pending confirmation. ', 'see our policy', '). ', ', ', '. ', ' ',
      B('days'), B('a. B. c'), B('EXAMPLE'), 'Final words.', 'no stop here ', '(Open bracket. ', 'What? '];
    let shown = 0;
    for (let n = 0; n < 2000; n++) {
      const parts = Array.from({ length: 1 + Math.floor(rnd() * 7) }, () => bits[Math.floor(rnd() * bits.length)]);
      const out = text(parts);
      for (const re of OWNER_MARKS) expect(out, JSON.stringify(parts)).not.toMatch(re);
      for (const b of ['days', 'a. B. c']) expect(out.includes(b) && ownerBlanks(parts).includes(b) && !parts.some((p) => typeof p === 'string' && p.includes(b)), JSON.stringify(parts)).toBe(false);
      const html = renderToStaticMarkup(<PublicCopy parts={parts} ownerView={false} />);
      expect(html).not.toContain('data-owner-blank'); expect(html).not.toContain('[OWNER');
      if (out) { shown++; expect(words(html).replace(/&quot;/g, '"').replace(/\s+/g, '')).toBe(out.replace(/\s+/g, '')); } else expect(html).toBe('');   // (spaces aside: finished copy is drawn a part a span)
      // the admin is given every part, as before
      if (ownerBlanks(parts).length) expect(renderToStaticMarkup(<PublicCopy parts={parts} ownerView />)).toContain('data-owner-blank');
    }
    expect(shown).toBeGreaterThan(300);
  });
});

