import { NextResponse } from 'next/server';
import { takeSurvey } from '@/lib/agents/surveyRun';
import { emptySurvey } from '@/lib/agents/survey';
import { isYardFreshnessEnabled, isYardUnclaimedEnabled, requireYardOwner } from '@/lib/agents/yardAccess';

export const dynamic = 'force-dynamic';

/**
 * GET /api/owner/agents — the fleet's pulse, read from local git (docs/AGENT-YARD.md).
 *
 * OWNER ONLY. `requireYardOwner()` lets this through on a local `next dev` server, and otherwise only when
 * AGENT_YARD_ENABLED is on AND the caller is an admin (lib/agents/yardAccess.ts). Everything else is a 404, never a
 * 403 — the yard shows branch names and commit subjects, so a refusal does not confirm there is anything here.
 *
 * It reads git and nothing else: no fetch, no push, no agent is contacted (lib/agents/surveyRun.ts). A failure comes
 * back as an empty survey with the reason in `notes`, so the yard stands everyone at their post and says why, rather
 * than showing a cheerful yard built on nothing.
 */
export async function GET() {
  if (!(await requireYardOwner())) {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }
  try {
    // the unclaimed list is worked out only when the owner's switch asks for it, so with it off the
    // branch names of work outside the convention never leave this process
    return NextResponse.json(await takeSurvey({ unclaimed: isYardUnclaimedEnabled(), freshness: isYardFreshnessEnabled() }));
  } catch (e) {
    const s = emptySurvey(Date.now());
    return NextResponse.json({ ...s, notes: [...s.notes, `survey failed: ${(e as Error).message}`] });
  }
}
