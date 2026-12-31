// lane/world-change, world.changeStory: the story's open ground on the REAL host. What is measured: a foe at a raised wall, with the walk
// bent and without; that stone covers both ways and never wins a fight for free; that a chapter gets clean ground; that off is off.
import { afterEach, describe, expect, it } from 'vitest';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave, type MoveInput } from '@/lib/babylon/adventure/contracts';
import { MONSTERS, type MonsterArchetype } from '@/lib/babylon/adventure/combat/monsters/defs';
import { buildStoryMap, storyWorlds, storyWorldSource } from '@/lib/babylon/adventure/world/story/storyMap';
import { groundYOf } from '@/lib/babylon/adventure/world/pieces';
import { ROAM_CHALLENGES_DATA, ROAM_ZONES } from '@/lib/babylon/adventure/roam/data';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { FreeCamera, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { familyOf, inStone, type NewStamp } from '../state';
import { mountStoryRules } from './storyRules';
import { WORLD_CHANGE_STORY, mountStoryChange } from './storyChangeOn';
import { penQuads } from '../marksPen';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { storyKeepOuts, storyOpenGround } from './storyPlace';

// the stone's texture is painted on a canvas: a no-op surface lets it build under node (as view.test.ts)
if (typeof (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas === 'undefined') {
  const ctx2d = new Proxy({}, {
    get: (_t, k) => (k === 'measureText' ? () => ({ width: 0 })
      : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop: () => undefined })
      : k === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
      : () => undefined),
    set: () => true,
  });
  (globalThis as unknown as { OffscreenCanvas: unknown }).OffscreenCanvas = class {
    width: number; height: number;
    constructor(w: number, h: number) { this.width = w; this.height = h; }
    getContext(): unknown { return ctx2d; }
  };
}

const SP = ['bolt.earth', 'bolt.fire', 'bolt.light', 'bolt.ice'];
const wall = (x: number, z: number, yaw = 0, len = 5): NewStamp => ({ k: 'wall', x, z, y: 0, r: 0.35, len, yaw, h: 1.9, src: 'earth' });
const planar = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const offs: (() => void)[] = [];
afterEach(() => { for (const f of offs.splice(0)) f(); });

/** The player on the field's grass (or anywhere), facing +z. */
function stage(o: { x?: number; z?: number; rules?: boolean; seed?: number } = {}) {
  const map = buildStoryMap(storyWorlds(false)), pos = { x: o.x ?? 9, y: 0, z: o.z ?? -270 };
  const host = new AdventureHost({ world: storyWorldSource(map), save: emptyAdventureSave(0), playerSpawn: { pos, yaw: 0 }, seed: o.seed ?? 5, loadout: { known: SP, equipped: SP } });
  const w = { chapter: false }, events: string[] = [];
  const rules = o.rules === false ? null : mountStoryRules(host, map, { chapterRunning: () => w.chapter, onEvent: (e) => events.push(`${e.kind}:${e.src}:${e.stamp?.k ?? '-'}`) });
  const drive: { fn: (i: MoveInput) => void } = { fn: () => {} };
  host.setInputSource(host.playerId, (i) => { i.move.x = 0; i.move.y = 0; i.camYaw = 0; drive.fn(i); });
  offs.push(() => { rules?.dispose(); host.dispose(); });
  // health is the stats system's (it writes the ceiling back), so a player who may not fall is topped up each step and the blows are counted
  const taken = { me: 0, foes: 0 }, keep = { on: false };
  offs.push(host.bus.on('damage', (e) => { if (e.targetId === host.playerId) taken.me += e.amount; else taken.foes += e.amount; }));
  const run = (sec: number, each?: () => boolean | void): number => { for (let k = 0; k < sec * 60; k++) { if (keep.on) host.player.stats.hp.cur = host.player.stats.hp.max; host.tick(); if (each?.()) return k / 60; } return Infinity; };
  const cast = (slot: number) => { let once = true; drive.fn = (i) => { if (once) { i.magic = true; i.magicSlot = slot; once = false; } }; };
  const foe = (kind: MonsterArchetype, x: number, z: number, id = 'foe') => host.spawnMonster(MONSTERS[kind], id, { x, y: 0, z });
  return { taken, keep, map, host, rules, events, run, cast, foe, w, drive, me: host.player };
}

