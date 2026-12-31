// lane/world-change, world.changeReact: changes that act on each other, and the dark that hides you in the story. Ships 0.
import { afterEach, describe, expect, it } from 'vitest';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave } from '@/lib/babylon/adventure/contracts';
import { MONSTERS } from '@/lib/babylon/adventure/combat/monsters/defs';
import { buildStoryMap, storyWorlds, storyWorldSource } from '@/lib/babylon/adventure/world/story/storyMap';
import { coastThings } from '@/lib/adventure/coast/zoneBreaks';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { BURNT_SEC, Breaks } from './breaks';
import { REACT, hiddenIn, react } from './react';
import { WORLD_CHANGE_REACT, worldChangeReactOn } from './reactOn';
import { ChangeField, familyOf, type NewStamp } from './state';
import { mountStoryRules } from './story/storyRules';
import { SOURCES, STAMP_KINDS } from './table';

const mark = (k: NewStamp['k'], x: number, z: number, r = 2): NewStamp => ({ k, x, z, y: 0, r, len: 0, yaw: 0, h: k === 'crater' ? 0.4 : k === 'pillar' ? 1.6 : 0, src: 'fire' });
const kinds = (f: ChangeField) => f.list.map((s) => s.k).sort();
const ends: (() => void)[] = []; afterEach(() => { for (const f of ends.splice(0)) f(); });

describe('world.changeReact', () => {
  it('ships 1 (2026-12-30)', () => { expect(WORLD_CHANGE_REACT).toBe(1); expect(FEEL_KNOB_BY_ID.get('world.changeReact')!.def).toBe(1); expect(worldChangeReactOn()).toBe(true); });
  it('water puts out scorch, fire dries a puddle, wind sweeps loose marks, and only close by', () => {
    const f = new ChangeField(); for (const [k, x] of [['scorch', 0], ['scorch', 30], ['puddle', 60], ['glaze', 90], ['chalk', 91], ['bloom', 92]] as const) f.add(mark(k, x, 0));
    expect(react(f, 'water', 1, 0, ['puddle']).gone).toBe(1); expect(kinds(f)).toEqual(['bloom', 'chalk', 'glaze', 'puddle', 'scorch']);
    expect(react(f, 'fire', 60, 1, ['scorch']).gone).toBe(1); expect(react(f, 'wind', 91, 1, ['sweep']).gone).toBe(2); expect(kinds(f)).toEqual(['bloom', 'scorch']);
    expect(react(f, 'water', 31, 0, []).gone).toBe(0);   // where the blow leaves nothing it takes nothing
  });
  it('no blow of any kind ever takes a hole, a stone or ice this way: no floor moves under anybody', () => {
    for (const src of SOURCES) { const f = new ChangeField(); for (const k of STAMP_KINDS) f.add({ ...mark(k, 0, 0), len: k === 'wall' || k === 'ramp' ? 4 : 0 }); const n = f.list.filter((s) => familyOf(s.k) !== 'mark').length; react(f, src, 0, 0, ['puddle']); expect(f.list.filter((s) => familyOf(s.k) !== 'mark').length, src).toBe(n); }
  });
  it('lightning runs through puddles that touch, once each, and no further', () => {
    const f = new ChangeField(); for (const x of [0, 3.8, 7.6, 20]) f.add(mark('puddle', x, 0, 1.7));
    expect(react(f, 'lightning', 0.5, 0, ['scorch']).reached.map((q) => q.x)).toEqual([0, 3.8, 7.6]);
    expect(react(f, 'lightning', 13, 0, ['scorch']).reached).toEqual([]); expect(react(f, 'fire', 0, 0, []).reached).toEqual([]);
  });
  it('water saves a burning bush, and the fire goes no further', () => {
    const b = new Breaks(coastThings()), bush = b.things.find((t) => t.kind === 'bush' && b.things.some((o) => o !== t && o.kind === 'bush' && Math.hypot(o.x - t.x, o.z - t.z) < 7))!;
    b.hit('fire', bush.x, bush.z, 0.5, 0); expect(b.burning(bush.id)).toBe(true);
    expect(b.douse(bush.x + 1, bush.z, REACT.waterM)).toBeGreaterThan(0); for (let t = 0; t < 20; t += 0.1) b.step(t);
    expect(b.whole(bush.id)).toBe(true); expect(b.fires).toHaveLength(0); expect(b.fates.size).toBe(0); expect(BURNT_SEC).toBeGreaterThan(20);
  });
});

describe('the dark, in the story', () => {
  function stage(on: boolean) {
    const map = buildStoryMap(storyWorlds(false)), host = new AdventureHost({ world: storyWorldSource(map), save: emptyAdventureSave(0), playerSpawn: { pos: { x: 9, y: 0, z: -270 }, yaw: 0 }, seed: 5 });
    const rules = mountStoryRules(host, map, { chapterRunning: () => false, react: on }), taken = { n: 0 };
    ends.push(host.bus.on('damage', (e) => { if (e.targetId === host.playerId) taken.n += e.amount; }), () => { rules.dispose(); host.dispose(); });
    return { host, rules, taken, me: host.player, run: (sec: number) => { for (let k = 0; k < sec * 60; k++) { host.player.stats.hp.cur = host.player.stats.hp.max; host.tick(); } } };
  }
  const near = (s: ReturnType<typeof stage>, id: string) => { const f = s.host.world.actors.get(id)!; return Math.hypot(f.pos.x - s.me.pos.x, f.pos.z - s.me.pos.z); };
  it('hides you from a foe 5 m off or more, not from one beside you', () => {
    const f = new ChangeField(); f.add(mark('dim', 0, 0, 2.6)); expect(hiddenIn(f, { x: 0.5, z: 0 }, { x: 8, z: 0 })).toBe(true); expect(hiddenIn(f, { x: 0.5, z: 0 }, { x: 4, z: 0 })).toBe(false); expect(hiddenIn(f, { x: 4, z: 0 }, { x: 12, z: 0 })).toBe(false);
  });
  it('MEASURED: a runner and a thrower leave you alone while you stand in it, and come when it is gone; with the switch off they never stop', () => {
    const play = (on: boolean) => {
      const s = stage(on); s.rules.field.add(mark('dim', 9, -270, 2.6)); s.host.spawnMonster(MONSTERS.swarm, 'run', { x: 9, y: 0, z: -258 }); s.host.spawnMonster(MONSTERS.caster, 'throw', { x: 5, y: 0, z: -260 });
      s.run(9); const dark = { d: near(s, 'run'), hurt: s.taken.n }; s.run(12); expect(s.host.errors).toEqual([]); return { dark, later: s.taken.n };
    };
    const on = play(true), off = play(false);
    expect(on.dark.d).toBeGreaterThan(REACT.dimSeenM); expect(on.dark.hurt).toBe(0); expect(on.later).toBeGreaterThan(0); expect(off.dark.hurt).toBeGreaterThan(0);
  });
});
