// lane/owner-calls (2026-12-01): an arena run never adds season XP, at the source. Season tier-ups book Lab Credits
// (bookSeasonTierUps → bookTierRewards → postLc), and the owner's arena rule is "XP and progress only, no LC" (2026-11-24 c), with the
// arena on its own mode keys (2026-11-24 a). addSeasonXp refuses every arena session key before it reads or writes anything; every
// other mode still reaches the season. assumption: arena progress is its own track, separate from the season.
import { describe, expect, it, vi } from 'vitest';

// any touch of the database is a failure here: the arena refusal comes first
const { touched, trap } = vi.hoisted(() => {
  const touched: string[] = [];
  const trap = (path: string): unknown => new Proxy(() => {}, {
    get: (_t, k) => (k === 'then' ? undefined : trap(`${path}.${String(k)}`)),
    apply: () => { touched.push(path); throw new Error(`database touched: ${path}`); },
  });
  return { touched, trap };
});
vi.mock('@/lib/db', () => ({ prisma: trap('prisma') }));
vi.mock('@/lib/analytics-server', () => ({ recordServerEvent: async () => {} }));

import { addSeasonXp } from './season-service';
import { ARENA_SESSION_KEYS } from '@/lib/sessions/arenaScore';

describe('addSeasonXp and the Physics Arena', () => {
  it('every arena key: null, and nothing read or written (no season XP, so no tier-up and no Lab Credits)', async () => {
    for (const mode of ARENA_SESSION_KEYS) {
      const db = trap('db') as never;
      await expect(addSeasonXp({ userId: 'u1', mode, score: 11, won: true }, { db, deferTierRewards: true }), mode).resolves.toBeNull();
      await expect(addSeasonXp({ userId: 'u1', mode, score: 11, won: true }), mode).resolves.toBeNull();
    }
    expect(touched).toEqual([]);
  });

  it('a mode that is not the arena still reaches the season (it reads the active season first)', async () => {
    touched.length = 0;
    await expect(addSeasonXp({ userId: 'u1', mode: 'dunkContest', score: 240, won: true }, { db: trap('db') as never })).rejects.toThrow(/database touched/);
    expect(touched.length).toBeGreaterThan(0);
  });
});
