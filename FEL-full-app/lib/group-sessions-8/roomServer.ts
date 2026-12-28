// lib/group-sessions-8/roomServer.ts — Server-side Lobby, Room Join, Signaling, and Coach Controls.
// Enforces C-1 (persisted removal), C-2 (authenticated coach control signals), C-3 (1 active peerId per user + 8-athlete cap under lock),
// C-4 (confirmed paid seat live re-check), C-5 (Postgres-backed per-sender & per-session signal flood caps), C-6 (no SDP/ICE logging),
// C-10 (strict verified-adult gate), C-11 (PII-free peer/roster payloads).

import { randomUUID } from 'node:crypto';
import type { RawDb, TxDb } from '@/lib/group-booking/store';
import { adultOnly, type AdultGateDb } from './adultGate';
import { groupOnlineSessionsOn } from './flags';
import { groupRoomIceServers, ROOM_P2P_PRIVACY_NOTICE } from './mediaLadder';
import { groupSessions8Ready } from './probe';
import { ONLINE_MAX_ATHLETES } from './spots';

export type RoomState = 'scheduled' | 'lobby' | 'live' | 'ended';
export type SignalKind = 'offer' | 'answer' | 'ice' | 'bye' | 'state';

export const ALLOWED_SIGNAL_KINDS: readonly SignalKind[] = ['offer', 'answer', 'ice', 'bye', 'state'] as const;
export const MAX_SIGNAL_PAYLOAD_BYTES = 16 * 1024;
export const MAX_SIGNALS_PER_SESSION = 4000;
export const MAX_SIGNALS_PER_SENDER_SESSION = 500;
export const MAX_SIGNALS_PER_SENDER_MINUTE = 120;
export const SIGNAL_TTL_MS = 10 * 60_000;
export const PEER_ACTIVE_WINDOW_MS = 30_000;

export interface RoomDb extends TxDb, AdultGateDb {
  user: AdultGateDb['user'] & {
    findMany(args: { where: { id: { in: string[] } }; select: { id: true; name: true } }): Promise<{ id: string; name: string | null }[]>;
  };
}

export interface RoomRes {
  status: number;
  body: Record<string, unknown>;
}

const ok = (status: number, body: Record<string, unknown>): RoomRes => ({ status, body });

type Row = Record<string, unknown>;
const str = (v: unknown) => String(v ?? '');

