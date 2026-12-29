export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { buyLcLook, lcShelf } from '@/lib/rewards/lcCloset';
import { lcClosetOn } from '@/lib/rewards/switches';
import { lcClosetDeps } from '@/lib/rewards/rewardsBDeps';
import { readWallet } from '@/lib/wallet/wallet-service';

/**
 * /api/v1/closet/lc — lane/rewards-b (owner 2026-12-17 rw3): the closet's Lab Credits shelf. Looks only, bought with Lab Credits
 * (earned in play, never bought), never with coins or money (lib/rewards/lcCloset.ts).
 *   GET   { shelf: [{ itemId, slot, name, accent, lc }], owned: [itemId], lc }   404 with rewards.lcCloset at 0
 *   POST  { itemId } → 200 { owned: true, lc } | 409 { error: 'owned' | 'insufficient_funds' } | 403 not_for_sale
 */
async function userIdOf(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  return (session?.user as { id?: string } | undefined)?.id ?? null;
}

export async function GET() {
  if (!lcClosetOn()) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const userId = await userIdOf();
  if (!userId) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const shelf = lcShelf();
  const [owned, wallet] = await Promise.all([
    prisma.ownedWearable.findMany({ where: { userId, itemId: { in: shelf.map((s) => s.itemId) } }, select: { itemId: true } }),
    readWallet(prisma, userId).catch(() => null),
  ]);
  return NextResponse.json({ shelf, owned: owned.map((o) => o.itemId), lc: wallet?.lc ?? 0 });
}

export async function POST(req: NextRequest) {
  if (!lcClosetOn()) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  const userId = await userIdOf();
  if (!userId) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  let body: { itemId?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const itemId = typeof body?.itemId === 'string' ? body.itemId : '';
  const r = await buyLcLook(prisma, userId, itemId, lcClosetDeps());
  if (r.ok) return NextResponse.json({ owned: true, lc: r.balanceAfter });
  if (r.reason === 'not_for_sale') return NextResponse.json({ error: 'not_for_sale' }, { status: 403 });
  if (r.reason === 'off') return NextResponse.json({ error: 'not_found' }, { status: 404 });
  return NextResponse.json({ error: r.reason }, { status: 409 });
}
