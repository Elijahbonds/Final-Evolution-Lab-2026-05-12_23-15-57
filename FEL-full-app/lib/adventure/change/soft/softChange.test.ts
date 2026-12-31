// lane/world-change, world.changeSoft: soft marks where people live, on the REAL city and Venice ground. Ships 0.
import { afterEach, describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave } from '@/lib/babylon/adventure/contracts';
import type { WorldSource } from '@/lib/babylon/adventure/host/hostWorld';
import { flat } from '@/lib/babylon/adventure/world/pieces';
import { buildHubWorld, v1Spots } from '@/lib/adventure/venice/hubWorld';
import { hubSolids } from '@/lib/adventure/venice/hubSolids';
import { wrapCityWorld } from '@/lib/adventure/city/cityWorld';
import { withRoomWorld } from '@/lib/adventure/city/interior/cityRooms';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { LIFE, familyOf } from '../state';
import { STAMP_KINDS } from '../table';
import { WORLD_CHANGE_SOFT, mountSoftChange, worldChangeSoftOn } from './softChangeOn';
import { softPlace } from './softPlace';

const SP = ['bolt.earth', 'bolt.fire', 'bolt.light', 'bolt.ice'], ALL = ['fire', 'water', 'earth', 'wind', 'lightning', 'ice', 'light', 'shadow'].map((e) => `bolt.${e}`);
const on = (over: Record<string, number>) => { setFeelUser(true); setFeelSession(null); for (const [k, v] of Object.entries(over)) expect(setFeelOverride(k, v), k).not.toBeNull(); };
const ends: (() => void)[] = [];
afterEach(() => { for (const f of ends.splice(0)) f(); resetFeelForTests(); });
const venice = () => { const w = buildHubWorld(); w.pieces.push(...hubSolids(v1Spots(), true)); return w; };
const city = () => withRoomWorld(wrapCityWorld(venice()));

function stage(source: WorldSource, x: number, z: number, loadout = SP, tier = 'desktop') {
  const engine = new NullEngine(), scene = new Scene(engine); new FreeCamera('c', new Vector3(x, 4, z - 6), scene); (scene.metadata ??= {}).felTier = tier;
  const host = new AdventureHost({ world: source, save: emptyAdventureSave(0), playerSpawn: { pos: { x, y: 0, z }, yaw: 0 }, seed: 3, solidAir: true, loadout: { known: loadout, equipped: loadout.slice(0, 4) } });
  const pad = { slot: -1, y: 0, yaw: 0 };
  host.setInputSource(host.playerId, (i) => { i.move.x = 0; i.move.y = pad.y; i.camYaw = pad.yaw; i.magic = pad.slot >= 0; i.magicSlot = pad.slot >= 0 ? pad.slot : null; pad.slot = -1; host.player.stats.energy.cur = host.player.stats.energy.max; });
  ends.push(() => { host.dispose(); scene.dispose(); engine.dispose(); });
  const soft = mountSoftChange(scene, host, source, 'city');
  return { scene, host, pad, soft, run: (s: number) => { for (let k = 0; k < s * 60; k++) host.tick(); } };
}

