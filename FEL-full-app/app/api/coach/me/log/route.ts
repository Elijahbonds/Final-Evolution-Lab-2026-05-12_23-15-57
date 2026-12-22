export const dynamic = 'force-dynamic';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { currentUserId, bad } from '@/lib/camp/server';
import { saveClientLog } from '@/lib/coach/todayServer';
import { settleRecoveryFor } from '@/lib/prq-recovery';
import { teenGateRefusal } from '@/lib/coach/teenGateServer';
import { recordTrainingDay } from '@/lib/training-day/server';   // lane/rewards-a (L1)
import { recordDeps } from '@/lib/training-day/deps';

/**
 * POST /api/coach/me/log — the client logs a session (lane 1 C2).
 *  { programId, sessionId, logs: [{ sessionExerciseId, sets?, actualSets?, actualReps?, actualLoad?, rpe?, clientNote?, videoUrl? }], complete?: boolean }
 * Opens (or reuses) the client's open ClientSession for that session, upserts one ExerciseLog per exercise, and marks the
 * session complete when asked. The client can only log their own active program.
 *
 * MIRROR-COACH P2 (2026-09-25): a log may carry `sets` — one row per set, weight in kg or lb, reps in reserve 0–5,
 * effort 1–10 (lib/coach/setLog.ts). They are written to SetLog and the per-exercise columns are derived from them. A
 * set out of range is refused with its own error and the row it came from ({ error: 'rir_range', set: 2, … }) and
 * nothing is written. The save itself is lib/coach/todayServer.ts saveClientLog.
 *
 * MIRROR-COACH P9 (2026-09-30): a save that COMPLETES the session settles PRQ recovery right after (lib/prq-recovery.ts
 * settleRecoveryFor): a completed cool-down, off day or easy-cardio minutes count at once, not at the player's next
 * visit. Best-effort and after the save: it never changes this answer, and a settle that fails is picked up by the next.
 */
export async function POST(req: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return bad('unauthorized', 401);
  // COACH-LOOP P1 (2026-10-20): a teen saves training only with an accepted guardian consent, an under-13 never, and a
  // blank birth year is asked for first (lib/coach/teenGate.ts). Checked before anything is read or written.
  const refused = await teenGateRefusal(prisma, userId);
  if (refused) return refused;
  let body: unknown;
  try { body = await req.json(); } catch { return bad('invalid_json'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return bad('invalid_json');
  const r = await saveClientLog(prisma, userId, body as Record<string, unknown>);
  if (!r.ok) {
    const { ok: _ok, status, ...err } = r;
    return NextResponse.json(err, { status });
  }
  if ((body as Record<string, unknown>).complete) await settleRecoveryFor(prisma, userId);
  // lane/rewards-a (L1, rewards plan R2/R3): a finished coach session is a training day — the play streak day (no Lab Credits)
  // and the day's training XP, each behind its rewards.* switch. Best-effort and after the save: it never changes this answer.
  if ((body as Record<string, unknown>).complete) {
    await recordTrainingDay(prisma, userId, 'coach', new Date(), recordDeps(prisma)).catch((e) => console.warn('[coach/me/log] training day not recorded', e));
  }
  return NextResponse.json({ clientSession: r.clientSession });
}