export const ROOM_SQL = {
  lockRoom: `SELECT 1 AS "locked" FROM pg_advisory_xact_lock(hashtext('room:' || $1))`,
  groupBySlot: `SELECT g."id", g."ownerId", g."trainerUserId", g."sessionMode", MIN(s."startsAt") AS "startsAt" FROM "GroupClass" g LEFT JOIN "GroupSeat" s ON s."groupId" = g."id" AND s."slotKey" = $1 WHERE g."id" = $2 GROUP BY g."id" LIMIT 1`,
  paidSeatForUser: `SELECT s."id", s."status", p."paidAt", p."status" AS "passStatus" FROM "GroupSeat" s JOIN "GroupPass" p ON p."id" = s."passId" WHERE s."slotKey" = $1 AND s."userId" = $2 AND s."status" IN ('booked', 'present') AND p."paidAt" IS NOT NULL AND p."status" NOT IN ('held', 'expired', 'refund_due', 'cancelled', 'refunded') LIMIT 1`,
  bookedSeatsForSlot: `SELECT s."userId", p."paidAt" FROM "GroupSeat" s JOIN "GroupPass" p ON p."id" = s."passId" WHERE s."slotKey" = $1 AND s."status" IN ('booked', 'present') AND p."paidAt" IS NOT NULL AND p."status" NOT IN ('held', 'expired', 'refund_due', 'cancelled', 'refunded')`,
  roomState: `SELECT "slotKey", "groupId", "state", "openedAt", "startedAt", "endedAt", "spotlightPeerId" FROM "GroupRoomState" WHERE "slotKey" = $1 LIMIT 1`,
  upsertRoomState: `INSERT INTO "GroupRoomState" ("slotKey", "groupId", "state", "openedAt", "startedAt", "endedAt", "spotlightPeerId", "updatedAt") VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT ("slotKey") DO UPDATE SET "state" = EXCLUDED."state", "openedAt" = COALESCE(EXCLUDED."openedAt", "GroupRoomState"."openedAt"), "startedAt" = COALESCE(EXCLUDED."startedAt", "GroupRoomState"."startedAt"), "endedAt" = COALESCE(EXCLUDED."endedAt", "GroupRoomState"."endedAt"), "spotlightPeerId" = COALESCE(EXCLUDED."spotlightPeerId", "GroupRoomState"."spotlightPeerId"), "updatedAt" = EXCLUDED."updatedAt"`,
  setSpotlight: `UPDATE "GroupRoomState" SET "spotlightPeerId" = $2, "updatedAt" = $3 WHERE "slotKey" = $1`,
  peerByUser: `SELECT "peerId", "slotKey", "userId", "role", "ready", "lastSeenAt", "leftAt", "removedAt" FROM "GroupRoomPeer" WHERE "slotKey" = $1 AND "userId" = $2 LIMIT 1`,
  peerById: `SELECT "peerId", "slotKey", "userId", "role", "ready", "lastSeenAt", "leftAt", "removedAt" FROM "GroupRoomPeer" WHERE "slotKey" = $1 AND "peerId" = $2 LIMIT 1`,
  activePeers: `SELECT "peerId", "userId", "role", "ready", "lastSeenAt" FROM "GroupRoomPeer" WHERE "slotKey" = $1 AND "leftAt" IS NULL AND "removedAt" IS NULL AND "lastSeenAt" >= $2`,
  allLobbyPeers: `SELECT "peerId", "userId", "role", "ready", "removedAt" FROM "GroupRoomPeer" WHERE "slotKey" = $1 AND "removedAt" IS NULL`,
  upsertPeerJoin: `INSERT INTO "GroupRoomPeer" ("peerId", "slotKey", "userId", "role", "ready", "lastSeenAt", "leftAt", "removedAt") VALUES ($1, $2, $3, $4, false, $5, NULL, NULL) ON CONFLICT ("slotKey", "userId") DO UPDATE SET "peerId" = EXCLUDED."peerId", "role" = EXCLUDED."role", "lastSeenAt" = EXCLUDED."lastSeenAt", "leftAt" = NULL`,
  setPeerReady: `INSERT INTO "GroupRoomPeer" ("peerId", "slotKey", "userId", "role", "ready", "lastSeenAt", "leftAt", "removedAt") VALUES ($1, $2, $3, $4, $5, $6, NULL, NULL) ON CONFLICT ("slotKey", "userId") DO UPDATE SET "ready" = EXCLUDED."ready", "lastSeenAt" = EXCLUDED."lastSeenAt"`,
  touchPeer: `UPDATE "GroupRoomPeer" SET "lastSeenAt" = $3 WHERE "slotKey" = $1 AND "peerId" = $2 AND "removedAt" IS NULL`,
  removePeer: `UPDATE "GroupRoomPeer" SET "removedAt" = $3, "leftAt" = $3 WHERE "slotKey" = $1 AND "peerId" = $2 AND "role" = 'athlete'`,
  readmitPeer: `UPDATE "GroupRoomPeer" SET "removedAt" = NULL, "leftAt" = NULL WHERE "slotKey" = $1 AND "peerId" = $2 AND "role" = 'athlete'`,
  markPeerLeft: `UPDATE "GroupRoomPeer" SET "leftAt" = $3 WHERE "slotKey" = $1 AND "peerId" = $2`,
  deletePeerSignals: `DELETE FROM "GroupRoomSignal" WHERE "slotKey" = $1 AND ("fromPeerId" = $2 OR "toPeerId" = $2)`,
  sweepExpiredSignals: `DELETE FROM "GroupRoomSignal" WHERE "expiresAt" < $1`,
  countSessionSignals: `SELECT COUNT(*)::int AS "cnt" FROM "GroupRoomSignal" WHERE "slotKey" = $1 AND "expiresAt" >= $2`,
  countSenderSessionSignals: `SELECT COUNT(*)::int AS "cnt" FROM "GroupRoomSignal" WHERE "slotKey" = $1 AND "fromPeerId" = $2 AND "expiresAt" >= $3`,
  countSenderMinuteSignals: `SELECT COUNT(*)::int AS "cnt" FROM "GroupRoomSignal" WHERE "slotKey" = $1 AND "fromPeerId" = $2 AND "createdAt" >= $3`,
  insertSignal: `INSERT INTO "GroupRoomSignal" ("slotKey", "fromPeerId", "toPeerId", "kind", "payload", "createdAt", "expiresAt") VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING "id"`,
  readSignals: `SELECT "id", "fromPeerId", "toPeerId", "kind", "payload", "createdAt" FROM "GroupRoomSignal" WHERE "slotKey" = $1 AND "toPeerId" = $2 AND "id" > $3 AND "expiresAt" >= $4 ORDER BY "id" ASC LIMIT 200`,
} as const;

