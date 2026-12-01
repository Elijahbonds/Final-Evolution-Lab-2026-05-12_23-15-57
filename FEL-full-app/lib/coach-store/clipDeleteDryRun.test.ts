import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

const storageDelete = vi.hoisted(() => vi.fn(async () => 'deleted' as const));
vi.mock('./storage', async (orig) => ({ ...(await orig<typeof import('./storage')>()), deleteOriginalObject: storageDelete }));
const realDb = vi.hoisted(() => ({
  booking: {
    findMany: vi.fn(async () => []),
    delete: vi.fn(), deleteMany: vi.fn(), update: vi.fn(), updateMany: vi.fn(), upsert: vi.fn(), create: vi.fn(),
  },
  $executeRaw: vi.fn(), $executeRawUnsafe: vi.fn(),
}));
vi.mock('@/lib/db', () => ({ prisma: realDb, default: realDb }));

import { clipDeleteDryRun, clipDeleteDryRunOn, clipsWouldDelete, type DryRunRow } from './clipDeleteDryRun';
import { CLIP_DELETE_DAYS } from './constants';

const DAY = 86_400_000;
const NOW = new Date('2026-10-21T12:00:00Z');
const ago = (days: number) => new Date(NOW.getTime() - days * DAY);
const orig = (id: string, n = 1) => Array.from({ length: n }, (_, i) => `coach-reviews/originals/${id}/c${i}.mp4`);

function row(over: Partial<DryRunRow> & { id: string }): DryRunRow {
  return {
    status: 'PAID', clipPaths: orig(over.id), deliveredAt: null, originalClipDeleteAt: null,
    originalsDeletedAt: null, cancelledAt: null, updatedAt: ago(1), ...over,
  };
}

const ROWS: DryRunRow[] = [
  row({ id: 'deliv31', deliveredAt: ago(31), originalClipDeleteAt: ago(1), clipPaths: [...orig('deliv31', 2), 'coach-reviews/replies/deliv31/r.webm'] }),
  row({ id: 'deliv29', deliveredAt: ago(29), originalClipDeleteAt: new Date(ago(29).getTime() + 30 * DAY) }),
  row({ id: 'delivNoClock', deliveredAt: ago(40) }),
  row({ id: 'cancel31', status: 'CANCELLED', cancelledAt: ago(31) }),
  row({ id: 'cancel10', status: 'CANCELED', cancelledAt: ago(10) }),
  row({ id: 'refund35', status: 'REFUNDED', updatedAt: ago(35) }),
  row({ id: 'refundDue31', status: 'REFUND_DUE', cancelledAt: ago(31), updatedAt: ago(2) }),
  row({ id: 'paidOld', status: 'PAID', updatedAt: ago(90) }),
  row({ id: 'disputed', status: 'DISPUTED', updatedAt: ago(90) }),
  row({ id: 'alreadyGone', deliveredAt: ago(60), originalClipDeleteAt: ago(30), originalsDeletedAt: ago(30) }),
  row({ id: 'replyOnly', deliveredAt: ago(60), originalClipDeleteAt: ago(30), clipPaths: ['coach-reviews/replies/replyOnly/r.webm'] }),
];

function spyDb(rows: DryRunRow[]) {
  return {
    booking: {
      findMany: vi.fn(async () => rows),
      delete: vi.fn(), deleteMany: vi.fn(), update: vi.fn(), updateMany: vi.fn(), upsert: vi.fn(), create: vi.fn(),
    },
    $executeRaw: vi.fn(), $executeRawUnsafe: vi.fn(),
  };
}

function expectNoWrites(db: ReturnType<typeof spyDb> | typeof realDb) {
  for (const m of ['delete', 'deleteMany', 'update', 'updateMany', 'upsert', 'create'] as const) expect(db.booking[m]).not.toHaveBeenCalled();
  expect(db.$executeRaw).not.toHaveBeenCalled();
  expect(db.$executeRawUnsafe).not.toHaveBeenCalled();
  expect(storageDelete).not.toHaveBeenCalled();
}

afterEach(() => { vi.clearAllMocks(); });

