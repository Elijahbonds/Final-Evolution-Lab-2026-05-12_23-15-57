import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getLobby,
  getSignals,
  joinRoom,
  MAX_SIGNAL_PAYLOAD_BYTES,
  MAX_SIGNALS_PER_SENDER_MINUTE,
  postLobby,
  postSignal,
  type RoomDb,
} from '@/lib/group-sessions-8/roomServer';
import { resetGroupSessions8Probe } from '@/lib/group-sessions-8/probe';
import { mergeRoomPeers } from '@/components/group-sessions-8/group-room';

const NOW = new Date('2026-12-27T18:00:00Z');
const ON_ENV: NodeJS.ProcessEnv = { GROUP_ONLINE_SESSIONS_ENABLED: '1' };
const SLOT = 'grp1:2026-12-28';

interface FakePeer {
  peerId: string;
  slotKey: string;
  userId: string;
  role: 'coach' | 'athlete';
  ready: boolean;
  lastSeenAt: Date;
  leftAt: Date | null;
  removedAt: Date | null;
}

interface FakeSignal {
  id: number;
  slotKey: string;
  fromPeerId: string;
  toPeerId: string;
  kind: string;
  payload: string;
  createdAt: Date;
  expiresAt: Date;
}

function makeRoomHarness() {
  const dobByUser = new Map<string, number | null>([['coach_1', 1990]]);
  const nameByUser = new Map<string, string>([['coach_1', 'Elijah Bonds']]);
  const paidAthletes = new Set<string>();
  let roomState: { state: string; spotlightPeerId: string | null } = { state: 'scheduled', spotlightPeerId: null };
  const peers = new Map<string, FakePeer>(); // keyed by userId
  const signals: FakeSignal[] = [];
  let nextSigId = 1;

  for (let i = 1; i <= 9; i++) {
    dobByUser.set(`ath_${i}`, 1995);
    nameByUser.set(`ath_${i}`, `Athlete ${i}`);
    paidAthletes.add(`ath_${i}`);
  }
  dobByUser.set('unpaid_1', 1995);
  nameByUser.set('unpaid_1', 'Unpaid User');
  dobByUser.set('teen_1', 2010);
  paidAthletes.add('teen_1');

  const tx = {
    $queryRawUnsafe: vi.fn(async (sql: string, ...args: unknown[]) => {
      if (sql.includes('information_schema.tables')) return [{ ok: 1 }];
      if (sql.includes('pg_advisory_xact_lock')) return [];
      if (sql.includes('FROM "GroupClass" g')) {
        return [{ id: 'grp1', ownerId: 'coach_1', trainerUserId: 'coach_1', sessionMode: 'online', startsAt: NOW }];
      }
      if (sql.includes('FROM "GroupSeat" s JOIN "GroupPass" p') && sql.includes('AND s."userId" = $2')) {
        const [, uid] = args as [string, string];
        return paidAthletes.has(uid) ? [{ id: `seat_${uid}`, status: 'booked', paidAt: NOW, passStatus: 'active' }] : [];
      }
      if (sql.includes('SELECT s."userId", p."paidAt"')) {
        return [...paidAthletes].map((uid) => ({ userId: uid, paidAt: NOW }));
      }
      if (sql.includes('FROM "GroupRoomState"')) {
        return [{ slotKey: SLOT, groupId: 'grp1', state: roomState.state, spotlightPeerId: roomState.spotlightPeerId }];
      }
      if (sql.includes('FROM "GroupRoomPeer" WHERE "slotKey" = $1 AND "userId" = $2')) {
        const [, uid] = args as [string, string];
        const p = peers.get(uid);
        return p ? [p] : [];
      }
      if (sql.includes('FROM "GroupRoomPeer" WHERE "slotKey" = $1 AND "peerId" = $2')) {
        const [, pid] = args as [string, string];
        const p = [...peers.values()].find((x) => x.peerId === pid);
        return p ? [p] : [];
      }
      if (sql.includes('FROM "GroupRoomPeer" WHERE "slotKey" = $1 AND "leftAt" IS NULL')) {
        const [, since] = args as [string, Date];
        return [...peers.values()].filter((p) => !p.leftAt && !p.removedAt && p.lastSeenAt >= since);
      }
      if (sql.includes('FROM "GroupRoomPeer" WHERE "slotKey" = $1 AND "removedAt" IS NULL')) {
        return [...peers.values()].filter((p) => !p.removedAt);
      }
      if (sql.includes('SELECT COUNT(*)::int AS "cnt" FROM "GroupRoomSignal" WHERE "slotKey" = $1 AND "expiresAt"')) {
        const [, now] = args as [string, Date];
        return [{ cnt: signals.filter((s) => s.expiresAt >= now).length }];
      }
      if (sql.includes('AND "fromPeerId" = $2 AND "expiresAt"')) {
        const [, from, now] = args as [string, string, Date];
        return [{ cnt: signals.filter((s) => s.fromPeerId === from && s.expiresAt >= now).length }];
      }
      if (sql.includes('AND "fromPeerId" = $2 AND "createdAt"')) {
        const [, from, since] = args as [string, string, Date];
        return [{ cnt: signals.filter((s) => s.fromPeerId === from && s.createdAt >= since).length }];
      }
      if (sql.includes('INSERT INTO "GroupRoomSignal"')) {
        const [slotKey, fromPeerId, toPeerId, kind, payload, createdAt, expiresAt] = args as [
          string,
          string,
          string,
          string,
          string,
          Date,
          Date,
        ];
        const id = nextSigId++;
        signals.push({ id, slotKey, fromPeerId, toPeerId, kind, payload, createdAt, expiresAt });
        return [{ id }];
      }
      if (sql.includes('FROM "GroupRoomSignal" WHERE "slotKey" = $1 AND "toPeerId" = $2')) {
        const [, toPeerId, afterId, now] = args as [string, string, number, Date];
        return signals.filter((s) => s.toPeerId === toPeerId && s.id > afterId && s.expiresAt >= now);
      }
      return [];
    }),
    $executeRawUnsafe: vi.fn(async (sql: string, ...args: unknown[]) => {
      if (sql.includes('INSERT INTO "GroupRoomState"')) {
        roomState.state = String(args[2]);
        return 1;
      }
      if (sql.includes('SET "spotlightPeerId"')) {
        roomState.spotlightPeerId = args[1] ? String(args[1]) : null;
        return 1;
      }
      if (sql.includes('INSERT INTO "GroupRoomPeer"') && sql.includes('DO UPDATE SET "peerId"')) {
        const [peerId, slotKey, userId, role, lastSeenAt] = args as [string, string, string, 'coach' | 'athlete', Date];
        const prev = peers.get(userId);
        peers.set(userId, {
          peerId,
          slotKey,
          userId,
          role,
          ready: prev?.ready ?? false,
          lastSeenAt,
          leftAt: null,
          removedAt: null,
        });
        return 1;
      }
      if (sql.includes('INSERT INTO "GroupRoomPeer"') && sql.includes('DO UPDATE SET "ready"')) {
        const [peerId, slotKey, userId, role, ready, lastSeenAt] = args as [string, string, string, 'coach' | 'athlete', boolean, Date];
        const prev = peers.get(userId);
        peers.set(userId, {
          peerId: prev?.peerId ?? peerId,
          slotKey,
          userId,
          role,
          ready,
          lastSeenAt,
          leftAt: null,
          removedAt: null,
        });
        return 1;
      }
      if (sql.includes('SET "removedAt" = $3')) {
        const [, pid, now] = args as [string, string, Date];
        for (const p of peers.values()) {
          if (p.peerId === pid && p.role === 'athlete') {
            p.removedAt = now;
            p.leftAt = now;
          }
        }
        return 1;
      }
      if (sql.includes('SET "removedAt" = NULL')) {
        const [, pid] = args as [string, string];
        for (const p of peers.values()) {
          if (p.peerId === pid) {
            p.removedAt = null;
            p.leftAt = null;
          }
        }
        return 1;
      }
      if (sql.includes('SET "leftAt" = $3 WHERE "slotKey"')) {
        const [, pid, now] = args as [string, string, Date];
        for (const p of peers.values()) {
          if (p.peerId === pid) p.leftAt = now;
        }
        return 1;
      }
      if (sql.includes('DELETE FROM "GroupRoomSignal" WHERE "slotKey"')) {
        const [, pid] = args as [string, string];
        for (let i = signals.length - 1; i >= 0; i--) {
          if (signals[i].fromPeerId === pid || signals[i].toPeerId === pid) signals.splice(i, 1);
        }
        return 1;
      }
      if (sql.includes('DELETE FROM "GroupRoomSignal" WHERE "expiresAt"')) {
        const [now] = args as [Date];
        for (let i = signals.length - 1; i >= 0; i--) {
          if (signals[i].expiresAt < now) signals.splice(i, 1);
        }
        return 1;
      }
      return 1;
    }),
  };

  const db: RoomDb = {
    ...(tx as unknown as RoomDb),
    $transaction: async <T,>(fn: (t: typeof tx) => Promise<T>) => fn(tx),
    user: {
      findUnique: vi.fn(async ({ where: { id } }) => ({ dobYear: dobByUser.get(id) ?? null })),
      findMany: vi.fn(async ({ where: { id: { in: ids } } }) => ids.map((id) => ({ id, name: nameByUser.get(id) ?? 'Athlete' }))),
    },
  };

  return { db, paidAthletes, peers, signals, roomState };
}