export function parseSlotKeyGroupId(slotKey: string): string | null {
  const idx = slotKey.indexOf(':');
  if (idx <= 0) return null;
  return slotKey.slice(0, idx);
}

interface Enrollment {
  role: 'coach' | 'athlete';
  groupId: string;
  coachUserId: string;
  startsAt: Date | null;
}

async function resolveEnrollment(db: RoomDb, slotKey: string, userId: string): Promise<Enrollment | null> {
  const groupId = parseSlotKeyGroupId(slotKey);
  if (!groupId) return null;
  const gRows = await db.$queryRawUnsafe<Row[]>(ROOM_SQL.groupBySlot, slotKey, groupId);
  const g = gRows[0];
  if (!g) return null;
  // N-1: enforce sessionMode === 'online' so in-person groups never open online rooms
  if (str(g.sessionMode) !== 'online') return null;
  const ownerId = str(g.ownerId);
  const trainerUserId = str(g.trainerUserId);
  const startsAt = g.startsAt ? new Date(String(g.startsAt)) : null;
  if (userId === ownerId || userId === trainerUserId) {
    return { role: 'coach', groupId, coachUserId: trainerUserId || ownerId, startsAt };
  }
  // C-4: athletes require a confirmed, paid seat (booked/present + paidAt set; held/expired/refund_due/cancelled never qualify)
  const sRows = await db.$queryRawUnsafe<Row[]>(ROOM_SQL.paidSeatForUser, slotKey, userId);
  if (!sRows.length) return null;
  return { role: 'athlete', groupId, coachUserId: trainerUserId || ownerId, startsAt };
}

async function displayNames(db: RoomDb, userIds: readonly string[]): Promise<Map<string, string>> {
  const uniq = [...new Set(userIds.filter(Boolean))];
  if (!uniq.length) return new Map();
  const rows = await db.user.findMany({ where: { id: { in: uniq } }, select: { id: true, name: true } }).catch(() => []);
  return new Map(rows.map((r) => [r.id, r.name?.trim() || 'Athlete']));
}

async function guardCommon(
  db: RoomDb,
  userId: string | null,
  slotKey: string,
  now: Date,
  env: NodeJS.ProcessEnv,
): Promise<{ ok: true; enrollment: Enrollment } | { ok: false; res: RoomRes }> {
  if (!groupOnlineSessionsOn(env)) return { ok: false, res: ok(404, { error: 'not_found' }) };
  if (!userId) return { ok: false, res: ok(401, { error: 'unauthorized' }) };
  if (!slotKey) return { ok: false, res: ok(400, { error: 'session_required' }) };
  if (!(await groupSessions8Ready(db, now.getTime()))) return { ok: false, res: ok(503, { error: 'group_booking_not_ready' }) };

  const age = await adultOnly(db, userId, now);
  if (!age.ok) return { ok: false, res: ok(age.status, { error: age.error, message: age.message }) };

  const enrollment = await resolveEnrollment(db, slotKey, userId);
  if (!enrollment) return { ok: false, res: ok(404, { error: 'not_found' }) };

  // C-1: refused if previously removed by coach
  const peerRows = await db.$queryRawUnsafe<Row[]>(ROOM_SQL.peerByUser, slotKey, userId);
  if (peerRows[0]?.removedAt) {
    return { ok: false, res: ok(403, { error: 'removed_from_room' }) };
  }

  return { ok: true, enrollment };
}

