import dynamic from 'next/dynamic';
import { notFound } from 'next/navigation';

// THE BODY RATING, WITH FOUR MADE-UP PEOPLE: a man, a woman, a teen and an empty account (coordinator, 2026-12-27), so the owner can look before
// prq.realOn ships. Development only, twice over: the page is a 404 anywhere else, and the made-up people are behind a branch a production build
// drops, so they are in no shipped file (devPage.test.ts builds it the production way and looks).
const Preview = process.env.NODE_ENV === 'development' ? dynamic(() => import('./preview'), { ssr: false }) : null;

export default function DevPrqPage() {
  if (process.env.NODE_ENV !== 'development' || !Preview) notFound();
  return <Preview />;
}
