// lane/world-change, world.changeReact on the Coast as the game mounts it (zoneChangeOn), in the real host: a light spell wakes a lamp, a lit lamp
// gives energy, no stone rises under one; and with the switch at 0 there is no lamp at all.
// the view paints DynamicTextures, which reach for OffscreenCanvas — a no-op 2D surface lets it build under node.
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
import { afterEach, describe, expect, it } from 'vitest';
import { NullEngine, Scene } from '@babylonjs/core';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave, type MoveInput } from '@/lib/babylon/adventure/contracts';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { changeUi } from '@/lib/adventure/change/ui';
import { buildCoastWorld } from './zoneWorld';
import { mountZoneView } from './zoneView';
import { ZoneStreamer, pieceAt, surfaceY, zonePieces } from './zoneLayout';
import { coastField, lentLoadout, mountCoastChange } from './zoneChangeOn';
import { LAMP, coastLamps, type OldLamps } from './zoneLamps';

afterEach(() => resetFeelForTests());
function mount(react: number, breaks: number, x: number, z: number) {
  resetFeelForTests(); setFeelUser(true); setFeelSession(null); setFeelOverride('world.breaks', breaks); setFeelOverride('world.changeReact', react);
  const scene = new Scene(new NullEngine()), view = mountZoneView(scene, { streamOn: true, oneFar: true, rich: true }), s = new ZoneStreamer({ full: 1, lod: 2, keep: 1 }), [i, j] = pieceAt(x, z);
  s.step(i, j); view.stream(s.tiers, zonePieces().map((p) => p.key)); view.near(i, j);
  const field = coastField(false), spawn = { pos: { x, y: surfaceY(x, z), z }, yaw: 0 };
  const host = new AdventureHost({ world: buildCoastWorld({ spawn, clear: (a, b) => field.clear(a, b) }).source, save: emptyAdventureSave(0), playerSpawn: spawn, loadout: lentLoadout() });
  const ch = mountCoastChange(scene, host, { field, ground: view.ground, dressing: view.dressing, juice: null }); let cast = -1;
  host.setInputSource(host.playerId, (inp: MoveInput) => { inp.move.x = 0; inp.move.y = 0; inp.camYaw = 0; ch.keep(inp); ch.give(inp); if (cast >= 0) { inp.magic = true; inp.magicSlot = cast; cast = -1; } });
  return { scene, host, ch, field, lamps: scene.metadata.felCoastChange.lamps as OldLamps | null, cast: (n: number) => { cast = n; }, run: (sec: number) => { for (let k = 0; k < sec * 60; k++) { host.tick(); ch.frame(1 / 60); } }, end: () => { ch.dispose(); view.dispose(); host.dispose(); scene.dispose(); } };
}
const L = coastLamps()[0];

describe('world.changeReact on the Coast', () => {
  it('at 0: no lamp, no mesh, nothing solid where one would stand', () => {
    const g = mount(0, 1, L.x, L.z - 6); expect(g.lamps).toBeNull(); expect(g.scene.getMeshByName('__change_lamps')).toBeNull(); expect(g.host.world.groundY(L.x, L.z)).toBeCloseTo(L.y, 3); g.end();
  });
  it('at 1, with or without world.breaks: it is there and solid, says what helps, a light spell wakes it, and it gives energy to one who stands by', () => {
    for (const breaks of [1, 0]) {
      const g = mount(1, breaks, L.x, L.z - 6); expect(g.host.world.groundY(L.x, L.z)).toBeCloseTo(L.y + LAMP.h, 2); g.run(0.2); expect(changeUi.getSnapshot().note).toMatch(/Light wakes it/);
      g.cast(2); g.run(1.5); expect(g.lamps!.lit.size, 'fire does not').toBe(0);
      g.cast(3); g.run(1.5); expect(g.lamps!.lit.has(L.id)).toBe(true); expect(changeUi.getSnapshot().note).toMatch(/1 of 5/);
      const e = g.host.player.stats.energy; g.host.player.pos.x = L.x + 3; g.host.player.pos.z = L.z; g.run(0.1); e.cur = 0; g.run(2); const by = e.cur;
      g.host.player.pos.z = L.z - 14; g.run(0.1); e.cur = 0; g.run(2); expect(by - e.cur).toBeGreaterThan(LAMP.perSec * 1.5); expect(g.host.errors).toEqual([]); g.end();
      expect(g.scene.getMeshByName('__change_lamps')).toBeNull();
    }
  });
  it('no stone comes up under a lamp', () => { const g = mount(1, 1, L.x, L.z - 3); g.cast(1); g.run(1); expect(g.field.list.filter((s) => ['wall', 'ramp', 'pillar'].includes(s.k))).toHaveLength(0); g.end(); });
});