export async function getLobby(
  db: RoomDb,
  userId: string | null,
  slotKey: string,
  now: Date = new Date(),
  env: NodeJS.ProcessEnv = process.env,
): Promise<RoomRes> {
  const g = await guardCommon(db, userId, slotKey, now, env);
  if (!g.ok) return g.res;

  const stateRows = await db.$queryRawUnsafe<Row[]>(ROOM_SQL.roomState, slotKey);
  const state = (stateRows[0]?.state ? str(stateRows[0].state) : 'scheduled') as RoomState;

  const booked = await db.$queryRawUnsafe<Row[]>(ROOM_SQL.bookedSeatsForSlot, slotKey);
  const lobbyPeers = await db.$queryRawUnsafe<Row[]>(ROOM_SQL.allLobbyPeers, slotKey);
  const readyByUser = new Map<string, boolean>();
  for (const p of lobbyPeers) readyByUser.set(str(p.userId), Boolean(p.ready));

  const athleteIds = [...new Set(booked.map((r) => str(r.userId)))];
  const names = await displayNames(db, [...athleteIds, g.enrollment.coachUserId]);

  // C-11: roster exposes display name and ready ONLY (never userId, email, phone, dobYear, or Stripe ids).
  const roster = athleteIds.map((uid) => ({
    name: names.get(uid) ?? 'Athlete',
    ready: readyByUser.get(uid) ?? false,
  }));

  return ok(200, {
    state,
    startsAt: g.enrollment.startsAt ? g.enrollment.startsAt.toISOString() : null,
    athletesBooked: roster.length,
    capacity: ONLINE_MAX_ATHLETES,
    roster,
    me: { ready: readyByUser.get(userId!) ?? false, role: g.enrollment.role },
    coachName: names.get(g.enrollment.coachUserId) ?? 'Coach',
  });
}

