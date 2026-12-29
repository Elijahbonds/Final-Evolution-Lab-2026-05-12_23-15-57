import { NextResponse } from 'next/server';
import { requireProblemBoardOwner } from '@/lib/hub/problemBoard/access';
import { getBoardState } from '@/lib/hub/problemBoard/store';
import { exportHook, wallboardData } from '@/lib/hub/problemBoard/engine';

export const dynamic = 'force-dynamic';

/**
 * GET /api/owner/problem-board: the Problems & Improvements board, read-only.
 *
 * OWNER ONLY, AND SWITCHED OFF BY DEFAULT. requireProblemBoardOwner() answers true only when
 * HUB_PROBLEM_BOARD_ENABLED is exactly '1' AND the caller is the owner. Everything else is a 404.
 * Reads the in-memory board only: no database, no writes.
 */
export async function GET() {
  if (!(await requireProblemBoardOwner())) {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }
  const state = getBoardState();
  return NextResponse.json({ cards: state.cards, wallboard: wallboardData(state), exportHook: exportHook(state) });
}
