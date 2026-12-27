import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { startPackageCheckout } from '@/lib/coach-business/service';
import { liveDeps } from '@/lib/coach-business/server';
import { startGroupSpotCheckout, type SpotCheckoutDb, type SpotCheckoutLauncher } from '@/lib/group-sessions-8/checkout';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id ?? null;
  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const launcher: SpotCheckoutLauncher = {
    async start(args) {
      const r = await startPackageCheckout(liveDeps(), args.userId, args.packageId, {
        termsAccepted: args.termsAccepted,
        termsVersion: args.termsVersion,
      });
      if (!r.ok) {
        return { ok: false, status: r.status, error: r.error };
      }
      return {
        ok: true,
        checkoutSessionId: r.saleId,
        url: r.url ?? '',
        saleId: r.saleId,
      };
    },
  };
  const r = await startGroupSpotCheckout(prisma as unknown as SpotCheckoutDb, userId, body, launcher);
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'no-store' } });
}
