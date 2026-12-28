// Where the body screens live. `test` carries ":slug". Text only, so a server page can hand it to the client; the development page has its own.
export interface BodyNav { home: string; test: string }
export const PROFILE_NAV: BodyNav = { home: '/profile/body', test: '/profile/body/:slug' };
export const testHref = (nav: BodyNav, slug: string): string => nav.test.replace(':slug', slug);
