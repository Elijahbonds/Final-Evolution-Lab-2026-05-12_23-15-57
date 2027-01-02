import { NextResponse } from 'next/server';
import { isSameOriginRequest, requireChangeQueueOwner } from '@/lib/hub/changeQueue/access';
import { isSafeId } from '@/lib/hub/changeQueue/store';
import { BodyTooLarge, hasMediaType, readStreamBounded } from '@/lib/hub/changeQueue/httpBody';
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
  if (!hasMediaType(request, 'application/json')) {
    return NextResponse.json({ error: 'send application/json' }, { status: 415, headers: NO_STORE });
  }
  try {
    const raw = await readStreamBounded(request, 1024);
    let body: unknown;
    try { body = JSON.parse(raw.toString('utf8')); } catch {
      return NextResponse.json({ error: 'the request body is not valid JSON' }, { status: 400, headers: NO_STORE });
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'the request body is not valid' }, { status: 400, headers: NO_STORE });
    }
    const o = body as Record<string, unknown>;
    const keys = Object.keys(o);
    if (action === 'split') {
      if (keys.length !== 0) return NextResponse.json({ error: 'the request body is not valid' }, { status: 400, headers: NO_STORE });
      return NextResponse.json({ request: await dryRunSplit(id) }, { headers: NO_STORE });
    }
    if (keys.length !== 1 || typeof o.proposal !== 'string' || !/^[0-9a-f]{64}$/.test(o.proposal)) {
      return NextResponse.json({ error: 'the request must name the proposal being kept' }, { status: 400, headers: NO_STORE });
    }
    return NextResponse.json({ request: await markReadyForPushGo(id, process.env, Date.now(), o.proposal) }, { headers: NO_STORE });
  } catch (e) {
    if (e instanceof BodyTooLarge) return NextResponse.json({ error: 'the request is too large' }, { status: 413, headers: NO_STORE });
    if (e instanceof DryRunError) return NextResponse.json({ error: e.message }, { status: e.status, headers: NO_STORE });
    return NextResponse.json({ error: 'could not update the request' }, { status: 500, headers: NO_STORE });
  }
}
