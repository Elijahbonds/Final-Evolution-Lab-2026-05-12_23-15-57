import { NextResponse } from 'next/server';
import { requireMiniControlOwner } from '@/lib/hub/miniControl/access';
import { readMiniControl } from '@/lib/hub/miniControl/source';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * GET /api/owner/mini-control: the latest Mac Mini snapshot, read-only.
 *
 * OWNER ONLY, AND SWITCHED OFF BY DEFAULT. requireMiniControlOwner() answers true only when
 * HUB_MINI_CONTROL_ENABLED is exactly '1' AND the caller is the owner. Everything else is a 404.
 * Reads a snapshot file (or local sample data) only. There is no POST, PUT, PATCH or DELETE: nothing here changes
 * the Mini, the model or any file.
 */
export async function GET() {
  if (!(await requireMiniControlOwner())) {
    return NextResponse.json({ error: 'not found' }, { status: 404, headers: NO_STORE });
  }
  try {
    return NextResponse.json(await readMiniControl(), { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: 'snapshot unavailable' }, { status: 500, headers: NO_STORE });
  }
}