describe('T-GRP8-09..16 & Cyber C-1..C-6, C-11: Lobby, Room Cap, Rejoin, Coach Controls, Removal, and Signal Caps', () => {
  beforeEach(() => resetGroupSessions8Probe());

  it('T-GRP8-09, T-GRP8-10, C-4, C-11: blocks unpaid/non-enrolled/teen users, exposes zero PII, coach-only open/start', async () => {
    const { db } = makeRoomHarness();
    // Unpaid user refused (C-4)
    expect((await getLobby(db, 'unpaid_1', SLOT, NOW, ON_ENV)).status).toBe(404);
    // Teen refused (C-10)
    expect((await getLobby(db, 'teen_1', SLOT, NOW, ON_ENV)).status).toBe(403);
    // Athlete cannot open or start room (C-2)
    expect((await postLobby(db, 'ath_1', { session: SLOT, action: 'open' }, NOW, ON_ENV)).status).toBe(403);
    expect((await postLobby(db, 'ath_1', { session: SLOT, action: 'start' }, NOW, ON_ENV)).status).toBe(403);
    // Athlete cannot enter scheduled room
    expect((await joinRoom(db, 'ath_1', SLOT, NOW, ON_ENV)).status).toBe(409);

    // Coach opens lobby; roster contains ONLY { name, ready } (C-11)
    expect((await postLobby(db, 'coach_1', { session: SLOT, action: 'open' }, NOW, ON_ENV)).status).toBe(200);
    expect((await postLobby(db, 'ath_1', { session: SLOT, action: 'ready' }, NOW, ON_ENV)).status).toBe(200);
    const lob = await getLobby(db, 'ath_1', SLOT, NOW, ON_ENV);
    expect(lob.status).toBe(200);
    const roster = lob.body.roster as Record<string, unknown>[];
    expect(Object.keys(roster[0]).sort()).toEqual(['name', 'ready']);
  });

  it('T-GRP8-11 & C-3: admits coach + 8 distinct athletes, rejects 9th with 409 room_full, and rejoin replaces old peerId', async () => {
    const { db } = makeRoomHarness();
    await postLobby(db, 'coach_1', { session: SLOT, action: 'start' }, NOW, ON_ENV);

    const coachJoin = await joinRoom(db, 'coach_1', SLOT, NOW, ON_ENV);
    expect(coachJoin.status).toBe(200);
    const coachPeerId = String(coachJoin.body.peerId);

    const athPeerIds: string[] = [];
    for (let i = 1; i <= 8; i++) {
      const j = await joinRoom(db, `ath_${i}`, SLOT, NOW, ON_ENV);
      expect(j.status).toBe(200);
      athPeerIds.push(String(j.body.peerId));
    }

    // 9th distinct athlete is refused with 409 room_full
    const ninth = await joinRoom(db, 'ath_9', SLOT, NOW, ON_ENV);
    expect(ninth.status).toBe(409);
    expect(ninth.body.error).toBe('room_full');

    // C-3: ath_1 rejoining gets a fresh peerId, and old peerId is rejected on signal
    const oldAth1Peer = athPeerIds[0];
    const rejoin = await joinRoom(db, 'ath_1', SLOT, NOW, ON_ENV);
    expect(rejoin.status).toBe(200);
    expect(rejoin.body.peerId).not.toBe(oldAth1Peer);

    const staleSig = await postSignal(
      db,
      'ath_1',
      { session: SLOT, peerId: oldAth1Peer, toPeerId: coachPeerId, kind: 'ice', payload: '{}' },
      NOW,
      ON_ENV,
    );
    expect(staleSig.status).toBe(409);
    expect(staleSig.body.error).toBe('peer_replaced');
  });

  it('T-GRP8-12..16 & C-1, C-2, C-4, C-5: enforces coach-only state signals, persisted removal, mid-session refund drop, signal size & flood caps, and ended lock', async () => {
    const { db, paidAthletes, signals } = makeRoomHarness();
    await postLobby(db, 'coach_1', { session: SLOT, action: 'start' }, NOW, ON_ENV);
    const coachPeerId = String((await joinRoom(db, 'coach_1', SLOT, NOW, ON_ENV)).body.peerId);
    const ath1PeerId = String((await joinRoom(db, 'ath_1', SLOT, NOW, ON_ENV)).body.peerId);
    const ath2PeerId = String((await joinRoom(db, 'ath_2', SLOT, NOW, ON_ENV)).body.peerId);

    // C-2: athlete cannot send kind: 'state' control signal
    const fakeState = await postSignal(
      db,
      'ath_1',
      { session: SLOT, peerId: ath1PeerId, toPeerId: ath2PeerId, kind: 'state', payload: '{"action":"mute_all"}' },
      NOW,
      ON_ENV,
    );
    expect(fakeState.status).toBe(403);

    // Coach CAN send kind: 'state'
    const coachState = await postSignal(
      db,
      'coach_1',
      { session: SLOT, peerId: coachPeerId, toPeerId: ath1PeerId, kind: 'state', payload: '{"action":"mute_all"}' },
      NOW,
      ON_ENV,
    );
    expect(coachState.status).toBe(201);

    // C-5: payload > 16 KB rejected with 413
    const huge = await postSignal(
      db,
      'ath_1',
      { session: SLOT, peerId: ath1PeerId, toPeerId: coachPeerId, kind: 'offer', payload: 'x'.repeat(MAX_SIGNAL_PAYLOAD_BYTES + 1) },
      NOW,
      ON_ENV,
    );
    expect(huge.status).toBe(413);

    // C-1: coach removes ath_1 -> persisted removedAt blocks rejoin, lobby, and signaling, and broadcasts bye to ath_2
    const rem = await postLobby(db, 'coach_1', { session: SLOT, action: 'remove', targetPeerId: ath1PeerId }, NOW, ON_ENV);
    expect(rem.status).toBe(200);
    expect((await joinRoom(db, 'ath_1', SLOT, NOW, ON_ENV)).status).toBe(403);
    expect((await getLobby(db, 'ath_1', SLOT, NOW, ON_ENV)).status).toBe(403);
    expect((await getSignals(db, 'ath_1', SLOT, 0, ath1PeerId, NOW, ON_ENV)).status).toBe(403);
    const ath2Msgs = await getSignals(db, 'ath_2', SLOT, 0, ath2PeerId, NOW, ON_ENV);
    expect((ath2Msgs.body.signals as { kind: string }[]).some((s) => s.kind === 'bye')).toBe(true);

    // C-5: per-sender minute cap triggers 429
    for (let i = 0; i < MAX_SIGNALS_PER_SENDER_MINUTE; i++) {
      signals.push({
        id: 10_000 + i,
        slotKey: SLOT,
        fromPeerId: ath2PeerId,
        toPeerId: coachPeerId,
        kind: 'ice',
        payload: '{}',
        createdAt: NOW,
        expiresAt: new Date(NOW.getTime() + 600_000),
      });
    }
    const flooded = await postSignal(
      db,
      'ath_2',
      { session: SLOT, peerId: ath2PeerId, toPeerId: coachPeerId, kind: 'ice', payload: '{}' },
      NOW,
      ON_ENV,
    );
    expect(flooded.status).toBe(429);

    // C-4: mid-session seat refund drops ath_2 on next signal poll
    paidAthletes.delete('ath_2');
    expect((await getSignals(db, 'ath_2', SLOT, 0, ath2PeerId, NOW, ON_ENV)).status).toBe(404);

    // C-2: coach ends session -> subsequent joins & signals refused with 409 room_ended
    expect((await postLobby(db, 'coach_1', { session: SLOT, action: 'end' }, NOW, ON_ENV)).status).toBe(200);
    expect((await joinRoom(db, 'coach_1', SLOT, NOW, ON_ENV)).status).toBe(409);
    expect((await getSignals(db, 'coach_1', SLOT, 0, coachPeerId, NOW, ON_ENV)).status).toBe(409);
  });
});

