// SHIP-FIX-1 F1 (Cyber SHIP-2026-11-30, /workspace/fel-cyber/SHIP-2026-11-30-PR-REVIEW.md): the Physics Arena's SERVER XP switch.
// ARENA_XP_ENABLED (lib/flags.ts isArenaXpEnabled) is OFF while unset or empty: POST /api/sessions/start starts an arena run
// unpaid (NO_RULES), and every other mode starts exactly as before. On: an arena run starts paid as before. New file; no
// existing test is edited.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isArenaXpEnabled } from '@/lib/flags';
import { ARENA_SESSION_KEYS, ARENA_XP_ON, arenaRunUnpaid, seasonXpAllowed } from './arenaScore';

const h = vi.hoisted(() => ({
  created: [] as Array<Record<string, unknown>>,
  events: [] as Array<Record<string, unknown>>,
}));

vi.mock('next-auth', () => ({ getServerSession: async () => ({ user: { id: 'u1' } }) }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/analytics-server', () => ({ recordServerEvent: async (e: Record<string, unknown>) => { h.events.push(e); } }));
vi.mock('@/lib/db', () => ({
  prisma: {
    user: { findUnique: async () => ({ id: 'u1', email: 'player@example.test', role: 'player' }) },
    sessionRun: {
      updateMany: async () => ({ count: 0 }),
      create: async ({ data }: { data: Record<string, unknown> }) => { h.created.push(data); return { id: 'run_cuid_0001', ...data }; },
    },
  },
}));

import { POST } from '@/app/api/sessions/start/route';

async function start(body: unknown) {
  const req = new Request('http://127.0.0.1:3100/api/sessions/start', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const res = await POST(req);
  return { status: res.status, body: await res.json() };
}

const NON_ARENA = ['dunkContest', 'hoops1v1', 'music', 'arenahoops', '', null, undefined, 42];

beforeEach(() => {
  h.created = []; h.events = [];
  delete process.env.FEL_TEST_ACCOUNTS;
  vi.unstubAllEnvs();
});
afterEach(() => { vi.unstubAllEnvs(); });

describe('SHIP-FIX-1 F1: ARENA_XP_ENABLED is a server flag, OFF unless set', () => {
  it('unset, empty, 0, false, junk: off; 1 / true / on / yes: on (the lib/flags.ts convention)', () => {
    delete process.env.ARENA_XP_ENABLED;
    expect(isArenaXpEnabled()).toBe(false);
    for (const v of ['', ' ', '0', 'false', 'off', 'no', 'enabled', '2']) {
      vi.stubEnv('ARENA_XP_ENABLED', v);
      expect(isArenaXpEnabled(), JSON.stringify(v)).toBe(false);
    }
    for (const v of ['1', 'true', 'TRUE', 'on', 'yes', ' 1 ']) {
      vi.stubEnv('ARENA_XP_ENABLED', v);
      expect(isArenaXpEnabled(), JSON.stringify(v)).toBe(true);
    }
  });

  it('the client constant is not the server switch: ARENA_XP_ON stays the knob default, the server is off by default', () => {
    delete process.env.ARENA_XP_ENABLED;
    expect(ARENA_XP_ON).toBe(1);
    expect(isArenaXpEnabled()).toBe(false);
  });

  // lane/owner-calls (2026-12-01): seasonXpAllowed is false for every arena key with the switch ON too (it was true): the arena's
  // XP and progress are its own track and never reach a season tier-up that books Lab Credits (owner 2026-11-24 a and c)
  it('arenaRunUnpaid: only the four arena keys, only while the switch is off; seasonXpAllowed: never for an arena key', () => {
    for (const k of ARENA_SESSION_KEYS) {
      expect(arenaRunUnpaid(k, false), k).toBe(true);
      expect(arenaRunUnpaid(k, true), k).toBe(false);
      expect(seasonXpAllowed(k, false), k).toBe(false);
      expect(seasonXpAllowed(k, true), k).toBe(false);   // was true before 2026-12-01
    }
    for (const m of NON_ARENA) {
      expect(arenaRunUnpaid(m, false), String(m)).toBe(false);
      expect(arenaRunUnpaid(m, true), String(m)).toBe(false);
      expect(seasonXpAllowed(m, false), String(m)).toBe(true);
      expect(seasonXpAllowed(m, true), String(m)).toBe(true);
    }
  });
});

describe('SHIP-FIX-1 F1: POST /api/sessions/start reads the switch', () => {
  it('switch off (unset or empty): every arena run starts unpaid, NO_RULES', async () => {
    for (const v of [undefined, '']) {
      if (v === undefined) delete process.env.ARENA_XP_ENABLED; else vi.stubEnv('ARENA_XP_ENABLED', v);
      for (const mode of ARENA_SESSION_KEYS) {
        h.created = [];
        const r = await start({ mode });
        expect(r.status, mode).toBe(200);
        expect(r.body, mode).toMatchObject({ ok: true, payoutEligible: false, reason: 'NO_RULES' });
        expect(h.created[0], mode).toMatchObject({ mode, payoutEligible: false, ineligibleReason: 'NO_RULES' });
      }
    }
  });

  it('switch on: an arena run starts paid as before', async () => {
    vi.stubEnv('ARENA_XP_ENABLED', '1');
    for (const mode of ['arenaHoops', 'arenaThrees', 'arenaThreePoint', 'arenaSoccer']) {
      h.created = [];
      const r = await start({ mode });
      expect(r.body, mode).toMatchObject({ ok: true, payoutEligible: true, reason: null });
      expect(h.created[0], mode).toMatchObject({ payoutEligible: true, ineligibleReason: null });
    }
  });

  it('a mode that is not the arena starts the same with the switch off or on', async () => {
    for (const v of ['', '1']) {
      vi.stubEnv('ARENA_XP_ENABLED', v);
      const r = await start({ mode: 'dunkContest' });
      expect(r.body, v).toMatchObject({ ok: true, modeSlug: 'dunkContest', payoutEligible: true, reason: null });
    }
  });
});