describe('CLIP-DELETE-SWEEP dry run', () => {
  it('the period is the policy\'s 30 days', () => {
    expect(CLIP_DELETE_DAYS).toBe(30);
    expect(readFileSync('lib/policies.ts', 'utf8')).toContain(
      'We delete your original clips 30 days after your review is delivered, or 30 days after the review is cancelled or refunded if it was never delivered.',
    );
  });

  it('the flag is OFF by default and only "1" / "true" turn it on', () => {
    expect(clipDeleteDryRunOn({} as NodeJS.ProcessEnv)).toBe(false);
    for (const v of ['', '0', 'false', 'off', 'yes', 'purge']) expect(clipDeleteDryRunOn({ CLIP_DELETE_DRY_RUN: v } as NodeJS.ProcessEnv)).toBe(false);
    for (const v of ['1', 'true', ' TRUE ']) expect(clipDeleteDryRunOn({ CLIP_DELETE_DRY_RUN: v } as NodeJS.ProcessEnv)).toBe(true);
  });

  it('flag OFF does nothing: no read, no log, no delete', async () => {
    const db = spyDb(ROWS);
    const log = vi.fn();
    const res = await clipDeleteDryRun({ env: {} as NodeJS.ProcessEnv, now: NOW, db, log });
    expect(res).toEqual({ ran: false, reason: 'flag_off' });
    expect(db.booking.findMany).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
    expectNoWrites(db);
  });

  it('flag OFF with the real client does not even load it', async () => {
    const res = await clipDeleteDryRun({ env: { CLIP_DELETE_DRY_RUN: '0' } as NodeJS.ProcessEnv, now: NOW, log: vi.fn() });
    expect(res.ran).toBe(false);
    expect(realDb.booking.findMany).not.toHaveBeenCalled();
    expectNoWrites(realDb);
  });

  it('flag ON lists originals past the TOS period, logs counts, and calls no delete', async () => {
    const db = spyDb(ROWS);
    const log = vi.fn();
    const res = await clipDeleteDryRun({ env: { CLIP_DELETE_DRY_RUN: '1' } as NodeJS.ProcessEnv, now: NOW, db, log });
    if (!res.ran) throw new Error('expected a run');
    expect(res.dryRun).toBe(true);
    expect(res.wouldDelete.map((w) => w.bookingId).sort()).toEqual(['cancel31', 'deliv31', 'delivNoClock', 'refund35', 'refundDue31']);
    expect(res.wouldDelete.find((w) => w.bookingId === 'deliv31')?.paths).toEqual(orig('deliv31', 2));
    expect(res.wouldDelete.flatMap((w) => w.paths).some((p) => p.includes('/replies/'))).toBe(false);
    expect(res.wouldDelete.find((w) => w.bookingId === 'cancel31')?.reason).toBe('cancelled_or_refunded');
    expect(res.wouldDelete.find((w) => w.bookingId === 'delivNoClock')?.deleteAt).toEqual(ago(10));
    expect(res.bookings).toBe(5);
    expect(res.clips).toBe(6);
    expect(db.booking.findMany).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toMatch(/DRY RUN: 5 bookings, 6 original clips past 30 days; nothing deleted/);
    expectNoWrites(db);
  });

  it('flag ON through the default client reads with findMany only and writes nothing', async () => {
    realDb.booking.findMany.mockResolvedValueOnce(ROWS as never);
    const res = await clipDeleteDryRun({ env: { CLIP_DELETE_DRY_RUN: 'true' } as NodeJS.ProcessEnv, now: NOW, log: vi.fn() });
    expect(res.ran && res.bookings).toBe(5);
    expect(realDb.booking.findMany).toHaveBeenCalledTimes(1);
    expectNoWrites(realDb);
  });

  it('the clock edge: exactly 30 days is due, a minute less is not', () => {
    const at = (ms: number) => clipsWouldDelete([row({ id: 'e', status: 'CANCELLED', cancelledAt: new Date(NOW.getTime() - ms) })], NOW).length;
    expect(at(30 * DAY)).toBe(1);
    expect(at(30 * DAY - 60_000)).toBe(0);
  });

  it('the source names no delete or write call', () => {
    const src = readFileSync('lib/coach-store/clipDeleteDryRun.ts', 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    for (const bad of ['deleteOriginalObject', '.delete(', 'deleteMany', '.update(', 'updateMany', 'upsert', '.create(', '$executeRaw', './storage', '@google-cloud/storage']) {
      expect(src).not.toContain(bad);
    }
  });
});
