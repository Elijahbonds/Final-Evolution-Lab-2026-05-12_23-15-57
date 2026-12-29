// lane/world-change, slice 4: things that break, burn and grow back, on the real Coast in the real host.
import { afterEach, describe, expect, it } from 'vitest';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave, type MoveInput } from '@/lib/babylon/adventure/contracts';
import { buildCoastWorld } from '@/lib/adventure/coast/zoneWorld';
import { coastKeepOuts, coastPlace } from '@/lib/adventure/coast/zoneChange';
import { RUIN_AT, RUIN_R, coastCrates, coastThings, inRing, propId } from '@/lib/adventure/coast/zoneBreaks';
import { COAST_EVENT_SPOTS, COAST_STORY_ANCHORS } from '@/lib/adventure/coast/coastGround';
import { ZONE_CREATURES } from '@/lib/adventure/coast/zoneCreatures';
import { dropGroundChange, setGroundChange, surfaceY, terrainY, zoneProps, type GroundChange } from '@/lib/adventure/coast/zoneLayout';
import { ALL_SPOTS, HOUSES } from '@/lib/adventure/coast/zoneTown';
import { BURNT_SEC, BURN_SEC, Breaks, FALL_SEC, fallOf, type Thing } from './breaks';
import { ChangeField } from './state';
import { ChangeCaster } from './cast';

let undo: (() => void) | null = null;
afterEach(() => { undo?.(); undo = null; });
function coast(x: number, z: number, yaw: number) {
  const field = new ChangeField(coastKeepOuts()), b = new Breaks(coastThings());
  const solid: GroundChange = { land: (a, c, y) => field.land(a, c, y), over: (a, c, y) => Math.max(field.over(a, c, y), b.topAt(a, c) ?? -Infinity), raisedAt: (a, c, p) => field.raisedAt(a, c, p) || b.topAt(a, c, p) !== null };
  setGroundChange(solid);
  const spawn = { pos: { x, y: surfaceY(x, z), z }, yaw }, SP = ['bolt.fire', 'bolt.earth'];
  const host = new AdventureHost({ world: buildCoastWorld({ spawn }).source, save: emptyAdventureSave(0), playerSpawn: spawn, loadout: { known: SP, equipped: SP } });
  const place = coastPlace({ gone: (p) => !b.whole(propId(p)), stops: (a, y, c) => b.stops(a, y, c) });
  const caster = new ChangeCaster({ field, place, mine: () => true, actorOf: (id) => host.world.actors.get(id), bolts: host.magic.bolts, bus: host.bus, shapeOf: (id) => host.magic.spells.get(id)?.shape, strike: (s, a, c, f) => b.hit(s, a, c, f, host.tSec).length > 0 });
  undo = () => { dropGroundChange(solid); host.dispose(); };
  const pad = { y: 0, yaw, cast: -1, heavy: false, jump: false };
  host.setInputSource(host.playerId, (i: MoveInput) => { i.move.x = 0; i.move.y = pad.y; i.camYaw = pad.yaw; i.jump = pad.jump; i.jumpHeld = true; i.magic = pad.cast >= 0; i.magicSlot = pad.cast >= 0 ? pad.cast : null; i.attackHeavy = pad.heavy; pad.cast = -1; pad.heavy = pad.jump = false; caster.press(i, host.player); });
  host.onTick(() => { field.step(host.tSec); b.step(host.tSec); caster.step(host.player); });
  return { host, b, field, pad, me: host.player, run: (sec: number, each?: () => void) => { for (let k = 0; k < sec * 60; k++) { host.tick(); each?.(); } } };
}

