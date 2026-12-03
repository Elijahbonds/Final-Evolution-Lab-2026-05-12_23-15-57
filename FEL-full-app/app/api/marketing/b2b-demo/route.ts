export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { isB2bMirrorDemoEnabled } from '@/lib/flags';
import { rateLimit } from '@/lib/rate-limit';
import { saveInquiry, type RawDb } from '@/lib/creator/inquiryStore';
import { B2B_MAX_BODY_CHARS, submitB2bDemo } from '@/lib/marketing/b2bDemo';
import { viewerBand } from '@/lib/marketing/b2bDemoViewer';
import { checkExactOrigin } from '@/lib/marketing/b2bDemoOrigin';
import { trustedClientIp } from '@/lib/rate-limits/clientIp';

const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * POST /api/marketing/b2b-demo — PASSION-6: the B2B Mirror demo request (lib/marketing/b2bDemo.ts).
 * B2B_MIRROR_DEMO_ENABLED off (the default): 404 before the body, the session, the limiter or the database is touched.
 * On: JSON only (415), the Origin must exactly equal the NEXTAUTH_URL origin (403, fail closed), a small body (413), then the order in submitB2bDemo. The session is read only to refuse a minor; nothing
 * about it is stored. A lead is the existing CreatorInquiry row (no IP, no IP hash). No email is sent.
 */
export async function POST(req: Request) {
  if (!isB2bMirrorDemoEnabled()) return NextResponse.json({ error: 'closed' }, { status: 404, headers: NO_STORE });
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
    return NextResponse.json({ error: 'Send JSON.' }, { status: 415, headers: NO_STORE });
  }
  // PASSION-6-HARDEN B2: after the switch and the header-only content-type refusal, before the body is read: the Origin must
  // exactly equal the NEXTAUTH_URL origin (fail closed). A cross-origin form or text/plain post is already a 415 above.
  if (checkExactOrigin(req.headers.get('origin')) !== 'ok') return NextResponse.json({ error: 'bad_origin' }, { status: 403, headers: NO_STORE });
  const text = await req.text().catch(() => '');
  if (text.length > B2B_MAX_BODY_CHARS) return NextResponse.json({ error: 'Too large.' }, { status: 413, headers: NO_STORE });
  let body: unknown = {};
  try { body = JSON.parse(text); } catch { body = {}; }
  const r = await submitB2bDemo(body, {
    save: (record) => saveInquiry(prisma as unknown as RawDb, record),
    viewer: async () => viewerBand(await getServerSession(authOptions), cookies()),
    limit: rateLimit,
    clientIp: trustedClientIp(req.headers), // B1: a limiter key only, in memory; null while TRUSTED_PROXY_HOPS is unset
  });
  return NextResponse.json(r.body, { status: r.status, headers: { ...NO_STORE, ...r.headers } });
}
