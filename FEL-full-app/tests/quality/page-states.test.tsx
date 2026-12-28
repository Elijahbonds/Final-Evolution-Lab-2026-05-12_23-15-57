// WAITING AND FAILURE SCREENS (docs/QUALITY-PLAN.md Q10, guard rail "each tab has both"). A folder walk.
//   - every tab and the root has a branded failure screen (an error.tsx on the kit, or the /play layout's boundary);
//   - the root has a not-found page;
//   - every loading.tsx / error.tsx in the app draws the kit's screen, and the failure screen shows no error text;
//   - a loading.tsx only sits above pages that never redirect() or notFound(): Next streams a page that has one, and a
//     streamed page answers 200 before the page can redirect or 404 (a "soft 404", and the flag-gated 404s under /play
//     are checked by status). This is why /play, /train and /profile have a failure screen and no loading.tsx yet.
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { ErrorScreen, LoadingScreen, ERROR_TITLE } from '@/components/ui/fel/page-states';
import { GENERIC_CRASH_COPY } from '@/components/reliability/global-error-boundary';

const APP = join(__dirname, '..', '..', 'app');
const read = (f: string) => readFileSync(join(APP, f), 'utf8');
function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p, out); else out.push(relative(APP, p));
  }
  return out;
}
const files = walk(APP);
const loadings = files.filter((f) => /(^|\/)loading\.tsx$/.test(f));
const errors = files.filter((f) => /(^|\/)error\.tsx$/.test(f));

/** Does anything under this folder redirect or 404 from the server? */
export const streamsUnsafely = (src: string): boolean => /\b(notFound|redirect|permanentRedirect)\(/.test(src);

describe('waiting and failure screens', () => {
  it('the root has a failure screen, a crash screen and a not-found page', () => {
    for (const f of ['error.tsx', 'global-error.tsx', 'not-found.tsx']) expect(existsSync(join(APP, f)), f).toBe(true);
  });

  it('every tab has a branded failure screen', () => {
    expect(read('play/layout.tsx')).toContain('<GlobalErrorBoundary');   // the /play boundary, with the session reassurance
    for (const tab of ['train', 'profile', 'coach']) expect(errors, tab).toContain(`${tab}/error.tsx`);
  });

  it('every error.tsx and loading.tsx draws the kit screen and nothing of its own', () => {
    expect(errors.length).toBeGreaterThanOrEqual(4);
    expect(loadings.length).toBeGreaterThanOrEqual(6);
    for (const f of errors) {
      const s = read(f);
      expect(s, f).toContain("from '@/components/ui/fel/page-states'");
      expect(s, f).toContain('<ErrorScreen');
      expect(s, f).toMatch(/^'use client';/);
      expect(s, f).not.toMatch(/error\.(message|stack|digest)|className=/);
    }
    for (const f of loadings) {
      const s = read(f);
      expect(s, f).toContain('<LoadingScreen');
      expect(s, f).not.toMatch(/className=/);
    }
  });

  it('the scan sees a redirect and a 404 (controls)', () => {
    expect(streamsUnsafely("if (!session) redirect(loginPath('/x'));")).toBe(true);
    expect(streamsUnsafely('if (!row) notFound();')).toBe(true);
    expect(streamsUnsafely('export default function Page() { return <main /> }')).toBe(false);
  });

  it('a loading.tsx only sits above pages that never redirect or 404 on the server', () => {
    const bad: string[] = [];
    for (const l of loadings) {
      const dir = dirname(l);
      for (const f of files) {
        if (!(dir === '.' || f.startsWith(`${dir}/`)) || !/\.(tsx|ts)$/.test(f)) continue;
        if (streamsUnsafely(read(f))) bad.push(`${l} is above ${f}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('the failure screen says it plainly: the approved words, a retry, a way home, and never the error', () => {
    const html = renderToStaticMarkup(createElement(ErrorScreen, { error: Object.assign(new Error('ECONNREFUSED prisma P1001 at Object.query'), { digest: 'abc123' }), homeHref: '/train', homeLabel: 'Back to Train' }));
    expect(html).toContain(ERROR_TITLE.replace("'", '&#x27;'));
    expect(html).toContain(GENERIC_CRASH_COPY);
    expect(html).toContain('data-testid="fel-error-retry"');
    expect(html).toContain('href="/train"');
    expect(html).toContain('data-fel-title="page"');
    expect(html).not.toMatch(/ECONNREFUSED|prisma|P1001|abc123|stack|digest|undefined|Error:/);
  });

  it('the waiting screen is the kit skeleton and is announced once', () => {
    const html = renderToStaticMarkup(createElement(LoadingScreen, {}));
    expect(html).toContain('role="status"');
    expect((html.match(/data-fel-skeleton/g) ?? []).length).toBeGreaterThanOrEqual(4);
  });
});