describe('world.changeSoft', () => {
  it('ships 2, phones too (2026-12-30); asks for world.showMoves too; and a phone is asked for by name (2), its draws being full', () => {
    expect(WORLD_CHANGE_SOFT).toBe(2); expect(FEEL_KNOB_BY_ID.get('world.changeSoft')!.def).toBe(2);
    on({ 'world.changeSoft': 0 });
    expect(worldChangeSoftOn(false)).toBe(false);
    on({ 'world.changeSoft': 1, 'world.showMoves': 0 }); expect(worldChangeSoftOn(false)).toBe(false);
    on({ 'world.showMoves': 1 }); expect([worldChangeSoftOn(false), worldChangeSoftOn(true)]).toEqual([true, false]);
    on({ 'world.changeSoft': 2 }); expect(worldChangeSoftOn(true)).toBe(true);
    on({ 'fx.magicOne': 0 }); expect(worldChangeSoftOn(false)).toBe(false);
  });
  it('at 0 nothing is built and the bolt flies level as before', () => {
    on({ 'world.changeSoft': 0 });
    const s = stage(venice().source, 21, -40); expect(s.soft).toBeNull(); expect(s.scene.metadata.felMagicFx).toBeUndefined();
    s.pad.slot = 1; s.run(0.6); expect(s.host.magic.bolts.shots.some((b) => b.active && b.vy === 0)).toBe(true);
  });
  it('each spell leaves its soft mark on the street, no mesh of ours, and it is gone inside its minute', () => {
    on({ 'world.changeSoft': 1, 'world.showMoves': 1 });
    const c = city(), want: Record<string, string> = { 'bolt.earth': 'chalk', 'bolt.fire': 'chalk', 'bolt.light': 'bloom', 'bolt.ice': 'glaze', 'bolt.water': 'puddle' };
    for (const [id, k] of Object.entries(want)) {
      const s = stage(c.source, 627, 40, [id, id, id, id]), n = s.scene.meshes.length;
      s.pad.slot = 0; s.run(1.5); s.scene.render();
      expect(s.soft!.field.list.map((q) => q.k), id).toEqual([k]);
      expect(s.scene.meshes.filter((m) => m.name.startsWith('__change'))).toHaveLength(0); expect(s.scene.meshes.length - n).toBeLessThanOrEqual(2);
      s.run(LIFE[k as 'bloom'][1] + 1); expect(s.soft!.field.list, id).toHaveLength(0);
    }
  });
  it('a player who casts everything all over the city and Venice: only soft kinds, only on open level street, and the ground never moves', () => {
    on({ 'world.changeSoft': 1, 'world.showMoves': 1 });
    let seen = 0;
    for (const [src, spots] of [[city().source, [[627, 50], [500, 60], [700, 20], [560, 120], [820, 40]]], [venice().source, [[21, -40], [10, 0], [-10, 20], [30, 30]]]] as [WorldSource, [number, number][]][]) {
      for (const [x, z] of spots) {
        if (src.groundY(x, z) !== 0) continue;
        const s = stage(src, x, z, ALL), place = softPlace(src, { indoors: () => false }); let q = Math.abs(x * 31 + z) + 1; const rnd = () => ((q = (q * 1664525 + 1013904223) >>> 0) / 4294967296);
        for (let k = 0; k < 18; k++) {
          s.pad.yaw = rnd() * 6.28; s.pad.y = rnd(); s.host.loadout.equipped[0] = ALL[k % ALL.length]; s.pad.slot = 0; s.run(1);
          for (const m of s.soft!.field.list) {
            seen++; expect(['land', 'stone']).not.toContain(familyOf(m.k)); expect(LIFE[m.k][1]).toBeGreaterThan(0); expect(m.k).not.toBe('scorch');
            expect(place.deckAt(m.x, m.z), `${m.k} at ${m.x.toFixed(1)}, ${m.z.toFixed(1)}`).toBe(false); expect(src.groundY(m.x, m.z)).toBeCloseTo(0, 1);
          }
        }
        expect(s.host.errors).toEqual([]);
      }
    }
    expect(seen).toBeGreaterThan(40);
  });
  it('inside a room nothing is marked, and a mark outside is gone when you go in', () => {
    on({ 'world.changeSoft': 1, 'world.showMoves': 1 });
    const c = city(), s = stage(c.source, 627, 40); s.pad.slot = 2; s.run(1.5); expect(s.soft!.field.list).toHaveLength(1);
    c.rooms.set([flat('room', 600, 660, 0, 90, 0)]); s.run(0.1); expect(s.soft!.field.list).toHaveLength(0);
    s.pad.slot = 2; s.run(1.5); expect(s.soft!.field.list).toHaveLength(0);
  });
  it('every kind that lives where people live is a flat one', () => { for (const k of STAMP_KINDS) if (LIFE[k][1] > 0 && k !== 'floe') expect(familyOf(k), k).toBe('mark'); });
});