export async function postLobby(
  db: RoomDb,
  userId: string | null,
  body: unknown,
  now: Date = new Date(),
  env: NodeJS.ProcessEnv = process.env,
): Promise<RoomRes> {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const slotKey = typeof b.session === 'string' ? b.session.trim() : '';
  const action = typeof b.action === 'string' ? b.action.trim() : '';

  const g = await guardCommon(db, userId, slotKey, now, env);
  if (!g.ok) return g.res;

  if (action === 'ready' || action === 'not_ready') {
    const readyFlag = action === 'ready';
    const existing = await db.$queryRawUnsafe<Row[]>(ROOM_SQL.peerByUser, slotKey, userId!);
    const peerId = existing[0]?.peerId ? str(existing[0].peerId) : randomUUID();
    await db.$executeRawUnsafe(ROOM_SQL.setPeerReady, peerId, slotKey, userId!, g.enrollment.role, readyFlag, now);
    return ok(200, { ok: true, ready: readyFlag });
  }

  // Coach-only transitions and moderation (C-1, C-2)
  if (action === 'open' || action === 'start' || action === 'end' || action === 'spotlight' || action === 'remove' || action === 'readmit') {
    if (g.enrollment.role !== 'coach') {
      return ok(403, { error: 'coach_only' });
    }
    // N-4: ended is terminal — disallow reviving or mutating an ended room
    const curRoom = await db.$queryRawUnsafe<Row[]>(ROOM_SQL.roomState, slotKey);
    if (curRoom[0]?.state === 'ended') {
      return ok(409, { error: 'room_ended' });
    }
    if (action === 'open' || action === 'start' || action === 'end') {
      const nextState: RoomState = action === 'open' ? 'lobby' : action === 'start' ? 'live' : 'ended';
      await db.$executeRawUnsafe(
        ROOM_SQL.upsertRoomState,
        slotKey,
        g.enrollment.groupId,
        nextState,
        nextState === 'lobby' ? now : null,
        nextState === 'live' ? now : null,
        nextState === 'ended' ? now : null,
        null,
        now,
      );
      return ok(200, { ok: true, state: nextState });
    }
    if (action === 'spotlight') {
      const targetPeerId = typeof b.targetPeerId === 'string' ? b.targetPeerId.trim() : null;
      await db.$executeRawUnsafe(ROOM_SQL.setSpotlight, slotKey, targetPeerId || null, now);
      return ok(200, { ok: true, spotlightPeerId: targetPeerId || null });
    }
    if (action === 'remove') {
      const targetPeerId = typeof b.targetPeerId === 'string' ? b.targetPeerId.trim() : '';
      if (!targetPeerId) return ok(400, { error: 'target_peer_required' });
      await db.$transaction(async (tx: RawDb) => {
        await tx.$executeRawUnsafe(ROOM_SQL.removePeer, slotKey, targetPeerId, now);
        await tx.$executeRawUnsafe(ROOM_SQL.deletePeerSignals, slotKey, targetPeerId);
        // Broadcast bye to remaining active peers so they close the removed peer's connection (C-1)
        const active = await tx.$queryRawUnsafe<Row[]>(ROOM_SQL.activePeers, slotKey, new Date(now.getTime() - PEER_ACTIVE_WINDOW_MS));
        const coachPeer = active.find((p) => str(p.userId) === userId);
        let fromId = coachPeer ? str(coachPeer.peerId) : '';
        if (!fromId) {
          const prevCoach = await tx.$queryRawUnsafe<Row[]>(ROOM_SQL.peerByUser, slotKey, userId!);
          fromId = prevCoach[0]?.peerId ? str(prevCoach[0].peerId) : randomUUID();
          await tx.$executeRawUnsafe(ROOM_SQL.upsertPeerJoin, fromId, slotKey, userId!, 'coach', now);
        }
        const expiresAt = new Date(now.getTime() + SIGNAL_TTL_MS);
        const payload = JSON.stringify({ type: 'peer_removed', removedPeerId: targetPeerId });
        for (const peer of active) {
          const pid = str(peer.peerId);
          if (pid === targetPeerId || pid === fromId) continue;
          await tx.$queryRawUnsafe(ROOM_SQL.insertSignal, slotKey, fromId, pid, 'bye', payload, now, expiresAt);
        }
      });
      return ok(200, { ok: true, removedPeerId: targetPeerId });
    }
    if (action === 'readmit') {
      const targetPeerId = typeof b.targetPeerId === 'string' ? b.targetPeerId.trim() : '';
      if (!targetPeerId) return ok(400, { error: 'target_peer_required' });
      await db.$executeRawUnsafe(ROOM_SQL.readmitPeer, slotKey, targetPeerId);
      return ok(200, { ok: true, readmittedPeerId: targetPeerId });
    }
  }

  return ok(400, { error: 'bad_action' });
}

/** C-11: peers expose peerId, display name, role, ready ONLY (zero PII). */
async function publicPeers(db: RoomDb, rows: readonly Row[]): Promise<{ peerId: string; name: string; role: 'coach' | 'athlete'; ready: boolean }[]> {
  const names = await displayNames(db, rows.map((p) => str(p.userId)));
  return rows.map((p) => ({
    peerId: str(p.peerId),
    name: names.get(str(p.userId)) ?? (str(p.role) === 'coach' ? 'Coach' : 'Athlete'),
    role: str(p.role) as 'coach' | 'athlete',
    ready: Boolean(p.ready),
  }));
}

