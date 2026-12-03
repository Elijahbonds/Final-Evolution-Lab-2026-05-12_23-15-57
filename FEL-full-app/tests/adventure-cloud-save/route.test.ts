// STORY CLOUD SAVE (owner 2026-12-03): GET/PUT /api/adventure/save through the REAL route file, its wiring (cloudDeps.ts)
// and the Prisma store (cloudStore.ts), with the session and the database mocked. The switch is read from the environment
// per request (lib/flags.ts isAdventureCloudSaveEnabled): off, both verbs are a 404 and neither the session nor the database
// is read. On: a verified adult saves and loads; a minor, a missing birth year and a signed-out visitor never reach the
// AdventureSave table.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyAdventureSave } from '@/lib/babylon/adventure/contracts';

type Row = { userId: string; version: number; doc: unknown; updatedAt: Date };
const h = vi.hoisted(() => ({
  session: null as null | { user: { id?: string } },
  sessionReads: 0,
  dob: new Map<string, number | null>(),
  rows: new Map<string, Row>(),
  calls: [] as string[],
}));
vi.mock('next-auth', () => ({ getServerSession: async () => { h.sessionReads++; return h.session; } }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({
  prisma: {
    user: {
      findUnique: async (a: { where: { id: string }; select: Record<string, boolean> }) => {
        h.calls.push(`user.findUnique:${Object.keys(a.select).join(',')}`);
        return h.dob.has(a.where.id) ? { dobYear: h.dob.get(a.where.id) } : null;
      },
    },
    adventureSave: {
      findUnique: async (a: { where: { userId: string } }) => {
        h.calls.push('adventureSave.findUnique');
        const r = h.rows.get(a.where.userId);
        return r ? { version: r.version, doc: JSON.parse(JSON.stringify(r.doc)), updatedAt: new Date(r.updatedAt) } : null;
      },
      create: async (a: { data: Row }) => {
        h.calls.push('adventureSave.create');
        if (h.rows.has(a.data.userId)) throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
        h.rows.set(a.data.userId, { ...a.data, doc: JSON.parse(JSON.stringify(a.data.doc)) });
        return { updatedAt: a.data.updatedAt };
      },
      updateMany: async (a: { where: { userId: string; updatedAt: Date }; data: Omit<Row, 'userId'> }) => {
        h.calls.push('adventureSave.updateMany');
        const r = h.rows.get(a.where.userId);
        if (!r || r.updatedAt.getTime() !== a.where.updatedAt.getTime()) return { count: 0 };
        h.rows.set(a.where.userId, { userId: r.userId, ...a.data, doc: JSON.parse(JSON.stringify(a.data.doc)) });
        return { count: 1 };
      },
    },
  },
}));

import { GET, PUT } from '@/app/api/adventure/save/route';
import { resetRateLimitMemory } from '@/lib/rate-limit';

const Y = new Date().getFullYear();
const put = (body: unknown) => PUT(new Request('http://x/api/adventure/save', { method: 'PUT', body: typeof body === 'string' ? body : JSON.stringify(body) }));
const save = (xp: number) => { const s = emptyAdventureSave(1_000); s.player.xp = xp; s.story.chapterId = 'ch01'; return s; };
const adventureCalls = () => h.calls.filter((c) => c.startsWith('adventureSave.'));

beforeEach(() => {
  vi.stubEnv('ADVENTURE_CLOUD_SAVE_ENABLED', '1');
  h.session = { user: { id: 'adult' } };
  h.sessionReads = 0;
  h.dob = new Map<string, number | null>([['adult', Y - 30], ['teen', Y - 16], ['eighteen', Y - 18], ['nodob', null]]);
  h.rows = new Map();
  h.calls = [];
  resetRateLimitMemory();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('/api/adventure/save, the switch', () => {
  it('unset (the default) or anything but on: GET and PUT are 404, and neither the session nor the database is read', async () => {
    for (const v of ['', '0', 'false', 'off']) {
      vi.stubEnv('ADVENTURE_CLOUD_SAVE_ENABLED', v);
      const g = await GET();
      const p = await put({ baseRev: null, save: save(5) });
      expect([g.status, p.status], `"${v}"`).toEqual([404, 404]);
      expect(await g.json()).toEqual({ error: 'not_found' });
    }
    expect(h.sessionReads).toBe(0);
    expect(h.calls).toEqual([]);
  });
});

describe('/api/adventure/save, switched on', () => {
  it('a verified adult: PUT creates, GET reads it back, a second PUT on its revision updates it', async () => {
    const empty = await GET();
    expect(empty.status).toBe(200);
    expect(empty.headers.get('Cache-Control')).toBe('no-store');
    const e = await empty.json();
    expect(e).toMatchObject({ save: null, rev: null });
    expect(typeof e.account).toBe('string');
    expect(e.account).not.toContain('adult');

    const p1 = await put({ baseRev: null, save: save(10) });
    expect(p1.status).toBe(200);
    const { rev } = await p1.json();
    const g = await (await GET()).json();
    expect(g).toMatchObject({ rev, save: { player: { xp: 10 }, story: { chapterId: 'ch01' } } });

    expect((await put({ baseRev: rev, save: save(20) })).status).toBe(200);
    expect((await (await GET()).json()).save.player.xp).toBe(20);
    expect((await put({ baseRev: rev, save: save(30) })).status).toBe(409);   // the old revision is stale now
    expect(h.calls).toContain('user.findUnique:dobYear');                       // the age comes from the database
  });

  it('a minor, a year gap of exactly 18 and no birth year: 403 device_only, and the AdventureSave table is never touched', async () => {
    for (const id of ['teen', 'eighteen', 'nodob', 'no-such-user']) {
      h.session = { user: { id } };
      const g = await GET();
      const p = await put({ baseRev: null, save: save(5) });
      expect([g.status, p.status], id).toEqual([403, 403]);
      expect(await p.json()).toEqual({ error: 'device_only' });
    }
    expect(adventureCalls()).toEqual([]);
  });

  it('signed out: 401, and nothing is read', async () => {
    h.session = null;
    expect((await GET()).status).toBe(401);
    expect((await put({ baseRev: null, save: save(5) })).status).toBe(401);
    expect(h.calls).toEqual([]);
  });

  it('oversize and a bad version are refused before the table is touched', async () => {
    expect((await put('x'.repeat(60_000))).status).toBe(413);
    expect((await put({ baseRev: null, save: { ...save(1), version: 99 } })).status).toBe(400);
    expect(adventureCalls()).toEqual([]);
  });
});
