import { describe, expect, it } from 'vitest';
import type { TransformNode } from '@babylonjs/core';
import type { AdventureActor } from '../contracts';
import { FACE, STORY_FOE_FACING, drawnYaw, faceTarget } from './foeFacing';

describe('a foe faces who it is fighting (story.foeFacing)', () => {
  it('ships off', () => { expect(STORY_FOE_FACING).toBe(0); });
  it('turns to its target however it was pushed, no faster than its rate, and holds its line through a blow', () => {
    const go = (own: number, t: { x: number; z: number } | null, held = false) => { let y = 0; for (let i = 0; i < 90; i++) { const n = drawnYaw(y, own, { x: 0, z: 0 }, t, held, 1 / 30); expect(Math.abs(n - y)).toBeLessThanOrEqual(FACE.rate / 30 + 1e-9); y = n; } return y; };
    expect(go(Math.PI * 0.9, { x: 2, z: 0 })).toBeCloseTo(Math.PI / 2, 2); expect(go(1, null)).toBeCloseTo(1, 2); expect(go(1, { x: 0, z: 0 })).toBeCloseTo(1, 2); expect(go(1, { x: 2, z: 0 }, true)).toBe(0);
  });
  it('reads the target from the soft lock, turns only the drawn body, and stops once beaten', () => {
    const root = { rotation: { y: 0 } } as TransformNode, you = { pos: { x: 3, y: 0, z: 0 } } as AdventureActor, pal = { pos: { x: -3, y: 0, z: 0 } } as AdventureActor;
    const a = { pos: { x: 0, y: 0, z: 0 }, facingYaw: Math.PI, lock: { actorId: 'you' }, stats: { hp: { cur: 5 } } } as unknown as AdventureActor, of = (id: string) => (id === 'you' ? you : id === 'pal' ? pal : undefined);
    const run = () => { for (let i = 0; i < 90; i++) faceTarget(root, a, of, false, 1 / 30); return Math.sin(root.rotation.y); };
    expect(run()).toBeCloseTo(1, 2); a.lock!.actorId = 'pal'; expect(run()).toBeCloseTo(-1, 2); expect(a.facingYaw).toBe(Math.PI);
    a.stats.hp.cur = 0; a.lock!.actorId = 'you'; expect(run()).toBeCloseTo(-1, 2);
  });
});
