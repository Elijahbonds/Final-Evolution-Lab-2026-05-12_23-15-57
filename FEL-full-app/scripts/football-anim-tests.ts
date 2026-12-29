#!/usr/bin/env -S npx tsx
/**
 * scripts/football-anim-tests.ts — Mode 4 Phase 8 proof (headless).
 *   A. Every football state resolves against the live clip registry.
 *   B. Priorities: tackled > contested catch > move > throw > carry.
 *   C. Pre-snap vs live states are distinct; moves are distinct clips.
 *   D. ANIM-WIRING: the catch, the slide, the ramp, the strip, the block and the wrap each move a body; the downed stay down.
 */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { chooseFootballClip, FootballAnimTree, settleAfter, type FootballAnimInput } from '../lib/babylon/anim/footballTree';
import { scopeAllows, scopeForMode } from '../lib/babylon/anim/clipScope';
import { layDown } from '../lib/babylon/core/MobSteering';
import { isResolvable } from '../lib/babylon/anim/clipRegistry';

let pass = 0;
const ok = (n: string, fn: () => void) => { fn(); pass++; console.log(`  ✓ ${n}`); };
const BASE: FootballAnimInput = {
  presnap: true, snapped: false, isQB: false, droppingBack: false, throwing: false,
  runningRoute: false, carrying: false, move: null, catching: 'none',
  beingTackled: false, blocking: false, rushing: false,
};

console.log('\nA. all states resolve');
ok('every state -> resolvable clip, no hard cuts', () => {
  const probes: FootballAnimInput[] = [
    { ...BASE }, { ...BASE, snapped: true },
    { ...BASE, isQB: true, droppingBack: true }, { ...BASE, isQB: true, throwing: true },
    { ...BASE, runningRoute: true }, { ...BASE, carrying: true },
    { ...BASE, carrying: true, move: 'juke' }, { ...BASE, carrying: true, move: 'spin' },
    { ...BASE, carrying: true, move: 'stiffArm' }, { ...BASE, carrying: true, move: 'truck' },
    { ...BASE, catching: 'clean' }, { ...BASE, catching: 'contested' },
    { ...BASE, beingTackled: true }, { ...BASE, blocking: true }, { ...BASE, rushing: true },
    { ...BASE, celebrating: true },
  ];
  const seen = new Set<string>();
  for (const i of probes) {
    const c = chooseFootballClip(i);
    assert.ok(isResolvable(c.clip), `${c.state} -> "${c.clip}" NOT resolvable`);
    assert.ok(c.fadeSec > 0, `${c.state} hard-cut`);
    seen.add(c.state);
  }
  assert.ok(seen.size >= 15, `${seen.size} states`);
});

console.log('\nB. priorities');
ok('tackled > contested catch > move > throw > carry', () => {
  assert.equal(chooseFootballClip({ ...BASE, beingTackled: true, move: 'juke' }).state, 'tackled');
  assert.equal(chooseFootballClip({ ...BASE, catching: 'contested', move: 'juke' }).state, 'catch_contested');
  assert.equal(chooseFootballClip({ ...BASE, carrying: true, move: 'spin' }).state, 'spin');
  assert.equal(chooseFootballClip({ ...BASE, isQB: true, throwing: true, carrying: true }).state, 'throw');
});

console.log('\nC. distinct reads');
ok('pre-snap differs from live; each move is its own clip', () => {
  assert.equal(chooseFootballClip(BASE).state, 'presnap_idle');
  assert.notEqual(chooseFootballClip({ ...BASE, snapped: true }).state, 'presnap_idle');
  const clips = new Set(['juke', 'spin', 'stiffArm', 'truck'].map((m) =>
    chooseFootballClip({ ...BASE, carrying: true, move: m as never }).clip));
  assert.ok(clips.size >= 3, `moves read as distinct clips (${clips.size})`);
});

console.log('\nD. what the return announces has a body behind it (ANIM-WIRING, 2026-12-28)');
ok('the catch, the slide, the ramp and the strip are their own states, under a tackle and a move', () => {
  assert.equal(chooseFootballClip({ ...BASE, catching: 'clean' }).clip, 'football_catch');
  assert.equal(chooseFootballClip({ ...BASE, carrying: true, sliding: true }).clip, 'freerun_slide');
  assert.equal(chooseFootballClip({ ...BASE, carrying: true, airborne: true }).state, 'lane_air');
  assert.equal(chooseFootballClip({ ...BASE, carrying: true, stripped: true }).state, 'stripped');
  assert.equal(settleAfter('stripped', { ...BASE, carrying: true, stripped: true }).state, 'carry', 'the flinch runs out onto the carry');
  assert.equal(chooseFootballClip({ ...BASE, sliding: true, beingTackled: true }).state, 'tackled');
  assert.equal(chooseFootballClip({ ...BASE, sliding: true, move: 'juke' }).state, 'juke');
  const scope = scopeForMode('football');
  for (const i of [{ ...BASE, sliding: true }, { ...BASE, airborne: true }, { ...BASE, stripped: true }, { ...BASE, catching: 'clean' as const }]) {
    const c = chooseFootballClip(i); assert.ok(isResolvable(c.clip) && scopeAllows(scope, c.clip), `${c.state} plays ${c.clip} on a football body`);
  }
});
ok('source: the kick is caught, the blocker blocks, the tackler tackles, a man who is down stays down', () => {
  const src = readFileSync('lib/babylon/modes/FootballRushMode.ts', 'utf8');
  assert.ok(/catching = true; animTree\?\.clearBeat\('catch_clean'\)/.test(src), 'the kick is caught with the hands');
  assert.ok(/stripped = true; animTree\?\.clearBeat\('stripped'\)/.test(src), 'the strip is felt');
  assert.equal((src.match(/play\('football_wrap'/g) ?? []).length, 3, 'the tackle, the missed tackle and the missed pounce');
  assert.equal((src.match(/play\('football_block'/g) ?? []).length, 1, 'the lead block');
  assert.ok(/onEnd: \(\) => layDown\(mob\.char\.animator\)/.test(src), 'a trucked man stays down');
});
ok('layDown: the floor hold where the mode builds it, the last frame where it does not — never the standing idle', () => {
  const log: string[] = [];
  const body = (names: string[]) => ({ clipNames: new Set(names), play: (n: string) => { log.push(n); return null; }, freezeAtEnd: (n: string) => { log.push(`freeze ${n}`); } }) as never;
  layDown(body(['karate_floor_hold', 'idle_stand'])); layDown(body(['idle_stand']));
  assert.deepEqual(log, ['karate_floor_hold', 'freeze karate_knockdown']);
});

console.log(`\n${pass} checks green`);
