/**
 * /dev/group-session — the coach's board and the athlete's screen for a live group session, driven by the real session
 * engine (lib/group-sessions) over an in-memory transport with simulated athletes. No camera, no network, no database.
 * The query is ./harness.tsx's. docs/GROUP-SESSIONS-PLAN.md is the plan.
 *
 * Not linked from nav. Hard 404 outside development, like the other dev harnesses. Group sessions ship off
 * (lib/group-sessions/switches.ts GROUP_SESSIONS_ON = 0): this page is the only place the screens are drawn.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GroupSessionHarness, type HarnessQuery } from './harness';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'FEL — Group Session Harness',
  robots: { index: false, follow: false },
};

export default function DevGroupSessionPage({ searchParams }: { searchParams: HarnessQuery }) {
  if (process.env.NODE_ENV !== 'development') notFound();
  return <GroupSessionHarness q={searchParams} />;
}