describe('world.changeStory: where and when', () => {
  it('ships 1 (2026-12-30), and at 0 the mount builds nothing at all', () => {
    expect(WORLD_CHANGE_STORY).toBe(1);
    expect(FEEL_KNOB_BY_ID.get('world.changeStory')!.def).toBe(1);
    setFeelUser(true); setFeelSession(null); setFeelOverride('world.changeStory', 0);
    const engine = new NullEngine(), scene = new Scene(engine), s = stage({ rules: false });
    const meshes = scene.meshes.length;
    expect(mountStoryChange(scene, s.host, s.map, { chapterRunning: () => false })).toBeNull();
    expect(scene.meshes.length).toBe(meshes); expect(scene.metadata?.felMagicFx).toBeUndefined();
    scene.dispose(); engine.dispose(); resetFeelForTests();
  });
  it('a map with no change on it answers exactly from its pieces', () => {
    const map = buildStoryMap(storyWorlds(false)), src = storyWorldSource(map);
    for (let x = -31; x <= 31; x += 3.1) for (let z = -605; z < 40; z += 7.3) expect(src.groundY(x, z)).toBe(groundYOf(map.pieces, x, z));
    expect(src.walled!({ x: 0, y: 0, z: 0 }, { x: 9, y: 0, z: 9 })).toBe(false);
  });
  it('the open ground is World 1\'s field and arena, holds every place roaming uses there, and stays off every edge', () => {
    const map = buildStoryMap(storyWorlds(false)), open = storyOpenGround(map);
    expect(open).toHaveLength(2);
    for (const r of ROAM_ZONES.filter((z) => z.worldId === 'w1')) expect(open.some((q) => r.minX >= q.minX && r.maxX <= q.maxX && r.minZ >= q.minZ && r.maxZ <= q.maxZ), r.id).toBe(true);
    for (const q of open) for (const x of [q.minX - 2.9, q.maxX + 2.9]) for (const z of [q.minZ - 2.9, q.maxZ + 2.9]) expect(groundYOf(map.pieces, x, z)).not.toBeNull();
  });
  it('no stone on a spawn, a challenge\'s circle or a cover', () => {
    const s = stage(), f = s.rules!.field;
    for (const w of s.map.worlds.values()) for (const p of Object.values(w.spawns)) expect(f.add(wall(p.pos.x, p.pos.z)).ok).toBe(false);
    for (const c of ROAM_CHALLENGES_DATA.filter((q) => q.worldId === 'w1')) expect(f.add(wall(c.marker.x, c.marker.z)).ok).toBe(false);
    expect(storyKeepOuts(s.map).filter((k) => k.id.includes('cover'))).toHaveLength(3);
  });
  it('earth raises a wall on the field, nothing in the hub, nothing while a chapter runs; and a chapter begins on clean ground', () => {
    const s = stage(); s.cast(0); s.run(1.2);
    expect(s.rules!.field.list.map((q) => q.k)).toEqual(['wall']);
    expect(s.host.world.groundY(s.rules!.field.list[0].x, s.rules!.field.list[0].z)).toBeCloseTo(1.9, 1);
    s.w.chapter = true; s.run(0.1);
    expect(s.rules!.field.list).toHaveLength(0);
    s.cast(0); s.run(1.2); expect(s.rules!.field.list).toHaveLength(0);
    const hub = stage({ x: 4, z: 6 }); hub.cast(0); hub.run(1.2);
    expect(hub.rules!.field.list).toHaveLength(0); expect(hub.events).toEqual([]);
  });
  it('fire leaves its mark, on grass and on the old court; never a hole, not even from the air', () => {
    for (const z of [-270, -150]) {
      const s = stage({ x: 9, z }); s.cast(1); s.run(2);
      expect(s.rules!.field.list.map((q) => q.k)).toEqual(['scorch']);
      let n = 0; s.drive.fn = (i) => { n++; if (n === 1) i.jump = true; i.jumpHeld = true; if (n === 14) { i.magic = true; i.magicSlot = 1; } };
      s.run(3);
      expect(s.rules!.field.list.some((q) => familyOf(q.k) === 'land')).toBe(false);
    }
  });
});