describe('what stands on the Coast', () => {
  it('no home, person, game or animal is in the list, and nothing new stands in their way', () => {
    const t = coastThings(); expect(t.length).toBeGreaterThan(60);
    for (const q of t) {
      expect(HOUSES.some((h) => q.x > h.minX && q.x < h.maxX && q.z > h.minZ && q.z < h.maxZ), q.id).toBe(false);
      if (q.half) for (const s of ALL_SPOTS) expect(Math.hypot(q.x - s.at[0], q.z - s.at[1]), `${q.id} ${s.id}`).toBeGreaterThan(s.radius);
      if (q.half) for (const s of [...COAST_EVENT_SPOTS, ...COAST_STORY_ANCHORS]) expect(Math.hypot(q.x - s.at[0], q.z - s.at[1]), `${q.id} ${s.id}`).toBeGreaterThan(s.r + 0.5);
      if (q.kind === 'ruin') for (const c of ZONE_CREATURES) expect(Math.hypot(q.x - c.home[0], q.z - c.home[1]), c.id).toBeGreaterThan(c.wanderR);
    }
    expect(coastCrates().length).toBeGreaterThanOrEqual(9);
  });
  it('the ring keeps you out, at a run and at a jump, until a slam opens it', () => {
    const yaw = -Math.PI / 2, inside = (m: { pos: { x: number; y: number; z: number } }) => inRing(m.pos.x, m.pos.z) && m.pos.y < terrainY(m.pos.x, m.pos.z) + 1;
    let g = coast(RUIN_AT[0] + RUIN_R + 2.6, RUIN_AT[1], yaw), hop = 0, got = false;
    g.pad.y = 1; g.run(6, () => { if (++hop % 50 === 0) g.pad.jump = true; got ||= inside(g.me); }); expect(got).toBe(false);   // over the roof at most
    undo!();
    g = coast(RUIN_AT[0] + RUIN_R + 2.6, RUIN_AT[1], yaw);
    g.pad.y = 1; g.run(2); expect(Math.hypot(g.me.pos.x - RUIN_AT[0], g.me.pos.z - RUIN_AT[1])).toBeGreaterThan(RUIN_R);
    g.pad.y = 0; g.run(0.5); g.pad.heavy = true; g.run(1.2);
    expect(g.b.whole('ruinroof')).toBe(false); expect(g.b.things.filter((t) => t.kind === 'ruin' && g.b.whole(t.id))).toHaveLength(0);   // all of it
    g.pad.y = 0.6; g.run(2, () => { got ||= inside(g.me); }); expect(got).toBe(true);
  });
  it('standing on its roof, a slam drops you in; nothing lives under it', () => {
    const g = coast(RUIN_AT[0], RUIN_AT[1], 0), roof = surfaceY(...RUIN_AT); expect(g.me.pos.y).toBeGreaterThan(terrainY(...RUIN_AT) + 2.5);
    expect(g.me.pos.y).toBeCloseTo(roof, 5); g.pad.heavy = true; g.run(2);
    expect(inRing(g.me.pos.x, g.me.pos.z)).toBe(true); expect(g.me.pos.y).toBeLessThan(terrainY(g.me.pos.x, g.me.pos.z) + 0.3);
    expect(ZONE_CREATURES.every((c) => Math.hypot(c.home[0] - RUIN_AT[0], c.home[1] - RUIN_AT[1]) > c.wanderR + RUIN_R)).toBe(true);
  });
  it('a slam beside a rock shatters it, and the crater is no longer kept off it', () => {
    const r = zoneProps().find((p) => p.model.startsWith('rock') && terrainY(p.x + 2, p.z) > 0.2)!, g = coast(r.x + 2, r.z, 0);
    g.pad.heavy = true; g.run(1.2);
    expect(g.b.whole(propId(r))).toBe(false); expect(g.field.list.some((s) => s.k === 'crater')).toBe(true);
  });
  it('a fire bolt stops at a palm and fells it away from you', () => {
    const p = zoneProps().find((q) => q.model === 'palmTall' && q.x > 90 && !zoneProps().some((o) => o !== q && Math.hypot(o.x - q.x, o.z - q.z) < 7))!;
    const g = coast(p.x - 6, p.z, Math.PI / 2); g.pad.cast = 0; g.run(1.5);
    const f = g.b.fates.get(propId(p))!; expect(f).toBeTruthy(); expect(Math.abs(f.yaw - Math.PI / 2)).toBeLessThan(0.7);
    expect(fallOf(0)).toBe(0); expect(fallOf(FALL_SEC + 1)).toBeCloseTo(Math.PI / 2 - 0.06, 2);
  });
});

describe('fire in the brush', () => {
  const bush = (id: string, x: number): Thing => ({ id, kind: 'bush', x, y: 0, z: 0, r: 1, h: 1, half: 0 });
  it('burns, passes to the next bush close by and no further, and all of it grows back', () => {
    const said: string[] = [], b = new Breaks([bush('a', 0), bush('b', 4), bush('c', 20)], (w, t) => said.push(`${w}:${t.id}`));
    expect(b.hit('fire', 0, 0, 0.5, 0).map((t) => t.id)).toEqual(['a']); expect(b.whole('a')).toBe(true); expect(b.burning('a')).toBe(true);
    for (let t = 0; t < 10; t += 0.1) b.step(t);
    expect([b.whole('a'), b.whole('b'), b.whole('c')]).toEqual([false, false, true]); expect(b.grownOf('a', 10)).toBe(0);
    b.step(BURN_SEC * 3 + BURNT_SEC); expect(b.fates.size).toBe(0); expect(said.filter((s) => s.startsWith('grown')).length).toBe(2);
  });
  it('light and ice leave a bush alone; a slam does not break a bush, and a bolt breaks no stone', () => {
    const b = new Breaks([bush('a', 0), { ...bush('r', 0), kind: 'rock' }]);
    for (const s of ['light', 'ice', 'slam', 'water'] as const) b.hit(s, 0, 0, 0.5, 0);
    expect(b.whole('a')).toBe(true); expect(b.burning('a')).toBe(false);
  });
});
