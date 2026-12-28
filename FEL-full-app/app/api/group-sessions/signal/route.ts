import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { getSignals, postSignal, type RoomDb } from '@/lib/group-sessions-8/roomServer';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id ?? null;
  const url = new URL(req.url);
  const slotKey = url.searchParams.get('session') ?? '';
  const after = Number(url.searchParams.get('after') ?? '0');
  const peerId = url.searchParams.get('peerId');
  const r = await getSignals(prisma as unknown as RoomDb, userId, slotKey, after, peerId);
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id ?? null;
  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const r = await postSignal(prisma as unknown as RoomDb, userId, body);
  return NextResponse.json(r.body, { status: r.status, headers: { 'Cache-Control': 'no-store' } });
}
