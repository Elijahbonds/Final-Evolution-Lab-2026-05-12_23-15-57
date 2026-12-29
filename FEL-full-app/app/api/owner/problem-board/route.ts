import { NextResponse } from 'next/server';
import { requireProblemBoardOwner } from '@/lib/hub/problemBoard/access';
import { getBoardState } from '@/lib/hub/problemBoard/store';
import { exportHook, hasValidCyberCheck, hasValidElijahApproval, needsElijahFor, proposalContentHash, proposalNeedsElijah, wallboardData } from '@/lib/hub/problemBoard/engine';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

const NO_STORE = { 'Cache-Control': 'private, no-store' };

/**
 * GET /api/owner/problem-board: the Problems & Improvements board, read-only.
 *
 * OWNER ONLY, AND SWITCHED OFF BY DEFAULT. requireProblemBoardOwner() answers true only when
 * HUB_PROBLEM_BOARD_ENABLED is exactly '1' AND the caller is the owner. Everything else is a 404.
 * Reads the in-memory board only: no database, no writes.
 */
export async function GET() {
  if (!(await requireProblemBoardOwner())) {
    return NextResponse.json({ error: 'not found' }, { status: 404, headers: NO_STORE });
  }
  try {
    const state = getBoardState();
    const cards = state.cards.map((c) => ({
      ...c,
      proposals: c.proposals.map((p) => ({
        ...p,
        needsElijah: proposalNeedsElijah(p),
        needsElijahReasons: Array.isArray(p.touches) ? needsElijahFor(p.touches) : [],
        contentHash: proposalContentHash(c, p),
        elijahApproval: hasValidElijahApproval(c, p) ? p.elijahApproval : undefined,
      })),
      build: { ...c.build, cyberChecked: hasValidCyberCheck(c) },
    }));
    return NextResponse.json({ cards, wallboard: wallboardData(state), exportHook: exportHook(state) }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: 'board unavailable' }, { status: 500, headers: NO_STORE });
  }
}
