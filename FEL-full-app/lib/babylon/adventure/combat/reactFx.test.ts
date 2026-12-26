import { describe, expect, it } from 'vitest';
import { classifyHitReaction, KnockdownTracker, staggerVisualFor } from './reactFx';
import type { DamageEvent } from '../contracts';

const baseEvent: DamageEvent = {
  sourceId: 'p1', targetId: 'm1', amount: 12, outcome: 'hit',
  element: 'fire', launch: false, finisher: false,
};

describe('reactFx (#16)', () => {
  it('classifies light, heavy, launch, guardBreak, parried and blocked cleanly', () => {
    expect(classifyHitReaction(baseEvent, false)).toMatchObject({ kind: 'light', slashArc: true, cameraShake: 0, flash: false });
    expect(classifyHitReaction({ ...baseEvent, amount: 24 }, false)).toMatchObject({ kind: 'heavy', ringFromM: 0.4, ringToM: 1.2 });
    expect(classifyHitReaction({ ...baseEvent, launch: true }, false)).toMatchObject({ kind: 'launch', upwardColumn: true });
    expect(classifyHitReaction({ ...baseEvent, outcome: 'guardBreak' }, false)).toMatchObject({ kind: 'guardBreak', shatterArcs: 6 });
    expect(classifyHitReaction({ ...baseEvent, outcome: 'parried' }, false)).toMatchObject({ kind: 'parried', ringToM: 1.6 });
    expect(classifyHitReaction({ ...baseEvent, outcome: 'blocked' }, false)).toMatchObject({ kind: 'blocked' });
  });

  it('drops slash arc and upward column in reduced motion with zero shake/flash', () => {
    expect(classifyHitReaction(baseEvent, true)).toMatchObject({ slashArc: false, cameraShake: 0, flash: false });
    expect(classifyHitReaction({ ...baseEvent, launch: true }, true)).toMatchObject({ upwardColumn: false, cameraShake: 0, flash: false });
  });

  it('tracks stagger ring and knockdown strictly while alive and stunned', () => {
    const kd = new KnockdownTracker();
    kd.markSlam('m1');
    expect(staggerVisualFor({ alive: true, stunSec: 0.4, knockedDown: kd.isKnockedDown('m1', true, 0.4) })).toEqual({ staggerRing: true, knockdownTip: true });
    expect(staggerVisualFor({ alive: true, stunSec: 0, knockedDown: kd.isKnockedDown('m1', true, 0) })).toEqual({ staggerRing: false, knockdownTip: false });
    kd.markSlam('m1');
    expect(staggerVisualFor({ alive: false, stunSec: 0.4, knockedDown: kd.isKnockedDown('m1', false, 0.4) })).toEqual({ staggerRing: false, knockdownTip: false });
  });
});