export async function joinRoom(
  db: RoomDb,
  userId: string | null,
  slotKey: string,
  now: Date = new Date(),
  env: NodeJS.ProcessEnv = process.env,
): Promise<RoomRes> {
  const g = await guardCommon(db, userId, slotKey, now, env);
  if (!g.ok) return g.res;

  const stateRows = await db.$queryRawUnsafe<Row[]>(ROOM_SQL.roomState, slotKey);
  const state = (stateRows[0]?.state ? str(stateRows[0].state) : 'scheduled') as RoomState;
  const spotlightPeerId = stateRows[0]?.spotlightPeerId ? str(stateRows[0].spotlightPeerId) : null;

  if (state === 'ended') return ok(409, { error: 'room_ended' });
  if (g.enrollment.role === 'athlete' && state !== 'lobby' && state !== 'live') {
    return ok(409, { error: 'room_not_open' });
  }

  const activeSince = new Date(now.getTime() - PEER_ACTIVE_WINDOW_MS);
  const freshPeerId = randomUUID();

  // C-3: under per-session advisory lock, count distinct active athletes (coach excluded from the 8-athlete cap);
  // upsert fresh peerId for this user (replaces any old tab's peerId so old peerId is rejected immediately).
  const joined = await db.$transaction(async (tx: RawDb) => {
    await tx.$queryRawUnsafe(ROOM_SQL.lockRoom, slotKey);
    const active = await tx.$queryRawUnsafe<Row[]>(ROOM_SQL.activePeers, slotKey, activeSince);
    if (g.enrollment.role === 'athlete') {
      const otherAthletes = new Set(
        active.filter((p) => str(p.role) === 'athlete' && str(p.userId) !== userId).map((p) => str(p.userId)),
      );
      if (otherAthletes.size >= ONLINE_MAX_ATHLETES) {
        return { ok: false as const, reason: 'full' as const };
      }
    }
    const prev = await tx.$queryRawUnsafe<Row[]>(ROOM_SQL.peerByUser, slotKey, userId!);
    // N-2: re-check removedAt inside the advisory-locked transaction to eliminate join-vs-remove races
    if (prev[0]?.removedAt) {
      return { ok: false as const, reason: 'removed' as const };
    }
    const oldPeerId = prev[0]?.peerId ? str(prev[0].peerId) : null;
    await tx.$executeRawUnsafe(ROOM_SQL.upsertPeerJoin, freshPeerId, slotKey, userId!, g.enrollment.role, now);
    if (oldPeerId && oldPeerId !== freshPeerId) {
      await tx.$executeRawUnsafe(ROOM_SQL.deletePeerSignals, slotKey, oldPeerId);
    }
    const after = await tx.$queryRawUnsafe<Row[]>(ROOM_SQL.activePeers, slotKey, activeSince);
    return { ok: true as const, peers: after };
  });

  if (!joined.ok) return joined.reason === 'removed' ? ok(403, { error: 'removed_from_room' }) : ok(409, { error: 'room_full' });

  const coachPeer = joined.peers.find((p) => str(p.role) === 'coach');
  const peers = await publicPeers(db, joined.peers);

  return ok(200, {
    role: g.enrollment.role,
    peerId: freshPeerId,
    coachPeerId: coachPeer ? str(coachPeer.peerId) : null,
    spotlightPeerId,
    peers,
    iceServers: groupRoomIceServers(),
    state,
    privacyNotice: ROOM_P2P_PRIVACY_NOTICE,
  });
}

