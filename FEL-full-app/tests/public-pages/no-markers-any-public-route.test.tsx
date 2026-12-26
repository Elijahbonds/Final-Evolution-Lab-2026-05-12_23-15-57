// QUALITY-PLAN guard (2026-12-26): NO public route shows an owner marker, a placeholder or a debug marker to a visitor.
// tests/public-pages/unfinished-hidden.test.tsx holds the four creator pages in detail; this one holds EVERY route in
// lib/seo/publicPages.ts (the list the sitemap is built from), so a new public page is covered the day it is listed.
// Two layers: the page is rendered signed out and its words are read; and the page's own source is scanned, so a marker
// behind a state the render does not reach is caught too.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next-auth', () => ({ getServerSession: async () => null }));
vi.mock('next-auth/react', async () => { const { createContext } = await import('react'); return { SessionContext: createContext({ data: null, status: 'unauthenticated' }), useSession: () => ({ data: null, status: 'unauthenticated' }), signIn() {}, signOut() {}, SessionProvider: ({ children }: { children: unknown }) => children }; });
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({ prisma: {} }));
vi.mock('@/lib/creator/inquiryStore', () => ({ inquiriesReady: async () => true }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/', useRouter: () => ({ push() {}, replace() {}, refresh() {}, back() {}, prefetch() {} }), useSearchParams: () => new URLSearchParams(),
  notFound: () => { throw new Error('notFound'); }, redirect: (to: string) => { throw new Error(`redirect:${to}`); },
}));
vi.mock('next/headers', () => ({ headers: () => new Map(), cookies: () => ({ get: () => undefined, getAll: () => [] }) }));

import { PUBLIC_STATIC_PATHS, publicPaths } from '@/lib/seo/publicPages';

const ROOT = join(__dirname, '..', '..');
const read = (f: string): string => readFileSync(join(ROOT, f), 'utf8');
const words = (html: string): string => html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');

/** What a visitor must never read. */
export const VISITOR_MARKS: readonly RegExp[] = [
  /\[OWNER/i, /\[PLACEHOLDER\]/i, /\[TODO/i, /\[TBD\]/i, /\bTODO:/, /\bFIXME\b/, /\blorem ipsum\b/i, /\bDEBUG\b/, /\bundefined\b/, /\bNaN\b/, /\[object Object\]/,
];

/** The page file of a public path (a dynamic one resolves to its [slug] folder). */
function pageFile(path: string): string {
  const seg = path === '/' ? [] : path.slice(1).split('/');
  const direct = join('app', ...seg, 'page.tsx');
  if (existsSync(join(ROOT, direct))) return direct;
  const dyn = join('app', ...seg.slice(0, -1), '[slug]', 'page.tsx');
  if (existsSync(join(ROOT, dyn))) return dyn;
  throw new Error(`no page file for ${path}`);
}

// A route the test cannot draw is named here with the reason; it is still source-scanned. The list only shrinks.
const NOT_RENDERED: Record<string, string> = {};

async function draw(path: string): Promise<string> {
  const seg = path === '/' ? [] : path.slice(1).split('/');
  const file = pageFile(path);
  const mod = (await import(/* @vite-ignore */ join(ROOT, file))) as { default: (p: unknown) => Promise<ReactElement> | ReactElement };
  const params = file.includes('[slug]') ? { slug: seg[seg.length - 1] } : {};
  return renderToStaticMarkup(await mod.default({ params, searchParams: {} }));
}

describe('every public route, signed out: no owner marker, placeholder or debug marker', () => {
  it('the list is the sitemap\'s own, and it is not empty', () => {
    expect(PUBLIC_STATIC_PATHS.length).toBeGreaterThanOrEqual(18);
    expect(publicPaths().length).toBeGreaterThan(PUBLIC_STATIC_PATHS.length);
  });

  for (const path of publicPaths()) {
    it(`${path}: what a visitor reads`, async () => {
      if (NOT_RENDERED[path]) return;
      const text = words(await draw(path));
      expect(text.length, `${path} drew nothing`).toBeGreaterThan(40);
      for (const re of VISITOR_MARKS) expect(text, `${path} shows ${re}`).not.toMatch(re);
    });
  }

  for (const path of PUBLIC_STATIC_PATHS) {
    it(`${path}: the page's own source holds no bare marker`, () => {
      const src = read(pageFile(path)).split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l)).join('\n');
      for (const re of [/\[OWNER/i, /\[PLACEHOLDER\]/i, /\blorem ipsum\b/i]) expect(src, `${path} ${re}`).not.toMatch(re);
    });
  }

  it('control: the scan catches a planted marker, and passes clean words', () => {
    const planted = words('<p>Rates: [OWNER: rate card]</p>');
    expect(VISITOR_MARKS.some((re) => re.test(planted))).toBe(true);
    expect(VISITOR_MARKS.some((re) => re.test(words('<p>[PLACEHOLDER]</p>')))).toBe(true);
    expect(VISITOR_MARKS.some((re) => re.test(words('<p>Score: NaN</p>')))).toBe(true);
    expect(VISITOR_MARKS.some((re) => re.test(words('<p>Books and audiobooks by Elijah Bonds.</p>')))).toBe(false);
  });

  it('the routes this test cannot draw are named, with a reason, and the list only shrinks', () => {
    expect(Object.keys(NOT_RENDERED).length).toBeLessThanOrEqual(0);
  });
});
