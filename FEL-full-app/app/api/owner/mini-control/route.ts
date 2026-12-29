import { NextResponse } from 'next/server';
import { requireMiniControlOwner } from '@/lib/hub/miniControl/access';
import { markViewerPresent, readMiniControl } from '@/lib/hub/miniControl/source';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * GET /api/owner/mini-control: the latest Mac Mini snapshot, read-only.
 *
 * OWNER ONLY, AND SWITCHED OFF BY DEFAULT. requireMiniControlOwner() answers true only when
 * HUB_MINI_CONTROL_ENABLED is exactly '1' AND the caller is the owner. Everything else is a 404.
 * Reads a snapshot file (or local sample data). There is no POST, PUT, PATCH or DELETE. After the owner check it
 * only updates viewer-heartbeat, which lets screen capture run while the owner is viewing. Nothing here changes
 * the Mini's models, jobs or locks.
 */
export async function GET(request?: Request) {
  if (!(await requireMiniControlOwner())) {
    return NextResponse.json({ error: 'not found' }, { status: 404, headers: NO_STORE });
  }
  if (!request || request.headers.get('sec-fetch-site') !== 'same-origin') {
    return NextResponse.json({ error: 'not found' }, { status: 404, headers: NO_STORE });
  }
  try {
    const h = request.headers;
    const prefetch = h.has('next-router-prefetch') || h.has('next-router-segment-prefetch')
      || /prefetch|prerender/i.test((h.get('purpose') ?? '') + ' ' + (h.get('sec-purpose') ?? ''));
    if (!prefetch && h.get('x-mini-control-poll') === '1' && h.get('sec-fetch-dest') !== 'document') {
      await markViewerPresent();
    }
    return NextResponse.json(await readMiniControl(), { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: 'snapshot unavailable' }, { status: 500, headers: NO_STORE });
  }
}
