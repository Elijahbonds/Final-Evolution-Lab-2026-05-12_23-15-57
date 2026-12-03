import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { isCoachReferralTrackingEnabled } from '@/lib/flags';
import { rateLimit } from '@/lib/rate-limit';
import { coachReferralView } from '@/lib/marketing/coachReferral';
import { sameOrigin } from '@/lib/marketing/coachReferralCore';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' } as const;

/**
 * /api/coach/referral — PASSION-4 (lib/marketing/coachReferral.ts). COACH_REFERRAL_TRACKING_ENABLED off (the default): a 404
 * before the session or the database is touched. On: signed-in verified adults only (403 otherwise, nothing read after the
 * age check). GET reads the caller's own link and counts and never writes. POST (no body is read) creates the caller's code
 * once. Per-account rate limit on both; a cross-site POST is refused. The answer has no ids, emails or other people.
 */
async function handle(req: Request, create: boolean) {
  if (!isCoachReferralTrackingEnabled()) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (create && !sameOrigin(req.headers.get('origin'), req.headers.get('host'))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403, headers: NO_STORE });
  }
  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId || typeof userId !== 'string') return NextResponse.json({ error: 'unauthorized' }, { status: 401, headers: NO_STORE });
  const rl = rateLimit(`coach_referral:${create ? 'w' : 'r'}:${userId}`, create ? 5 : 30, 60_000);
  if (!rl.ok) return NextResponse.json({ error: 'rate_limited' }, { status: 429, headers: { ...NO_STORE, 'Retry-After': String(rl.retryAfterSec) } });
  try {
    const r = await coachReferralView(prisma, userId, { create });
    if (r.kind === 'adults_only') return NextResponse.json({ error: 'adults_only' }, { status: 403, headers: NO_STORE });
    const { code, path, clicks, signups, pending, windowDays } = r.view;
    return NextResponse.json({ code, path, clicks, signups, pending, windowDays }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: 'server_error' }, { status: 500, headers: NO_STORE });
  }
}

export async function GET(req: Request) { return handle(req, false); }
export async function POST(req: Request) { return handle(req, true); }
