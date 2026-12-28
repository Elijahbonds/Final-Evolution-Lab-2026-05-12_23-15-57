import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { isBirthDateEnabled } from '@/lib/flags';
import { prismaBirthStore } from '@/lib/age/accountBirth';
import type { RawDb } from '@/lib/coach/pendingSchema';
import { remindersOn, vapidKeysFromEnv } from '@/lib/reminders/config';
import { sqlSubscriptionStore } from '@/lib/reminders/store';
import { subscribe, unsubscribe } from '@/lib/reminders/subscribe';

export const dynamic = 'force-dynamic';

/**
 * Reminders on this device (owner, 2026-12-26: "Build to the edge, I apply at switch-on"). Every method is a 404 while
 * REMINDERS_ENABLED is off or the push keys are not set (lib/reminders/config.ts). Adults only: lib/reminders/subscribe.ts.
 *   GET     the public key a page needs to ask the browser for a subscription
 *   POST    { endpoint, keys: { p256dh, auth }, timeZone }  say yes on this device
 *   DELETE  { endpoint? }                                    take it back, for this device or all of them
 */
const gone = () => NextResponse.json({ error: 'not_found' }, { status: 404 });

async function userId(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  const id = (session?.user as { id?: string } | undefined)?.id;
  return typeof id === 'string' && id ? id : null;
}

export async function GET() {
  if (!remindersOn()) return gone();
  if (!(await userId())) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  return NextResponse.json({ publicKey: vapidKeysFromEnv()?.publicKey ?? null });
}

export async function POST(req: Request) {
  if (!remindersOn()) return gone();
  const id = await userId();
  if (!id) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => null);
  const r = await subscribe({
    enabled: true, birth: prismaBirthStore(prisma), dateOn: isBirthDateEnabled(),
    store: sqlSubscriptionStore(prisma as unknown as RawDb), now: new Date(),
  }, id, body);
  return NextResponse.json(r.body, { status: r.status });
}

export async function DELETE(req: Request) {
  if (!remindersOn()) return gone();
  const id = await userId();
  if (!id) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => null);
  const r = await unsubscribe({ enabled: true, store: sqlSubscriptionStore(prisma as unknown as RawDb) }, id, body);
  return NextResponse.json(r.body, { status: r.status });
}
