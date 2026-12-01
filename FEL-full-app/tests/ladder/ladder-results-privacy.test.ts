// LADDER-FINALIZE-BLOCK-1 L2 (Cyber review 2026-11-09): GET /api/ladder/results (recent seasons' winners) shows every
// winner as 'Player' with a server-side isMe flag. Proven: no user id, real name, email or email prefix of any winner
// (a teen's included) is in the response, the query does not read the user row, and only the caller's own row is isMe.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ user: 'user-me-123' as string | null, args: [] as unknown[] }));

vi.mock('next-auth', () => ({ getServerSession: vi.fn(async () => (h.user ? { user: { id: h.user } } : null)) }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/wallet/wallet-service', () => ({ applyLc: vi.fn() }));
// what the database would hold if the old include were still asked for: names and emails on every winner
const w = (userId: string, name: string | null, email: string, bestScore: number) => ({ id: `e-${userId}`, userId, bestScore, user: { name, email } });
vi.mock('@/lib/db', () => ({
  prisma: {
    ladderSeason: {
      findMany: vi.fn(async (args: unknown) => {
        h.args.push(args);
        return [
          { id: 'p2', weekStart: new Date('2026-11-02T00:00:00Z'), mode: 'dunk', prizePool: 500, finalized: true,
            entries: [w('user-teen-789', 'Sam Teen', 'samteen2011@example.com', 230), w('user-me-123', 'Elena Me', 'elena.private@example.com', 220), w('user-other-456', null, 'jordan.secret@example.com', 210)] },
          { id: 'p1', weekStart: new Date('2026-10-26T00:00:00Z'), mode: 'dunk', prizePool: 500, finalized: true,
            entries: [w('user-other-456', null, 'jordan.secret@example.com', 240)] },
        ];
      }),
    },
  },
}));

import { GET } from '@/app/api/ladder/results/route';

beforeEach(() => { h.user = 'user-me-123'; h.args = []; });

describe('GET /api/ladder/results: no winner name, email or user id leaks', () => {
  it('every winner is Player, only my row is isMe, and no id, name or email of anyone is in the response', async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    const raw = JSON.stringify(body);
    for (const leak of ['user-me-123', 'user-other-456', 'user-teen-789', 'Sam Teen', 'Elena', 'samteen2011', 'elena.private',
      'jordan.secret', '@example.com', 'Anon', 'userId', 'email']) {
      expect(raw, leak).not.toContain(leak);
    }
    expect(body.seasons[0].winners).toEqual([
      { rank: 1, name: 'Player', isMe: false, bestScore: 230 },
      { rank: 2, name: 'Player', isMe: true, bestScore: 220 },
      { rank: 3, name: 'Player', isMe: false, bestScore: 210 },
    ]);
    expect(body.seasons[1].winners).toEqual([{ rank: 1, name: 'Player', isMe: false, bestScore: 240 }]);
  });

  it('the query does not read the user row (no name, no email selected)', async () => {
    await GET();
    expect(JSON.stringify(h.args[0])).not.toMatch(/email|"user"|name/);
  });

  it('isMe is the session\'s own row only (another caller sees theirs)', async () => {
    h.user = 'user-teen-789';
    const body = await (await GET()).json();
    expect(body.seasons[0].winners.map((x: { isMe: boolean }) => x.isMe)).toEqual([true, false, false]);
  });

  it('signed out: 401 and nothing read', async () => {
    h.user = null;
    expect((await GET()).status).toBe(401);
    expect(h.args).toHaveLength(0);
  });
});