describe('world.changeStory: foes', () => {
  it('MEASURED: with nothing bent a foe is held at a wall; with it, every walking kind is past and in reach within 5 s', () => {
    const reach = (kind: MonsterArchetype, bent: boolean): number => {
      const s = stage({ rules: true }); s.keep.on = true;
      if (!bent) s.rules!.foes.step = () => {};
      s.rules!.field.add(wall(9, -266)); s.run(0.5);
      const f = s.foe(kind, 9, -262);
      return s.run(12, () => planar(f.pos, s.me.pos) < 2.4 && !s.host.world.walled(f.pos, s.me.pos));
    };
    expect(reach('swarm', false)).toBe(Infinity);
    for (const k of ['swarm', 'skitter', 'brute'] as const) expect(reach(k, true), k).toBeLessThan(5);
  });
  it('a foe never walks through or up onto a wall, and never off the floor', () => {
    const s = stage(); s.keep.on = true;
    const fs = [0, 1, 2, 3].map((i) => s.foe(i % 2 ? 'skitter' : 'swarm', 5 + i * 2.5, -258, `f${i}`));
    for (const [x, z, y] of [[9, -266, 0], [5, -267.5, 0.9], [13, -267.5, -0.9]]) expect(s.rules!.field.add(wall(x, z, y)).ok).toBe(true);
    s.run(8, () => { for (const f of fs) { expect(f.pos.y).toBeLessThan(0.6 + 1.2 * Number(f.state !== 'ground')); expect(groundYOf(s.map.pieces, f.pos.x, f.pos.z)).not.toBeNull(); } });
    expect(Math.min(...fs.map((f) => planar(f.pos, s.me.pos)))).toBeLessThan(3);
  });
  it('stone is cover both ways: no swing lands through a wall, theirs or yours', () => {
    const hurt = (raised: boolean, swing: boolean): number => {
      const s = stage(); s.rules!.foes.step = () => {};   // the foe stays where it is, right behind the stone
      if (raised) { s.rules!.field.add(wall(9, -269)); s.run(0.5); }
      const f = s.foe('swarm', 9, -268.4); f.stats.hp.cur = f.stats.hp.max = 500; let n = 0;
      s.drive.fn = (i) => { if (swing && ++n % 30 === 0) i.attackLight = true; };
      s.keep.on = true; s.run(6, () => { f.pos.x = 9; f.pos.z = -268.4; s.me.pos.x = 9; s.me.pos.z = -269.6; });
      return swing ? s.taken.foes : s.taken.me;
    };
    expect(hurt(false, false), 'theirs').toBeGreaterThan(0); expect(hurt(false, true), 'yours').toBeGreaterThan(0);
    expect(hurt(true, false), 'theirs, walled').toBe(0); expect(hurt(true, true), 'yours, walled').toBe(0);
  });
  it('shut in on every side: the stone cracks, and they are at you in 8 s', () => {
    const s = stage(); s.keep.on = true;
    for (const [dx, dz, y] of [[0, 2.2, 0], [0, -2.2, 0], [2.2, 0, Math.PI / 2], [-2.2, 0, Math.PI / 2]]) s.rules!.field.add(wall(9 + dx, -270 + dz, y));
    s.run(0.5); const f = s.foe('swarm', 9, -262);
    expect(s.run(12, () => planar(f.pos, s.me.pos) < 2)).toBeLessThan(8);
    expect(s.rules!.foes.cracked).toBeGreaterThan(0);
  });
  it('on top of a pillar you are not out of reach for long: they bring it down', () => {
    const s = stage(); s.rules!.field.add({ k: 'pillar', x: 9, z: -270, y: 0, r: 1.3, len: 0, yaw: 0, h: 1.6, src: 'earth' }); s.run(0.6);
    expect(s.me.pos.y).toBeCloseTo(1.6, 1);
    s.foe('swarm', 9, -264); s.keep.on = true; s.run(10); expect(s.taken.me).toBeGreaterThan(0); expect(s.rules!.foes.cracked).toBe(1);
  });
  it('a foe\'s bolt breaks on stone', () => {
    const hit = (raised: boolean): number => {
      const s = stage(); s.rules!.foes.step = raised ? s.rules!.foes.step.bind(s.rules!.foes) : () => {};
      if (raised) { s.rules!.field.add({ ...wall(9, -266.5), len: 12 }); s.run(0.5); }
      const f = s.foe('caster', 9, -261); s.keep.on = true;
      s.run(5, () => { f.pos.x = 9; f.pos.z = -261; s.me.pos.x = 9; s.me.pos.z = -270; }); return s.taken.me;
    };
    expect(hit(false)).toBeGreaterThan(0); expect(hit(true)).toBe(0);
  });
  it('A SCRIPTED FIGHT: hiding behind walls all the time does not win it, and costs no less than standing', () => {
    const fight = (walls: boolean): { me: number; foes: number; up: number } => {
      let me = 0, foes = 0, up = 0;
      for (const seed of [1, 2, 3, 4]) {
        const s = stage({ seed }); s.keep.on = true;
        for (const i of [0, 1, 2]) { const f = s.foe('swarm', 6 + i * 3, -260, `f${i}`); f.stats.hp.cur = f.stats.hp.max = 4000; }
        let t = 0; s.drive.fn = (i) => { t++; s.me.stats.energy.cur = s.me.stats.energy.max; const beat = t % 300; if (beat === 100) { i.magic = true; i.magicSlot = walls ? 0 : 1; } else if ((beat < 40 || beat > 140) && t % 24 === 0) i.attackLight = true; };
        s.run(20); me += s.taken.me; foes += s.taken.foes; up += s.events.filter((e) => e.startsWith('raise')).length;
      }
      return { me, foes, up };
    };
    const open = fight(false), hid = fight(true);
    console.info(`[world-change] 80 s of fights: in the open took ${open.me.toFixed(0)}, gave ${open.foes.toFixed(0)}; behind walls took ${hid.me.toFixed(0)}, gave ${hid.foes.toFixed(0)}, ${hid.up} walls`);
    expect(hid.up).toBeGreaterThanOrEqual(4); expect(open.up).toBe(0);
    expect(hid.me).toBeGreaterThan(open.me * 0.35);           // cover helps; it does not make you safe
    expect(hid.foes).toBeLessThan(open.foes * 1.15);          // and it is no better at hurting them
  });
  it('a restless player who raises stone everywhere is never left where they cannot walk away', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const s = stage({ seed, z: seed % 2 ? -270 : -150, x: 8 }); let q = seed * 7919 + 1; const rnd = () => ((q = (q * 1664525 + 1013904223) >>> 0) / 4294967296); let yaw = 0, y = 0, wild = true;
      s.drive.fn = (i) => { s.me.stats.energy.cur = s.me.stats.energy.max; if (wild) { if (rnd() < 0.03) yaw = rnd() * 6.28; if (rnd() < 0.03) y = rnd(); } i.camYaw = yaw; i.move.y = y; i.jumpHeld = true; i.jump = rnd() < 0.02; if (wild && rnd() < 0.04) { i.magic = true; i.magicSlot = 0; } };
      s.run(20); if (groundYOf(s.map.pieces, s.me.pos.x, s.me.pos.z) === null) continue;   // they ran off the island: the story brings them back
      wild = false; y = 0.8; let ok = false;
      for (let h = 0; h < 8 && !ok; h++) { const a = { ...s.me.pos }; yaw += Math.PI / 4; ok = s.run(2.5, () => planar(a, s.me.pos) > 4) < Infinity; }
      expect(ok, `seed ${seed} at ${s.me.pos.x.toFixed(1)}, ${s.me.pos.z.toFixed(1)}; in stone ${s.rules!.field.list.some((p) => familyOf(p.k) === 'stone' && inStone(p, s.me.pos.x, s.me.pos.z))}`).toBe(true);
    }
  });
});