export async function postSignal(
  db: RoomDb,
  userId: string | null,
  body: unknown,
  now: Date = new Date(),
  env: NodeJS.ProcessEnv = process.env,
): Promise<RoomRes> {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const slotKey = typeof b.session === 'string' ? b.session.trim() : '';
  const toPeerId = typeof b.toPeerId === 'string' ? b.toPeerId.trim() : '';
  const kind = typeof b.kind === 'string' ? b.kind.trim() : '';
  const claimedPeerId = typeof b.peerId === 'string' ? b.peerId.trim() : null;
  const payload = typeof b.payload === 'string' ? b.payload : JSON.stringify(b.payload ?? {});

  const g = await guardCommon(db, userId, slotKey, now, env);
  if (!g.ok) return g.res;

  // N-3: require non-empty peerId on POST /api/group-sessions/signal
  if (!claimedPeerId) return ok(400, { error: 'peer_id_required' });

  const stateRows = await db.$queryRawUnsafe<Row[]>(ROOM_SQL.roomState, slotKey);
  const currentRoomState = (stateRows[0]?.state ? str(stateRows[0].state) : 'scheduled') as RoomState;
  if (currentRoomState === 'ended') return ok(409, { error: 'room_ended' });
  // N-3: reject signaling while room is still scheduled
  if (currentRoomState === 'scheduled') return ok(409, { error: 'room_not_open' });

  if (!ALLOWED_SIGNAL_KINDS.includes(kind as SignalKind)) {
    return ok(400, { error: 'invalid_signal_kind' });
  }
  // C-2 & B-3: coach control signals ('state') and peer-removal 'bye' payloads rejected unless sender is coach
  if (kind === 'state' && g.enrollment.role !== 'coach') {
    return ok(403, { error: 'coach_only_signal' });
  }
  if (kind === 'bye' && g.enrollment.role !== 'coach') {
    try {
      const parsedBye = JSON.parse(payload) as Record<string, unknown>;
      if (parsedBye && (typeof parsedBye.removedPeerId === 'string' || parsedBye.type === 'peer_removed')) {
        return ok(403, { error: 'coach_only_signal' });
      }
    } catch {
      return ok(400, { error: 'invalid_signal_payload' });
    }
  }
  if (!toPeerId) return ok(400, { error: 'target_peer_required' });
  if (Buffer.byteLength(payload, 'utf8') > MAX_SIGNAL_PAYLOAD_BYTES) {
    return ok(413, { error: 'payload_too_large' });
  }

  // Server sets fromPeerId strictly from caller's own active peer row (never client-supplied)
  const senderRows = await db.$queryRawUnsafe<Row[]>(ROOM_SQL.peerByUser, slotKey, userId!);
  const sender = senderRows[0];
  if (!sender || sender.removedAt || sender.leftAt) {
    return ok(403, { error: 'peer_not_active' });
  }
  const fromPeerId = str(sender.peerId);
  // C-3: reject replaced peerId from an old tab
  if (claimedPeerId && claimedPeerId !== fromPeerId) {
    return ok(409, { error: 'peer_replaced' });
  }

  // Target peer must be an active, non-removed peer in the SAME session
  const targetRows = await db.$queryRawUnsafe<Row[]>(ROOM_SQL.peerById, slotKey, toPeerId);
  const target = targetRows[0];
  if (!target || target.removedAt || target.leftAt) {
    return ok(404, { error: 'target_peer_not_found' });
  }

  // C-5: Postgres-backed flood caps (per-sender minute cap, per-sender session cap, total session cap)
  await db.$executeRawUnsafe(ROOM_SQL.sweepExpiredSignals, now);
  const oneMinAgo = new Date(now.getTime() - 60_000);
  const [sessCnt, senderSessCnt, senderMinCnt] = await Promise.all([
    db.$queryRawUnsafe<Row[]>(ROOM_SQL.countSessionSignals, slotKey, now),
    db.$queryRawUnsafe<Row[]>(ROOM_SQL.countSenderSessionSignals, slotKey, fromPeerId, now),
    db.$queryRawUnsafe<Row[]>(ROOM_SQL.countSenderMinuteSignals, slotKey, fromPeerId, oneMinAgo),
  ]);
  if (Number(senderMinCnt[0]?.cnt ?? 0) >= MAX_SIGNALS_PER_SENDER_MINUTE) {
    return ok(429, { error: 'signal_rate_limited' });
  }
  if (Number(senderSessCnt[0]?.cnt ?? 0) >= MAX_SIGNALS_PER_SENDER_SESSION) {
    return ok(429, { error: 'sender_signal_cap' });
  }
  if (Number(sessCnt[0]?.cnt ?? 0) >= MAX_SIGNALS_PER_SESSION) {
    return ok(429, { error: 'session_signal_cap' });
  }

  const expiresAt = new Date(now.getTime() + SIGNAL_TTL_MS);
  const inserted = await db.$queryRawUnsafe<Row[]>(
    ROOM_SQL.insertSignal,
    slotKey,
    fromPeerId,
    toPeerId,
    kind,
    payload,
    now,
    expiresAt,
  );
  await db.$executeRawUnsafe(ROOM_SQL.touchPeer, slotKey, fromPeerId, now);

  return ok(201, { ok: true, id: Number(inserted[0]?.id ?? 0), fromPeerId });
}

