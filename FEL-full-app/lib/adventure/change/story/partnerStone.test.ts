// lane/world-change, world.changeStory: your partner and raised stone, and your own wide spells and raised stone, on the real host.
import { afterEach, describe, expect, it } from 'vitest';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave, type SpellDef } from '@/lib/babylon/adventure/contracts';
import { MONSTERS } from '@/lib/babylon/adventure/combat/monsters/defs';
import { STARTER_SPELLS } from '@/lib/babylon/adventure/magic/spells';
import { partnerFromPick } from '@/lib/babylon/adventure/story/party';
import { buildStoryMap, storyWorlds, storyWorldSource } from '@/lib/babylon/adventure/world/story/storyMap';
import type { NewStamp } from '../state';
import { mountStoryRules } from './storyRules';

const wall = (x: number, z: number, yaw = 0, len = 5): NewStamp => ({ k: 'wall', x, z, y: 0, r: 0.35, len, yaw, h: 1.9, src: 'earth' });
const planar = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const ends: (() => void)[] = []; afterEach(() => { for (const f of ends.splice(0)) f(); });

function stage(spells: string[] = []) {
  const map = buildStoryMap(storyWorlds(false)), save = emptyAdventureSave(0); save.partner = partnerFromPick({ kind: 'creature', speciesId: 'strideraptor' });
  const host = new AdventureHost({ world: storyWorldSource(map), save, playerSpawn: { pos: { x: 9, y: 0, z: -270 }, yaw: 0 }, partnerSpawn: { pos: { x: 9, y: 0, z: -261 }, yaw: Math.PI }, seed: 5, loadout: { known: spells, equipped: spells } });
  const rules = mountStoryRules(host, map, { chapterRunning: () => false }), pad = { slot: -1 }, dealt = { n: 0 };
  host.setInputSource(host.playerId, (i) => { i.move.x = 0; i.move.y = 0; i.camYaw = 0; i.magic = pad.slot >= 0; i.magicSlot = pad.slot >= 0 ? pad.slot : null; pad.slot = -1; host.player.stats.energy.cur = host.player.stats.energy.max; });
  ends.push(host.bus.on('damage', (e) => { if (e.sourceId === host.playerId) dealt.n += e.amount; }), () => { rules.dispose(); host.dispose(); });
  const run = (sec: number, each?: () => boolean): number => { for (let k = 0; k < sec * 60; k++) { host.tick(); if (each?.()) return k / 60; } return Infinity; };
  return { host, rules, pad, run, dealt, mate: host.partnerActor!, me: host.player };
}

describe('your partner and raised stone', () => {
  it('MEASURED: with nothing bent it waits behind the wall; now it is back beside you within 5 s, and never cracks a stone', () => {
    const back = (bent: boolean): number => {
      const s = stage(); if (!bent) s.rules.foes.partner = () => {};
      s.rules.field.add(wall(9, -265.5, 0, 8)); s.run(0.4); s.mate.pos.x = 9; s.mate.pos.z = -262; const t = s.run(8, () => planar(s.mate.pos, s.me.pos) < 3.6);
      expect(s.rules.foes.cracked).toBe(0); return t;
    };
    expect(back(false)).toBe(Infinity); expect(back(true)).toBeLessThan(5);
  });
  it('with no way round it waits, and it comes when the stone goes', () => {
    const s = stage(); for (const [dx, dz, y] of [[0, 2.4, 0], [0, -2.4, 0], [2.4, 0, Math.PI / 2], [-2.4, 0, Math.PI / 2]]) s.rules.field.add(wall(9 + dx, -270 + dz, y));
    s.run(0.4); s.mate.pos.x = 9; s.mate.pos.z = -262;
    expect(s.run(10, () => planar(s.mate.pos, s.me.pos) < 2)).toBe(Infinity); expect(s.rules.foes.cracked).toBe(0);
    expect(s.run(16, () => planar(s.mate.pos, s.me.pos) < 3.6)).toBeLessThan(16); expect(s.host.errors).toEqual([]);
  });
  it('no stone up: its walk is not touched, tick for tick', () => {
    const track = (bent: boolean) => { const s = stage(), out: number[] = []; if (!bent) s.rules.foes.partner = () => {}; s.run(4, () => { out.push(s.mate.pos.x, s.mate.pos.z); return false; }); return out; };
    expect(track(true)).toEqual(track(false));
  });
});

describe('your own wide spells and raised stone', () => {
  const wide = STARTER_SPELLS.filter((q: SpellDef) => (q.shape === 'cone' || q.shape === 'nova') && q.power > 0);
  it('a cone and a ring stop at a wall, and land without one', () => {
    expect(wide.length).toBeGreaterThan(0); let tried = 0;
    for (const sp of wide) {
      const hit = (raised: boolean): number => {
        const s = stage([sp.id]); if (raised) { s.rules.field.add(wall(9, -268.6)); s.run(0.4); }
        s.mate.pos.x = -10; s.mate.pos.z = -300; s.me.fusion.tier = 3; const f = s.host.spawnMonster(MONSTERS.swarm, 'foe', { x: 9, y: 0, z: -267.4 }); f.stats.hp.cur = f.stats.hp.max = 5000;
        const hold = () => { f.pos.x = 9; f.pos.z = -267.4; s.me.pos.x = 9; s.me.pos.z = -270; s.me.stunSec = 0; s.me.stats.hp.cur = s.me.stats.hp.max; return false; };
        s.pad.slot = 0; s.run(1.5, hold); return s.dealt.n;
      };
      const open = hit(false); if (open === 0) continue;   // it asks for something this stage has not got
      tried++; expect(hit(true), sp.id).toBe(0);
    }
    expect(tried).toBeGreaterThan(0);
  });
});
