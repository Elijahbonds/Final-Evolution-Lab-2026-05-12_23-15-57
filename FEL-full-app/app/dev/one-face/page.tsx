/**
 * /dev/one-face — the shared face (lane/one-face, ui.oneFace) beside what each screen draws today, with made-up people.
 * The real components: the coach's roster strip, the group video tile with the camera off, the team page's photo.
 * Not linked from nav. Hard 404 outside development, like the other dev harnesses.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { OneFaceSheet } from './sheet';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'FEL — One Face', robots: { index: false, follow: false } };

export default function DevOneFacePage({ searchParams }: { searchParams: { side?: string } }) {
  if (process.env.NODE_ENV !== 'development') notFound();
  return <div className="min-h-screen bg-fel-bg p-4"><OneFaceSheet side={searchParams.side === 'new' ? 'new' : 'old'} /></div>;
}
