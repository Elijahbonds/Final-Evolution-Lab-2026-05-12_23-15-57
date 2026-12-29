import { describe, expect, it } from 'vitest';
import { OverheadFeed, type FightHudHost } from './adventureFightHud';

function makeHost(foes: Array<{ id: string; x: number; z: number; kind?: 'monster' | 'boss'; hp?: number }>, lockId?: string): FightHudHost {
  const actors = new Map<string, any>();
  const player = {
    id: 'p1', kind: 'player', team: 0, pos: { x: 0, y: 0, z: 0 }, height: 1.8,
    stats: { hp: { cur: 100, max: 100 } },
    lock: lockId ? { actorId: lockId, hard: true } : null,
  };
  actors.set('p1', player);
  for (const f of foes) {
    actors.set(f.id, {
      id: f.id, kind: f.kind ?? 'monster', team: 1, pos: { x: f.x, y: 0, z: f.z }, height: 1.8,
      stats: { hp: { cur: f.hp ?? 100, max: 100 } },
    });
  }
  return {
    player, playerId: 'p1',
    world: { actors },
    combat: { bossPhaseOf: () => 0 },
  };
}

describe('OverheadFeed Slice 2 (#15)', () => {
  it('shows untouched non-boss foes within 20 m and hides those > 20 m when enabled', () => {
    const feed = new OverheadFeed();
    const h = makeHost([
      { id: 'near', x: 10, z: 0 },
      { id: 'edge', x: 20, z: 0 },
      { id: 'far', x: 25, z: 0 },
      { id: 'boss1', x: 5, z: 0, kind: 'boss' },
    ]);
    const list = feed.list(h, 1, { untouchedRangeM: 20, maxCount: 12 });
    const byId = new Map(list.map((f) => [f.id, f]));
    expect(byId.get('near')?.sinceHitSec).toBe(0);
    expect(byId.get('edge')?.sinceHitSec).toBe(0);
    expect(byId.get('far')?.sinceHitSec).toBe(Infinity);
    expect(byId.get('boss1')?.boss).toBe(true);
    expect(byId.get('boss1')?.sinceHitSec).toBe(Infinity);
  });

  it('caps overhead bars at 12 with locked target first then nearest', () => {
    const feed = new OverheadFeed();
    const foes = Array.from({ length: 16 }, (_, i) => ({ id: `m${i}`, x: i + 1, z: 0 }));
    const h = makeHost(foes, 'm15');
    const list = feed.list(h, 1, { untouchedRangeM: 20, maxCount: 12 });
    expect(list).toHaveLength(12);
    expect(list[0].id).toBe('m15');
    expect(list[1].id).toBe('m0');
  });
});
