import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireProblemBoardOwner } from '@/lib/hub/problemBoard/access';
import { getBoardState } from '@/lib/hub/problemBoard/store';
import { ProblemBoardView } from './ProblemBoardView';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

/**
 * THE PROBLEMS & IMPROVEMENTS BOARD. Owner, 2026-12-28: "I need a system for all of my agents to propose solutions
 * to problems they encounter to each other in the hub" and "They should also be able to suggest improvements."
 *
 * OWNER ONLY, SWITCHED OFF BY DEFAULT: HUB_PROBLEM_BOARD_ENABLED must be exactly '1', and the caller must be the
 * owner. Anything else is a 404. Never linked, never indexed. Read-only view over the in-memory board.
 */
export async function generateMetadata(): Promise<Metadata> {
  const allowed = await requireProblemBoardOwner();
  return {
    title: allowed ? 'Problems & Improvements board' : 'Not found',
    robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  };
}

export default async function ProblemBoardPage() {
  if (!(await requireProblemBoardOwner())) notFound();
  const state = getBoardState();
  return <ProblemBoardView cards={state.cards} />;
}
