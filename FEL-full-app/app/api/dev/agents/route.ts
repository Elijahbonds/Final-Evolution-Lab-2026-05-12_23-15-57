import { NextResponse } from 'next/server';
import { takeSurvey } from '@/lib/agents/surveyRun';
import { emptySurvey } from '@/lib/agents/survey';

export const dynamic = 'force-dynamic';

/**
 * GET /api/dev/agents — the fleet's pulse, read from local git (docs/AGENT-YARD.md).
 *
 * DEV ONLY. Outside `next dev` this is a 404, like the `app/dev` pages it serves. It is never linked, never indexed,
 * and no player route calls it. It reads git and nothing else: no fetch, no push, no agent is contacted (see
 * lib/agents/surveyRun.ts). A failure comes back as an empty survey with the reason in `notes`, so the yard stands
 * everyone at their post and says why, rather than showing a cheerful yard built on nothing.
 */
export async function GET() {
  if (process.env.NODE_ENV !== 'development') {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }
  try {
    return NextResponse.json(await takeSurvey());
  } catch (e) {
    const s = emptySurvey(Date.now());
    return NextResponse.json({ ...s, notes: [...s.notes, `survey failed: ${(e as Error).message}`] });
  }
}
