import { NextResponse } from 'next/server';
import { isSameOriginRequest, requireChangeQueueOwner } from '@/lib/hub/changeQueue/access';
import { isSafeId } from '@/lib/hub/changeQueue/store';
import { dryRunSplit, DryRunError, markReadyForPushGo } from '@/lib/hub/changeQueue/splitter';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

const NO_STORE = { 'Cache-Control': 'no-store' };
const notFound = () => NextResponse.json({ error: 'not found' }, { status: 404, headers: NO_STORE });

/**
 * POST /api/owner/change-queue/<id>/<action>
 *   split: L2 dry-run. Asks the local models and stores the proposal. Runs nothing else.
 *   keep:  L5. Marks the request ready for the normal push GO. Queue file only; never touches git or main.
 * Undo is not offered in P1a (it comes in P1b), so there is no undo action.
 */
export async function POST(request: Request, ctx: { params: Promise<{ id: string; action: string }> }) {
  if (!(await requireChangeQueueOwner())) return notFound();
  if (!isSameOriginRequest(request)) return notFound();
  const { id, action } = await ctx.params;
  if (!isSafeId(id) || (action !== 'split' && action !== 'keep')) return notFound();
  try {
    const result = action === 'split' ? await dryRunSplit(id) : await markReadyForPushGo(id);
    return NextResponse.json({ request: result }, { headers: NO_STORE });
  } catch (e) {
    if (e instanceof DryRunError) return NextResponse.json({ error: e.message }, { status: e.status, headers: NO_STORE });
    return NextResponse.json({ error: 'could not update the request' }, { status: 500, headers: NO_STORE });
  }
}
