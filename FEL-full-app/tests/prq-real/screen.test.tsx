// The body rating screen for the four made-up people, as a phone would first draw it (docs/PRQ-REAL-PLAN.md section 8).
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import path from 'node:path';
import { build } from 'esbuild';
import BodyRating from '@/components/prq-real/body-rating';
import { BodyRows } from '@/components/prq-real/body-summary';
import TestPage from '@/components/prq-real/test-page';
import type { BodySource, BodyWho } from '@/components/prq-real/use-body';
import { PROFILE_NAV } from '@/lib/prq-real/nav';
import { DEV_PEOPLE } from '@/app/dev/prq/people';
import { ENTRIES, ENTRY_IDS, readTyped } from '@/lib/prq-real/entry';
import { addDraft, NOTHING, writeBody, writeMe, type Me, type Store } from '@/lib/prq-real/phone';

const ROOT = path.resolve(__dirname, '../..');
const memory = (): Store => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } }; };
const person = (id: string, me?: Me): { who: BodyWho; source: BodySource } => {
  const p = DEV_PEOPLE.find((x) => x.id === id)!, store = memory();
  let b = NOTHING;
  for (const [test, typed, days] of p.typed) {
    const r = readTyped(ENTRIES[test], typed);
    if (!r.ok) throw new Error(`${id} ${test}: ${r.why}`);
    b = addDraft(b, r.draft, null, new Date(Date.now() - days * 86_400_000)).body;
  }
  writeBody(store, id, b); writeMe(store, id, me ?? p.me);
  return { who: { owner: id, who: p.who, dobYear: p.who === 'adult' ? new Date().getFullYear() - p.age : null }, source: { account: p.account, store } };
};
const render = (el: ReactElement) => renderToStaticMarkup(el);
const words = (html: string) => html.replace(/<span class="sr-only">[^<]*<\/span>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(/&#x27;/g, '’');
const overallOf = (h: string) => /data-prq-overall[^>]*><span[^>]*>[^<]*<\/span>(\d+)/.exec(h)?.[1];
const page = (id: string, me?: Me) => render(createElement(BodyRating, { ...person(id, me), nav: PROFILE_NAV }));

describe('the four people', () => {
  it('the man: one big number, five rated, his real results in both units, one main button', () => {
    const h = page('man'), w = words(h);
    expect(overallOf(h)).toBe('76');
    expect(w).toContain('5 of 6 rated');
    expect(w).toContain('38.0 cm (15.0 in)');
    expect(w).toContain('3.8 cm better');
    expect(w).toMatch(/Better than \d+ % of men 30 to 34/);
    expect(w).toContain('No comparison yet');
    expect(w).toContain('120 kg (265 lb) x 5, 1.4 x body weight');
    expect(w).toContain('Right 6.5 cm: close');
    expect(w).toContain('Which test was it?');
    expect(h.match(/data-fel-primary/g)).toHaveLength(1);
    for (const m of h.matchAll(/<(?:p|li|span|summary|label|legend)[^>]*>([^<]+)/g)) expect(m[1].split(/\s+/).length, m[1]).toBeLessThan(40);
  });
  it('hoops has its own card with real makes and percentages, and no rating', () => {
    const h = page('man'), card = h.slice(h.indexOf('id="hoops"'), h.indexOf('id="about-you"')), w = words(card);
    expect(w).toContain('41 of 96');
    expect(w).toContain('43 %');
    expect(w).toMatch(/At the rim 14 of 20 , 70 %|At the rim 14 of 20, 70 %/);
    expect(w).toContain('1,212 dribbles');
    expect(card).not.toContain('Rating ');
  });
  it('the woman: two ratings make no overall and say how many are left; not yet asked means the middle of both', () => {
    const w = words(page('woman'));
    expect(w).toContain('1 more to get your rating');
    expect(w).toContain('the middle of men and women');
    expect(words(page('woman', { group: 'women', bodyKg: null }))).toContain('Compared with women your age');
  });
  it('a result with no rating still says which test it came from', () => {
    for (const [who, id, name, result] of [['man', 'speed', '40 yd sprint', '5.30 s'], ['teen', 'jump', 'Standing long jump', '206 cm']] as const) {
      const card = page(who).split(`id="${id}"`)[1].split('</section>')[0];
      const [before, after] = words(`<i ${card}`).split(result);
      expect(after, who).toBeDefined();
      expect(before, who).toContain(name);
    }
  });
  it('the teen: results, days and what moved; no number from 60 to 99, no comparison, no question about sex or weight', () => {
    const h = page('teen'), w = words(h);
    expect(w).toContain('206 cm (6 ft 9 in)');
    expect(w).toContain('16 cm better');
    expect(w).toContain('3 of 6 tested');
    expect(h).not.toMatch(/data-prq-overall|data-prq-bar|>Rating |id="about-you"|id="hoops"/);
    expect(w).not.toMatch(/better than|your age|of (men|women)|compare/i);
    expect(w).not.toMatch(/share/i);
  });
  it('the empty account: no number is invented, and every rating but Speed can be started', () => {
    const h = page('empty'), w = words(h);
    expect(w).toContain('3 more to get your rating');
    expect(w.match(/Not tested yet/g)).toHaveLength(6);
    expect(h).not.toMatch(/Rating <\/span>|data-prq-overall/);
    expect(h).toContain('/profile/body/standing-long-jump');
  });
  it('offline: what the phone has is still there, and it says the rest is missing', () => {
    const p = person('woman');
    const w = words(render(createElement(BodyRating, { ...p, source: { ...p.source, account: null }, nav: PROFILE_NAV })));
    expect(w).toContain('We could not reach your account');
    expect(w).toContain('172 cm (5 ft 8 in)');
  });
  it('no judging, promising or tier word on any screen, and nothing about health or looks', () => {
    const all = [...DEV_PEOPLE.map((p) => page(p.id)), ...ENTRY_IDS.map((id) => render(createElement(TestPage, { id, ...person('man'), nav: PROFILE_NAV })))].map(words).join(' ');
    expect(all).not.toMatch(/\b(primed|elite|ready|recovering|weak\w*|obese|overweight|bmi|healthy|injury risk|guarantee|you will jump|leaderboard|rank(?!ed))\b/i);
  });
});

describe('the owner’s words', () => {
  it('the comparison group and body weight read exactly as approved', () => {
    const h = page('empty'), me = h.slice(h.indexOf('id="about-you"'));
    expect(me).toContain('>Compare me with:</legend>');
    expect([...me.matchAll(/type="radio"[^>]*value="(\w+)"/g)].map((m) => m[1]).join(' / ')).toBe('women / men / both');
    expect(me).toContain('>Stays on this device. You can change or clear it any time.</p>');
    expect(me).toContain('>Body weight, only to show a lift against it. Stays on this device.</label>');
    expect(me).not.toContain('checked=""');
  });
});

describe('a test’s own page', () => {
  it('every one of them: steps, a labelled box for each number, one main button, and where it is kept', () => {
    for (const id of ENTRY_IDS) {
      const h = render(createElement(TestPage, { id, ...person('empty'), nav: PROFILE_NAV }));
      expect(h.match(/data-fel-primary/g), id).toHaveLength(1);
      expect(h, id).toContain('Kept on this phone, not in your account.');
      for (const [tag] of h.matchAll(/<input[^>]*>/g)) {
        const labelled = /aria-label=/.test(tag) || h.includes(`for="${/ id="([^"]+)"/.exec(tag)?.[1]}"`) || /type="radio"/.test(tag);
        expect(labelled, `${id}: ${tag}`).toBe(true);
      }
    }
  });
  it('camera checks are an adult’s; the runs that tire you out say there is another test', () => {
    const at = (id: 'cmjHips' | 'shuttle20m', p: string) => words(render(createElement(TestPage, { id, ...person(p), nav: PROFILE_NAV })));
    expect(at('cmjHips', 'man')).toContain('Measure it with the camera');
    expect(at('cmjHips', 'teen')).not.toContain('camera');
    expect(at('shuttle20m', 'man')).toContain('pick another test');
  });
});

describe('the Profile tab’s rows', () => {
  it('shows a number, or the real result, or that it is not tested', () => {
    const w = words(render(createElement(BodyRows, { ...person('man'), nav: PROFILE_NAV })));
    expect(w).toMatch(/Jump 82/);
    expect(w).toContain('5.30 s');
    expect(words(render(createElement(BodyRows, { ...person('empty'), nav: PROFILE_NAV })))).toContain('Not tested');
  });
});

describe('the development page is not in a production build', () => {
  const made = async (env: 'production' | 'development') => {
    const r = await build({
      entryPoints: [path.join(ROOT, 'app/dev/prq/page.tsx')], bundle: true, write: false, format: 'esm', platform: 'browser', jsx: 'automatic', minifySyntax: true, splitting: false,
      define: { 'process.env.NODE_ENV': JSON.stringify(env) }, external: ['next', 'next/*', 'react', 'react/*', 'react-dom'], alias: { '@': ROOT }, logLevel: 'silent',
    });
    return r.outputFiles.map((f) => f.text).join('');
  };
  let prod = '', dev = '';
  beforeAll(async () => { [prod, dev] = await Promise.all([made('production'), made('development')]); });
  it('none of the made-up people is in the shipped page; the development one has all four (control)', () => {
    for (const p of DEV_PEOPLE) { expect(dev).toContain(p.name); expect(prod).not.toContain(p.name); }
    expect(prod).not.toMatch(/Made-up|people\.ts/);
    expect(prod.length).toBeLessThan(2000);
  });
  it('and it is a 404 there', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.doMock('next/navigation', () => ({ notFound: () => { throw new Error('404'); } }));
    vi.resetModules();
    const { default: Page } = await import('@/app/dev/prq/page');
    expect(() => Page()).toThrow('404');
    vi.unstubAllEnvs(); vi.doUnmock('next/navigation');
  });
});
