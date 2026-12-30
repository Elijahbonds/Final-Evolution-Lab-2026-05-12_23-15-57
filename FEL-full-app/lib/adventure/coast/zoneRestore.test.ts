// lane/world-change, slice 5: the grey hollows as the Coast mounts them (zoneChangeOn), in the real host: a light spell in each, the land's
// colour back to the last vertex, the save told once, and all of it still there after a reload.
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
import { Mesh, NullEngine, Scene, VertexBuffer } from '@babylonjs/core';
import { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { emptyAdventureSave, type MoveInput } from '@/lib/babylon/adventure/contracts';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { changeUi } from '@/lib/adventure/change/ui';
import { buildCoastWorld } from './zoneWorld';
import { mountZoneView } from './zoneView';
import { ZoneStreamer, pieceAt, surfaceY, terrainY, zonePieces } from './zoneLayout';
import { coastField, lentLoadout, mountCoastChange, worldRestoreOn } from './zoneChangeOn';
import { WORLD_RESTORE, hollows, readColour, withColour } from './zoneGrey';

afterEach(() => resetFeelForTests());
const turn = (on: number) => { resetFeelForTests(); setFeelUser(true); setFeelSession(null); setFeelOverride('world.change', 1); setFeelOverride('world.breaks', 1); setFeelOverride('world.restore', on); };

function mount(x: number, z: number, save = emptyAdventureSave(0)) {
  const scene = new Scene(new NullEngine()), view = mountZoneView(scene, { streamOn: true, oneFar: true, rich: true }), s = new ZoneStreamer({ full: 1, lod: 2, keep: 1 });
  const [i, j] = pieceAt(x, z); s.step(i, j); view.stream(s.tiers, zonePieces().map((p) => p.key)); view.near(i, j);
  const colours = () => new Map((scene.meshes as Mesh[]).filter((m) => m.name.startsWith('coast_t_')).map((m) => [m.name, Array.from(m.getVerticesData(VertexBuffer.ColorKind)!)]));
  const plain = colours();
  const field = coastField(false), spawn = { pos: { x, y: surfaceY(x, z), z }, yaw: 0 };
  const host = new AdventureHost({ world: buildCoastWorld({ spawn, clear: (a, b) => field.clear(a, b) }).source, save, playerSpawn: spawn, loadout: lentLoadout() });
  const back: string[] = []; let doc = save;
  const ch = mountCoastChange(scene, host, { field, ground: view.ground, dressing: view.dressing, juice: null, colour: { mask: readColour(save), back: (h, done, of) => { back.push(`${h.id} ${done}/${of}`); doc = withColour(doc, h.bit)!; } } });
  let cast = -1;
  host.setInputSource(host.playerId, (inp: MoveInput) => { inp.move.x = 0; inp.move.y = 0; ch.keep(inp); ch.give(inp); if (cast >= 0) { inp.magic = true; inp.magicSlot = cast; cast = -1; } });
  const run = (sec: number, each?: () => void) => { for (let k = 0; k < sec * 60; k++) { host.tick(); ch.frame(1 / 60); each?.(); } };
  return { scene, plain, colours, ch, host, back, run, light: () => { cast = 3; }, fire: () => { cast = 2; }, save: () => doc, end: () => { ch.dispose(); view.dispose(); host.dispose(); scene.dispose(); } };
}
/** How many of the land's vertices are not their own colour. */
const off = (a: Map<string, number[]>, b: Map<string, number[]>): number => { let n = 0; for (const [k, v] of a) { const w = b.get(k)!; for (let i = 0; i < v.length; i += 4) if (Math.abs(v[i] - w[i]) + Math.abs(v[i + 1] - w[i + 1]) + Math.abs(v[i + 2] - w[i + 2]) > 1e-4) n++; } return n; };

describe('world.restore on the Coast', () => {
  it('ships on (the owner\'s yes, 2026-12-29), needs world.change, and off means no land is painted and light does what it did', () => {
    expect(WORLD_RESTORE).toBe(1); turn(1); expect(worldRestoreOn()).toBe(true); setFeelOverride('world.change', 0); expect(worldRestoreOn()).toBe(false);
    turn(0); const h = hollows()[0], g = mount(h.x, h.z);
    expect(off(g.plain, g.colours())).toBe(0); g.light(); g.run(2); expect(g.back).toEqual([]); expect(g.ch.field.list.some((s) => s.k === 'bloom')).toBe(true); g.end();
  });

  it('in each hollow: grey at first, told once what helps, one light spell, every colour back to the last vertex, kept for good', () => {
    turn(1); let save = emptyAdventureSave(0);
    hollows().forEach((h, n) => {
      const at: [number, number] = [h.x + 1, h.z + 1], g = mount(at[0], at[1], save);
      const grey = off(g.plain, g.colours()); expect(grey, h.id).toBeGreaterThan(200);
      g.run(0.2); expect(changeUi.getSnapshot().note).toContain('Try Bloom');
      const ms: number[] = [];
      g.light(); g.run(1.2); g.run(3.6, () => { const t = performance.now(); g.ch.frame(1 / 60); ms.push(performance.now() - t); });
      expect(g.back).toEqual([`${h.id} ${n + 1}/3`]); expect(changeUi.getSnapshot().note).toContain(`${n + 1} of 3`);
      g.light(); g.run(5); expect(g.back).toHaveLength(1);   // once
      const left = off(g.plain, g.colours()); save = g.save(); g.end();
      ms.sort((a, b) => a - b); console.log(`repaint ${h.id}: worst ${ms.at(-1)!.toFixed(1)} ms, p95 ${ms[Math.floor(ms.length * 0.95)].toFixed(1)} ms; grey vertices ${grey}`);
      // the hollows not yet woken may be in the same pieces: only theirs may still be off
      const again = mount(at[0], at[1], save), rest = off(again.plain, again.colours()); again.run(0.5); expect(again.back).toEqual([]); again.end();
      expect(left, `${h.id}: nothing left behind`).toBe(rest);
    });
    expect(readColour(save)).toBe(7);
    const done = mount(hollows()[2].x, hollows()[2].z, save); expect(off(done.plain, done.colours())).toBe(0); done.end();
  }, 30000);

  it('fire wakes nothing, and a bush the grey has taken cannot burn or stop a spell', () => {
    turn(1); const h = hollows()[2], g = mount(h.x, h.z);
    const b = g.ch.breaks!.breaks, bush = b.things.find((t) => t.kind === 'bush' && Math.hypot(t.x - h.x, t.z - h.z) < 8)!;
    expect(b.stops(bush.x, terrainY(bush.x, bush.z) + 0.5, bush.z)).toBe(false); expect(b.hit('fire', bush.x, bush.z, 0.5, 0)).toHaveLength(0);
    g.fire(); g.run(2); expect(g.back).toEqual([]);
    g.light(); g.run(6); expect(g.back).toHaveLength(1); expect(b.hit('fire', bush.x, bush.z, 0.5, 99).map((t) => t.id)).toContain(bush.id); g.end();
  });
});
