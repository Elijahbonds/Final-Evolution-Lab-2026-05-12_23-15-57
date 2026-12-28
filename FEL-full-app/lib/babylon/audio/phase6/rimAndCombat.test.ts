import { afterEach, describe, expect, it } from 'vitest';
import { installFakeWebAudio, type FakeAudioContext, type FakeWebAudio } from '@/lib/babylon/music/fakeWebAudio';
import { mapRimPlayToAudio, playRimNetOutcome } from './rimNetSfx';
import { classifyAdventureHit, playCombatImpact, playTelegraphReleaseCue, type CombatHitKind } from './combatImpactSfx';

describe('Phase 6 Audio #33 Rim/Net & #34 Combat Layers', () => {
  let fake: FakeWebAudio | null = null;

  afterEach(() => {
    fake?.uninstall();
    fake = null;
  });

  it('#33 maps RimPlayKind 1:1 to swish, rim_in, rim_out, backboard, and null for airball', () => {
    expect(mapRimPlayToAudio('swish')).toBe('swish');
    expect(mapRimPlayToAudio('roll_in')).toBe('rim_in');
    expect(mapRimPlayToAudio('rattle_in')).toBe('rim_in');
    expect(mapRimPlayToAudio('back_iron_in')).toBe('rim_in');
    expect(mapRimPlayToAudio('front_iron')).toBe('rim_out');
    expect(mapRimPlayToAudio('in_and_out')).toBe('rim_out');
    expect(mapRimPlayToAudio('glass_out')).toBe('backboard');
    expect(mapRimPlayToAudio('front_iron', 'glass')).toBe('backboard');
    expect(mapRimPlayToAudio('airball')).toBeNull();
  });

  it('#33 synthesizes 4 distinct procedural signatures and deduplicates touches within 45 ms', () => {
    fake = installFakeWebAudio();
    const ctx = new AudioContext();
    const dest = ctx.createGain();

    const counts: Record<string, number> = {};
    for (const outcome of ['swish', 'rim_in', 'rim_out', 'backboard'] as const) {
      const before = (ctx as unknown as FakeAudioContext).starts.length;
      playRimNetOutcome(ctx, dest, outcome, { strength01: 0.9, bounceIndex: 0 }, () => 0.5);
      counts[outcome] = (ctx as unknown as FakeAudioContext).starts.length - before;
      expect(counts[outcome], outcome).toBeGreaterThan(0);
    }
    // swish has 2 noise sources, rim_in has 3 oscillators + 1 net, rim_out has 4 iron + 2 phone body
    expect(counts.swish).toBe(2);
    expect(counts.rim_in).toBe(4);
    expect(counts.rim_out).toBe(6);
    expect(counts.backboard).toBe(4);

    // Dedup within 45 ms on same dedupKey
    const beforeDedup = (ctx as unknown as FakeAudioContext).starts.length;
    playRimNetOutcome(ctx, dest, 'rim_out', { dedupKey: '1v1:rim' });
    const afterFirst = (ctx as unknown as FakeAudioContext).starts.length;
    expect(afterFirst).toBeGreaterThan(beforeDedup);
    playRimNetOutcome(ctx, dest, 'rim_out', { dedupKey: '1v1:rim' });
    expect((ctx as unknown as FakeAudioContext).starts.length).toBe(afterFirst);
  });

  it('#34 classifies adventure hits and plays all 5 distinct combat stacks + telegraph cue', () => {
    expect(classifyAdventureHit('hit', 10)).toBe('light');
    expect(classifyAdventureHit('hit', 24)).toBe('heavy');
    expect(classifyAdventureHit('hit', 14, true)).toBe('launch');
    expect(classifyAdventureHit('parried', 0)).toBe('parry');
    expect(classifyAdventureHit('guardBreak', 20)).toBe('guard_break');
    expect(classifyAdventureHit('dodged', 0)).toBeNull();

    fake = installFakeWebAudio();
    const ctx = new AudioContext();
    const dest = ctx.createGain();

    const kinds: CombatHitKind[] = ['light', 'heavy', 'launch', 'parry', 'guard_break'];
    const voiceCounts: Record<CombatHitKind, number> = { light: 0, heavy: 0, launch: 0, parry: 0, guard_break: 0 };
    const duckMap: Record<CombatHitKind, number> = { light: 0, heavy: 0, launch: 0, parry: 0, guard_break: 0 };

    for (const kind of kinds) {
      const before = (ctx as unknown as FakeAudioContext).starts.length;
      const { duckDb } = playCombatImpact(ctx, dest, { kind, hitStopMs: 80, gainScale: 0.9, pan: 0.25 }, () => 0.5);
      voiceCounts[kind] = (ctx as unknown as FakeAudioContext).starts.length - before;
      duckMap[kind] = duckDb;
      expect(voiceCounts[kind], kind).toBeGreaterThan(0);
    }

    expect(duckMap.light).toBe(0);
    expect(duckMap.heavy).toBeGreaterThanOrEqual(3.0);
    expect(duckMap.guard_break).toBeLessThanOrEqual(6.0);
    expect(voiceCounts.launch).toBeGreaterThan(voiceCounts.heavy);
    expect(voiceCounts.guard_break).toBeGreaterThan(voiceCounts.light);

    // 35 ms per-target dedup
    const b1 = (ctx as unknown as FakeAudioContext).starts.length;
    playCombatImpact(ctx, dest, { kind: 'heavy', targetId: 'boss-1' });
    const a1 = (ctx as unknown as FakeAudioContext).starts.length;
    expect(a1).toBeGreaterThan(b1);
    playCombatImpact(ctx, dest, { kind: 'heavy', targetId: 'boss-1' });
    expect((ctx as unknown as FakeAudioContext).starts.length).toBe(a1);

    // Telegraph release cue
    const bt = (ctx as unknown as FakeAudioContext).starts.length;
    playTelegraphReleaseCue(ctx, dest, { boss: true, gainScale: 0.8, pan: -0.4 });
    expect((ctx as unknown as FakeAudioContext).starts.length).toBe(bt + 2);
  });
});
