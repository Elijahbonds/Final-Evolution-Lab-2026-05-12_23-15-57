import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireYardOwner } from '@/lib/agents/yardAccess';
import { AgentYardLoader } from './loader';

export const dynamic = 'force-dynamic';

/**
 * THE AGENT YARD (docs/AGENT-YARD.md). Owner, 2026-12-28: "get all of my agents working in the Hub, in the 3D FEL Hub
 * where I can see all of my agents working, giving them a physical body."
 *
 * The Venice hub with the fleet standing in it: a body per agent, its posture and its lamp set by what git says it is
 * doing. OWNER ONLY — `requireYardOwner()` allows a local `next dev` server, and otherwise only an admin while
 * AGENT_YARD_ENABLED is on; anything else is a 404. Never linked, never indexed. It launches nothing and changes
 * nothing: it reads local git and draws.
 */
export const metadata: Metadata = {
  title: 'Agent yard',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default async function AgentYardPage() {
  if (!(await requireYardOwner())) notFound();
  // the doorway is switched on by the server alone, and only by the exact value '1'
  const doorEnabled = process.env.AGENT_OFFICE_DOOR_ENABLED === '1';
  return <AgentYardLoader doorEnabled={doorEnabled} />;
}
