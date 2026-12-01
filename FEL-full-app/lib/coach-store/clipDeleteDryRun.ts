/**
 * CLIP-DELETE-SWEEP (2026-10-21): a DRY RUN of the clip auto-delete the policy promises.
 *
 * The promise, lib/policies.ts:245: "We delete your original clips 30 days after your review is delivered, or 30 days
 * after the review is cancelled or refunded if it was never delivered." Store terms say the same for delivered reviews
 * (lib/store-terms/text-a.ts:142). The 30 is CLIP_DELETE_DAYS.
 *
 * This module only READS bookings and reports which original clips would be deleted. It never deletes or writes
 * anything, flag on or off: it calls no storage delete and no DB update/delete. A real purge needs Elijah's yes.
 * The flag CLIP_DELETE_DRY_RUN is OFF unless set to '1' or 'true'; off, it does not even read.
 *
 * The real deleting sweep, sweepOriginals in lib/coach-store/api.ts, is untouched and only covers delivered reviews.
 */
import { CLIP_DELETE_DAYS } from './constants';
import { originalDeleteAt } from './reviews';

const DAY_MS = 86_400_000;

/** Statuses of a review that ended without delivery: cancelled or refunded. */
export const ENDED_UNDELIVERED = ['CANCELLED', 'CANCELED', 'REFUND_DUE', 'REFUNDED'] as const;

export interface DryRunRow {
  id: string;
  status: string;
  clipPaths: unknown;
  deliveredAt: Date | null;
  originalClipDeleteAt: Date | null;
  originalsDeletedAt: Date | null;
  cancelledAt: Date | null;
  updatedAt: Date;
}

export interface WouldDelete {
  bookingId: string;
  paths: string[];
  deleteAt: Date;
  reason: 'delivered' | 'cancelled_or_refunded';
}

export function clipDeleteDryRunOn(env: NodeJS.ProcessEnv = process.env): boolean {
  const v = (env.CLIP_DELETE_DRY_RUN ?? '').trim().toLowerCase();
  return v === '1' || v === 'true';
}

function originalsOf(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((v): v is string => typeof v === 'string' && v.includes('/originals/'))
    : [];
}

/** When the policy clock runs out for one booking's originals, or null if no clock has started. */
export function policyDeleteAt(row: DryRunRow): { at: Date; reason: WouldDelete['reason'] } | null {
  if (row.deliveredAt) return { at: row.originalClipDeleteAt ?? originalDeleteAt(row.deliveredAt), reason: 'delivered' };
  if (!(ENDED_UNDELIVERED as readonly string[]).includes(row.status)) return null;
  // assumption: a refund writes no timestamp of its own, so a refunded row with no cancelledAt starts its clock at
  // updatedAt. updatedAt is never earlier than the refund, so this can only list a clip later, never sooner.
  const ended = row.cancelledAt ?? row.updatedAt;
  return { at: new Date(ended.getTime() + CLIP_DELETE_DAYS * DAY_MS), reason: 'cancelled_or_refunded' };
}

/** Pure: which original clips are past the policy clock at `now`. Replies are never in the list. */
export function clipsWouldDelete(rows: DryRunRow[], now: Date): WouldDelete[] {
  const out: WouldDelete[] = [];
  for (const row of rows) {
    if (row.originalsDeletedAt) continue;
    const paths = originalsOf(row.clipPaths);
    if (paths.length === 0) continue;
    const clock = policyDeleteAt(row);
    if (!clock || clock.at.getTime() > now.getTime()) continue;
    out.push({ bookingId: row.id, paths, deleteAt: clock.at, reason: clock.reason });
  }
  return out;
}

/** The only DB method this module may call. A read. */
export interface DryRunReader {
  booking: { findMany(args: unknown): Promise<DryRunRow[]> };
}

export interface DryRunDeps {
  env?: NodeJS.ProcessEnv;
  now?: Date;
  db?: DryRunReader;
  log?: (line: string) => void;
}

export type DryRunResult =
  | { ran: false; reason: 'flag_off' }
  | { ran: true; dryRun: true; bookings: number; clips: number; wouldDelete: WouldDelete[] };

/** Wraps findMany alone, so no write method of the real client is reachable from here. */
async function defaultReader(): Promise<DryRunReader> {
  const { prisma } = await import('@/lib/db');
  return { booking: { findMany: (args) => prisma.booking.findMany(args as never) as unknown as Promise<DryRunRow[]> } };
}

export async function clipDeleteDryRun(deps: DryRunDeps = {}): Promise<DryRunResult> {
  if (!clipDeleteDryRunOn(deps.env)) return { ran: false, reason: 'flag_off' };
  const now = deps.now ?? new Date();
  const log = deps.log ?? ((line: string) => console.warn(line));
  const db = deps.db ?? (await defaultReader());
  const rows = await db.booking.findMany({
    where: {
      originalsDeletedAt: null,
      OR: [{ deliveredAt: { not: null } }, { status: { in: [...ENDED_UNDELIVERED] } }],
    },
    select: {
      id: true, status: true, clipPaths: true, deliveredAt: true, originalClipDeleteAt: true,
      originalsDeletedAt: true, cancelledAt: true, updatedAt: true,
    },
  });
  const wouldDelete = clipsWouldDelete(rows, now);
  const clips = wouldDelete.reduce((n, w) => n + w.paths.length, 0);
  log(`[coach-store] clip delete DRY RUN: ${wouldDelete.length} bookings, ${clips} original clips past ${CLIP_DELETE_DAYS} days; nothing deleted`);
  return { ran: true, dryRun: true, bookings: wouldDelete.length, clips, wouldDelete };
}
