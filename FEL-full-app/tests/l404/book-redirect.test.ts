// L-404 (FE PM, Dec 1 2026): /book had no page and 404'd on the live site. Middleware now sends it to /press, the book
// shop, the same place /books goes, with no session needed. /founders and /studio are deliberately left alone.
import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { BOOK_REDIRECT_TARGET, config, isBookRedirect, isPublicRoute, middleware, PUBLIC_ROUTE_ALLOWLIST } from '../../middleware';
import { GET as booksGet } from '../../app/books/route';

// next's own matcher compiler: the same code `next build` / `next start` use for config.matcher.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { getMiddlewareMatchers } = require('next/dist/build/analysis/get-page-static-info');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { getMiddlewareRouteMatcher } = require('next/dist/shared/lib/router/utils/middleware-route-matcher');
const nextMatch = getMiddlewareRouteMatcher(getMiddlewareMatchers(config.matcher, {}));
const matcherHits = (pathname: string): boolean => !!nextMatch(pathname, {} as never, {});

const guest = (path: string) => middleware(new NextRequest(`http://fel.test${path}`));

describe('L-404: /book redirects to /press', () => {
  it('the real matcher reaches middleware for /book, and /book is public', () => {
    expect(matcherHits('/book')).toBe(true);
    expect(PUBLIC_ROUTE_ALLOWLIST).toContain('/book');
    expect(isPublicRoute('/book')).toBe(true);
    expect(isBookRedirect('/book')).toBe(true);
    expect(isBookRedirect('/book/')).toBe(true);
  });

  it('GET /book with no session is a temporary 307 to /press, never to login', () => {
    const res = guest('/book');
    expect(res.status).toBe(307);
    const location = res.headers.get('location') ?? '';
    expect(new URL(location, 'http://fel.test').pathname).toBe('/press');
    expect(new URL(location, 'http://fel.test').origin).toBe('http://fel.test');
    expect(location).not.toMatch(/\/login/);
    expect(BOOK_REDIRECT_TARGET).toBe('/press');
  });

  it('a trailing slash or a query string still lands on /press, and the query is not carried over', () => {
    for (const path of ['/book/', '/book?ref=ig']) {
      const res = guest(path);
      expect(res.status, path).toBe(307);
      const to = new URL(res.headers.get('location') ?? '', 'http://fel.test');
      expect(to.pathname, path).toBe('/press');
      expect(to.search, path).toBe('');
    }
  });

  it('goes where /books goes', () => {
    const books = booksGet();
    expect(books.headers.get('location')).toBe('/press');
    const res = guest('/book');
    expect(new URL(res.headers.get('location') ?? '', 'http://fel.test').pathname).toBe(books.headers.get('location'));
  });

  it('only the exact /book path redirects: /books, /bookings, /book/x and /press/book are not caught', () => {
    for (const path of ['/books', '/bookings', '/book/x', '/press/book', '/bookshelf']) {
      expect(isBookRedirect(path), path).toBe(false);
      const res = guest(path);
      expect(res.status, path).not.toBe(307);
      expect(res.headers.get('location'), path).toBeNull();
    }
  });
});

describe('L-404: /founders and /studio are unaffected', () => {
  for (const path of ['/founders', '/founders/', '/studio', '/studio/']) {
    it(`${path} is not redirected or allow-listed by this change`, () => {
      expect(isBookRedirect(path)).toBe(false);
      expect(isPublicRoute(path)).toBe(false);
      const res = guest(path);
      expect(res.status).toBe(200);
      expect(res.headers.get('location')).toBeNull();
    });
  }

  it('the matcher still does not reach middleware for /founders or /studio', () => {
    for (const path of ['/founders', '/studio']) expect(matcherHits(path), path).toBe(false);
  });
});
