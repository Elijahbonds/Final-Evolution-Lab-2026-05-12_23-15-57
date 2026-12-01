// LADDER-FINALIZE-BLOCK-1: GET /api/ladder/enter (this week's leaderboard) shows every row as 'Player' with an isMe flag.
// Proven: no user id, real name, email or email prefix of anyone (the caller included) is in the response, and the
// route does not even read the user row; the caller's own row (and only it) is marked isMe; rank and score still show.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ user: 'user-me-123' as string | null, args: [] as unknown[] }));

vi.mock('next-auth', () => ({ getServerSession: vi.fn(async () => (h.user ? { user: { id: h.user } } : null)) }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
// what the database would hold if the old include were still asked for: names and emails on every row
const row = (userId: string, name: string | null, email: string, bestScore: number) =>
  ({ id: `e-${userId}`, userId, bestScore, attempts: 3, user: { name, email } });
vi.mock('@/lib/db', () => ({
  prisma: {
    ladderSeason: {
      findUnique: vi.fn(async (args: unknown) => {
        h.args.push(args);
        return {
          id: 's1', weekStart: new Date('2026-11-09T00:00:00Z'), weekEnd: new Date('2026-11-16T00:00:00Z'),
          mode: 'dunk', prizePool: 500, finalized: false,
          entries: [
            row('user-other-456', null, 'jordan.secret@example.com', 230),
            row('user-me-123', 'Elena Me', 'elena.private@example.com', 220),
            row('user-teen-789', 'Sam Teen', 'samteen2011@example.com', 210),
          ],
        };
      }),
    },
  },
}));

import { GET } from '@/app/api/ladder/enter/route';

beforeEach(() => { h.user = 'user-me-123'; h.args = []; });

describe('GET /api/ladder/enter: no email or user id leaks', () => {
  it('every row is Player, only my row is isMe, and no id, name or email of anyone is in the response', async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    const raw = JSON.stringify(body);
    for (const leak of ['user-me-123', 'user-other-456', 'user-teen-789', 'jordan.secret', 'elena.private', 'samteen2011',
      '@example.com', 'Elena', 'Sam Teen', 'userId', 'email']) {
      expect(raw, leak).not.toContain(leak);
    }
    expect(body.entries).toEqual([
      { rank: 1, name: 'Player', isMe: false, bestScore: 230, attempts: 3 },
      { rank: 2, name: 'Player', isMe: true, bestScore: 220, attempts: 3 },
      { rank: 3, name: 'Player', isMe: false, bestScore: 210, attempts: 3 },
    ]);
    expect(body.season).toMatchObject({ id: 's1', mode: 'dunk', finalized: false, prizesPaused: true });
    expect(body.season).not.toHaveProperty('prizePool');   // no pool advertised while prizes are paused
  });

  it('the query does not read the user row (no name, no email selected)', async () => {
    await GET();
    expect(JSON.stringify(h.args[0])).not.toMatch(/email|"user"|name/);
  });

  it('someone else signed in sees the same rows with only their own marked', async () => {
    h.user = 'user-teen-789';
    const body = await (await GET()).json();
    expect(body.entries.map((e: { isMe: boolean }) => e.isMe)).toEqual([false, false, true]);
    expect(JSON.stringify(body)).not.toContain('user-teen-789');
  });

  it('signed out: 401 and nothing read', async () => {
    h.user = null;
    expect((await GET()).status).toBe(401);
    expect(h.args).toHaveLength(0);
  });
});