export async function getSignals(
  db: RoomDb,
  userId: string | null,
  slotKey: string,
  afterId: number,
  claimedPeerId: string | null = null,
  now: Date = new Date(),
  env: NodeJS.ProcessEnv = process.env,
): Promise<RoomRes> {
  if (!groupOnlineSessionsOn(env)) return ok(404, { error: 'not_found' });
  if (!userId) return ok(401, { error: 'unauthorized' });
  if (!slotKey) return ok(400, { error: 'session_required' });
  if (!(await groupSessions8Ready(db, now.getTime()))) return ok(503, { error: 'group_booking_not_ready' });

  const age = await adultOnly(db, userId, now);
  if (!age.ok) return ok(age.status, { error: age.error, message: age.message });

  // N-3: require peerId on GET /api/group-sessions/signal
  if (!claimedPeerId || !claimedPeerId.trim()) return ok(400, { error: 'peer_id_required' });

  // B-4 (C-4): re-check live enrollment; if seat was cancelled/refunded mid-session, drop peer AND broadcast bye to remaining peers
  const enrollment = await resolveEnrollment(db, slotKey, userId);
  if (!enrollment) {
    const existing = await db.$queryRawUnsafe<Row[]>(ROOM_SQL.peerByUser, slotKey, userId);
    if (existing[0]?.peerId && !existing[0].leftAt) {
      const pid = str(existing[0].peerId);
      await db.$executeRawUnsafe(ROOM_SQL.markPeerLeft, slotKey, pid, now);
      await db.$executeRawUnsafe(ROOM_SQL.deletePeerSignals, slotKey, pid);
      const active = await db.$queryRawUnsafe<Row[]>(ROOM_SQL.activePeers, slotKey, new Date(now.getTime() - PEER_ACTIVE_WINDOW_MS));
      const fromId = pid;
      const expiresAt = new Date(now.getTime() + SIGNAL_TTL_MS);
      const byePayload = JSON.stringify({ type: 'seat_revoked', removedPeerId: pid });
      for (const peer of active) {
        const targetId = str(peer.peerId);
        if (targetId === pid) continue;
        await db.$executeRawUnsafe(ROOM_SQL.insertSignal, slotKey, fromId, targetId, 'bye', byePayload, now, expiresAt);
      }
    }
    return ok(404, { error: 'not_found' });
  }

  const peerRows = await db.$queryRawUnsafe<Row[]>(ROOM_SQL.peerByUser, slotKey, userId);
  const me = peerRows[0];
  if (!me || me.removedAt) return ok(403, { error: 'removed_from_room' });
  const myPeerId = str(me.peerId);
  if (claimedPeerId && claimedPeerId !== myPeerId) {
    return ok(409, { error: 'peer_replaced' });
  }

  const stateRows = await db.$queryRawUnsafe<Row[]>(ROOM_SQL.roomState, slotKey);
  const state = (stateRows[0]?.state ? str(stateRows[0].state) : 'scheduled') as RoomState;
  if (state === 'ended') return ok(409, { error: 'room_ended' });

  await db.$executeRawUnsafe(ROOM_SQL.sweepExpiredSignals, now);
  await db.$executeRawUnsafe(ROOM_SQL.touchPeer, slotKey, myPeerId, now);

  const safeAfter = Number.isFinite(afterId) && afterId >= 0 ? Math.floor(afterId) : 0;
  const rows = await db.$queryRawUnsafe<Row[]>(ROOM_SQL.readSignals, slotKey, myPeerId, safeAfter, now);

  // An offer means someone joined after this caller did (the newcomer always offers): send the room's current people with it,
  // so nobody is ever connected to a person whose tile they cannot see.
  const peers = rows.some((r) => str(r.kind) === 'offer')
    ? await publicPeers(db, await db.$queryRawUnsafe<Row[]>(ROOM_SQL.activePeers, slotKey, new Date(now.getTime() - PEER_ACTIVE_WINDOW_MS)))
    : undefined;

  return ok(200, {
    state,
    ...(peers ? { peers } : {}),
    spotlightPeerId: stateRows[0]?.spotlightPeerId ? str(stateRows[0].spotlightPeerId) : null,
    signals: rows.map((r) => ({
      id: Number(r.id),
      fromPeerId: str(r.fromPeerId),
      toPeerId: str(r.toPeerId),
      kind: str(r.kind),
      payload: str(r.payload),
    })),
  });
}
