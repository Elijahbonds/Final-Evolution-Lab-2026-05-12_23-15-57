export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { currentUserId } from '@/lib/camp/server';
import { loadPrqReal, type PrqRealDb } from '@/lib/prq-real/server';

/**
 * GET the signed-in person's OWN body results for the real PRQ (lib/prq-real/server.ts holds the rules). Read-only, nobody else's
 * numbers, and nothing for anyone under 18. No page asks for it while prq.realOn and prq.casualOn are 0.
 */
export async function GET() {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  try {
    return NextResponse.json(await loadPrqReal(prisma as unknown as PrqRealDb, userId));
  } catch (e) {
    console.error('[prq-real] read failed:', (e as Error)?.name ?? 'error');
    return NextResponse.json({ error: 'failed' }, { status: 500 });
  }
}
