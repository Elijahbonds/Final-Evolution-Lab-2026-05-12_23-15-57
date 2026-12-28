// THE PRIVACY SENTENCE HAS TO BE TRUE: "If you choose a comparison group or type a body weight for your body ratings, it is kept on your device and is
// not sent to us." Neither value may be in a request, a log, an analytics event, a crash report or a saved row, and clearing takes it away.
// Here: every module that can hold either value is found from the source and none of them can send; and the store and the screens are run with every way
// out watched. scripts/probes/prq-screen-probe.mts does the same in a real browser, by typing.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import BodyRating from '@/components/prq-real/body-rating';
import { AboutYou } from '@/components/prq-real/about-you';
import { PROFILE_NAV } from '@/lib/prq-real/nav';
import { meKey, readMe, sexOf, UNSAID, writeMe } from '@/lib/prq-real/phone';
import { fetchPrqReal, scoreOf } from '@/lib/prq-real/client';
import { stripComments } from '@/lib/testing/sourceScan';

const ROOT = path.resolve(__dirname, '../..');
const files = (dir: string): string[] => readdirSync(path.join(ROOT, dir)).flatMap((f) => {
  const p = `${dir}/${f}`;
  if (f === 'node_modules' || f === 'generated') return [];
  return statSync(path.join(ROOT, p)).isDirectory() ? files(p) : /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : [];
});
const src = (f: string) => stripComments(readFileSync(path.join(ROOT, f), 'utf8'));

/** Every module that reads or is handed the comparison group, the sex it means or the body weight. */
const HOLD = /\b(readMe|writeMe|meKey|bodyKg|sexOf)\b|prq-real\/phone'|\.\/phone'/;
const OUT = /\bfetch\(|sendBeacon|XMLHttpRequest|WebSocket|EventSource|\btrack\(|lib\/analytics|console\.|reportCrash|navigator\.clipboard|navigator\.share|document\.cookie|router\.(push|replace)|new Error\(|throw /;

describe('who can hold the comparison group and the body weight', () => {
  const holders = ['lib', 'components', 'app'].flatMap(files).filter((f) => HOLD.test(src(f)));
  it('only the body screens and their own maths, and the development page', () => {
    expect(holders.sort()).toEqual([
      'app/dev/prq/people.ts', 'app/dev/prq/preview.tsx',
      'components/prq-real/about-you.tsx', 'components/prq-real/body-rating.tsx', 'components/prq-real/test-page.tsx', 'components/prq-real/use-body.ts',
      'lib/prq-real/fromStored.ts', 'lib/prq-real/mark.ts', 'lib/prq-real/phone.ts', 'lib/prq-real/screen.ts',
    ]);
  });
  it('and none of them can send, log, report or put it in an address', () => {
    expect(OUT.test('fetch("/api")') && OUT.test('track("x", {})') && OUT.test('console.log(1)'), 'the scan finds a way out (control)').toBe(true);
    for (const f of holders) expect(OUT.exec(src(f))?.[0], f).toBeUndefined();
  });
  it('the one request the screens make is the reader’s: a GET with nothing in it', async () => {
    const calls: unknown[][] = [];
    await fetchPrqReal((async (...a: unknown[]) => { calls.push(a); return new Response('null'); }) as typeof fetch);
    expect(calls).toEqual([['/api/prq/real', { credentials: 'same-origin' }]]);
    expect(src('lib/prq-real/client.ts').match(/fetcher\(/g)).toHaveLength(1);
    expect(src('app/api/prq/real/route.ts')).not.toMatch(/\bPOST\b|\bPUT\b|searchParams|req\.json/);
  });
  it('the event bus and the crash report have no place for either', () => {
    for (const f of ['lib/analytics.ts', 'components/reliability/global-error-boundary.tsx']) expect(src(f)).not.toMatch(/localStorage\.key\(|Object\.(keys|entries)\((window\.)?localStorage|fel\.body/);
  });
});

describe('running it with every way out watched', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  it('saving, scoring, drawing and clearing send nothing and print nothing; clearing leaves no key', () => {
    const map = new Map<string, string>(), sent: string[] = [];
    const localStorage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); }, removeItem: (k: string) => { map.delete(k); } };
    const out = (name: string) => (...a: unknown[]) => { sent.push(`${name} ${JSON.stringify(a)}`); return Promise.resolve(new Response('null')); };
    vi.stubGlobal('window', { localStorage }); vi.stubGlobal('fetch', out('fetch')); vi.stubGlobal('navigator', { sendBeacon: out('beacon') });
    for (const k of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, k).mockImplementation((...a) => { sent.push(`${k} ${JSON.stringify(a)}`); });

    writeMe(localStorage, 'me', { group: 'women', bodyKg: 83.7 });
    const who = { owner: 'me', who: 'adult' as const, dobYear: 1992 };
    const account = { who: 'adult' as const, dobYear: 1992, camera: false, results: [], movement: [], unnamed: [], lifts: [{ lift: 'squat' as const, name: 'Squat', kg: 100, reps: 5, how: 'self' as const, at: '2026-12-01' }], hoops: null };
    const html = renderToStaticMarkup(createElement(BodyRating, { who, nav: PROFILE_NAV, source: { account, store: localStorage } }));
    expect(html).toContain('83.7 kg');   // it is on the screen
    expect(html).toContain('1.2 x body weight');
    expect([...html.matchAll(/(?:href|src|action)="([^"]*)"/g)].map((m) => m[1]).join(' ')).not.toMatch(/83\.7|women/);   // and in no address
    renderToStaticMarkup(createElement(AboutYou, { me: readMe(localStorage, 'me'), onChange: () => true }));
    scoreOf(account, sexOf('women'));
    expect([...map.keys()]).toEqual([meKey('me')]);
    expect(JSON.stringify(account)).not.toMatch(/83\.7|women|female/);

    writeMe(localStorage, 'me', { group: null, bodyKg: 83.7 });
    expect(map.get(meKey('me'))).not.toContain('women');
    writeMe(localStorage, 'me', UNSAID);
    expect(map.size).toBe(0);
    expect(sent).toEqual([]);
  });
});