describe('world.changeStory: drawn', () => {
  it('on: one draw while a stone is up, none otherwise; the marks take no draw of ours and a small share of the pen; gone clean', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('world.changeStory', 1);
    const engine = new NullEngine(), scene = new Scene(engine); new FreeCamera('c', new Vector3(9, 4, -280), scene); const s = stage({ rules: false });
    const c = mountStoryChange(scene, s.host, s.map, { chapterRunning: () => s.w.chapter })!;
    const mine = () => scene.meshes.filter((m) => m.name.startsWith('__change') && m.isEnabled()).length;
    scene.render(); expect(mine()).toBe(0); expect(c.stats().draws).toBe(0);
    s.cast(1); s.run(2); scene.render(); expect(c.field.list.map((q) => q.k)).toEqual(['scorch']); expect(mine()).toBe(0);
    s.cast(0); s.run(1.2); scene.render(); expect(mine()).toBe(1); expect(c.stats().draws).toBe(1); expect(c.stats().tris).toBeLessThan(1200);
    expect(c.camBoxes().length).toBeGreaterThan(3);
    s.run(21); scene.render(); expect(mine()).toBe(0);
    expect(penQuads(true)).toBeLessThan(704 * 0.2); expect(penQuads(false)).toBeLessThan(1600 * 0.2);
    c.dispose(); expect(scene.meshes.filter((m) => m.name.startsWith('__change'))).toHaveLength(0);
    expect(s.host.world.walled({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 1 })).toBe(false);
    resetFeelForTests(); scene.dispose(); engine.dispose();
  });
});
