'use client';
// The body screens, loaded only when a page that has them is drawn: with prq.realOn at 0 nothing here is in any page's first load. Nothing is drawn
// on the server, because what is typed is on this phone.
import dynamic from 'next/dynamic';
import { Loading } from './bits';

export const LazyBodyRating = dynamic(() => import('./body-rating'), { ssr: false, loading: () => <Loading /> });
export const LazyTestPage = dynamic(() => import('./test-page'), { ssr: false, loading: () => <Loading rows={2} /> });
export const LazyBodyBadge = dynamic(() => import('./body-summary').then((m) => m.BodyBadge), { ssr: false });
export const LazyBodyRows = dynamic(() => import('./body-summary').then((m) => m.BodyRows), { ssr: false });
/** Its place is kept while it loads, so the page under it does not jump. */
export const LazyNextMove = dynamic(() => import('./next-move').then((m) => m.NextMoveCard), { ssr: false, loading: () => <span aria-hidden className="fel-skeleton mt-6 block h-44 w-full md:h-28" /> });
