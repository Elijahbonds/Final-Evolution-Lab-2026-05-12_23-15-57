// SCREEN-OFFER-1: the server half, used only by adult-train.tsx. Reads, never writes: no wallet is created here.
import { prisma } from '@/lib/db';

/** The shard balance, read only, through the typed client; no row → 0, a failed read → null (unknown: no shortfall line). */
export async function shardBalance(userId: string): Promise<number | null> {
  try {
    const w = await prisma.wallet.findUnique({ where: { playerId: userId }, select: { shards: true } });
    return w ? Number(w.shards) : 0;
  } catch { return null; }
}
