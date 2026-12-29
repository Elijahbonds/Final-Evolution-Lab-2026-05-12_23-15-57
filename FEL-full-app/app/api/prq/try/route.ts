export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { currentUserId } from '@/lib/camp/server';
import { mayTryBody } from '@/lib/prq-real/mayTry';

/** GET: may the signed-in account try the body rating in a casual game for one visit, while prq.casualOn is 0? Yes or no, and nothing else. */
export async function GET() {
  const userId = await currentUserId();
  return NextResponse.json({ may: !!userId && (await mayTryBody(userId)) }, { headers: { 'Cache-Control': 'no-store' } });
}
