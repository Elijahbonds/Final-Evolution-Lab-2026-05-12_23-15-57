import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { joinRoom, type RoomDb } from '@/lib/group-sessions-8/roomServer';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id ?? null;
  const slotKey = new URL(req.url).searchParams.get('session') ?? '';
  const r = await joinRoom(prisma as unknown as RoomDb, userId, slotKey);
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'no-store' } });
}
