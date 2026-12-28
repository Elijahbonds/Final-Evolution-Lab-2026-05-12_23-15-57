import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AgentYardLoader } from './loader';

export const dynamic = 'force-dynamic';

/**
 * THE AGENT YARD (docs/AGENT-YARD.md). Owner, 2026-12-28: "get all of my agents working in the Hub, in the 3D FEL Hub
 * where I can see all of my agents working, giving them a physical body."
 *
 * The Venice hub with the fleet standing in it: a body per agent, its posture and its lamp set by what git says it is
 * doing. Hard 404 outside `next dev` (the shared app/dev rule); never linked, never indexed. It launches nothing and
 * changes nothing: it reads local git and draws.
 */
export const metadata: Metadata = {
  title: 'Agent yard',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function AgentYardPage() {
  if (process.env.NODE_ENV !== 'development') notFound();
  return <AgentYardLoader />;
}