describe('landing pass: the locks, and who is in the room', () => {
  it('no raw query selects the void of pg_advisory_xact_lock (Prisma cannot read it: every hold, join and checkout would throw)', () => {
    for (const f of ['spots', 'roomServer', 'checkout']) {
      const src = readFileSync(join(process.cwd(), `lib/group-sessions-8/${f}.ts`), 'utf8');
      expect(src, f).toMatch(/SELECT 1 AS "locked" FROM pg_advisory_xact_lock\(/);
      expect(src, f).not.toMatch(/SELECT pg_advisory_xact_lock/);
    }
  });

  it('a newcomer\'s offer brings the room\'s people with it, names and roles only; other polls do not', async () => {
    const { db } = makeRoomHarness();
    await postLobby(db, 'coach_1', { session: SLOT, action: 'start' }, NOW, ON_ENV);
    const first = String((await joinRoom(db, 'ath_1', SLOT, NOW, ON_ENV)).body.peerId);
    const coach = String((await joinRoom(db, 'coach_1', SLOT, NOW, ON_ENV)).body.peerId);
    expect((await getSignals(db, 'ath_1', SLOT, 0, first, NOW, ON_ENV)).body.peers).toBeUndefined();
    await postSignal(db, 'coach_1', { session: SLOT, peerId: coach, toPeerId: first, kind: 'offer', payload: '{}' }, NOW, ON_ENV);
    const people = (await getSignals(db, 'ath_1', SLOT, 0, first, NOW, ON_ENV)).body.peers as Record<string, unknown>[];
    expect(people.map((p) => p.peerId).sort()).toEqual([first, coach].sort());
    for (const p of people) expect(Object.keys(p).sort()).toEqual(['name', 'peerId', 'ready', 'role']);
  });

  it('the tiles: a newcomer appears, a live picture is never hidden, a gone person without one is', () => {
    const stream = {} as MediaStream;
    const tile = (peerId: string, s: MediaStream | null = null) => ({ peerId, name: peerId, role: 'athlete' as const, ready: true, stream: s });
    const person = (peerId: string) => ({ peerId, name: peerId, role: 'athlete' as const, ready: true });
    const next = mergeRoomPeers([tile('me'), tile('live', stream), tile('gone'), tile('kept', stream)], [person('kept'), person('new')], 'me');
    expect(next.map((p) => p.peerId)).toEqual(['me', 'live', 'kept', 'new']);
    expect(next.find((p) => p.peerId === 'kept')!.stream).toBe(stream);
  });
});
