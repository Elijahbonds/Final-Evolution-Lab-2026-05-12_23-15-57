// lane/world-change, slice 2: what the drawing costs, and that it gives the land back.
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
import { describe, expect, it } from 'vitest';
import { NullEngine, Scene, StandardMaterial } from '@babylonjs/core';
import { ChangeField, LIFE } from './state';
import { mountChangeView } from './view';

function rig() {
  const scene = new Scene(new NullEngine()), field = new ChangeField(), cuts: number[] = [];
  const view = mountChangeView(scene, field, { material: new StandardMaterial('land', scene), uvM: 64, cornerY: () => 1, trueY: () => 1, color: (_y, _x, _z, o) => { o.r = o.g = o.b = 1; }, open: () => true, rev: () => 0, cut: (q) => { cuts.push(q.length); } });
  const all = (t: number) => {
    field.step(t);
    for (let i = 0; i < 24; i++) for (const k of ['crater', 'pillar', 'floe', 'bloom', 'scorch'] as const) field.add({ k, x: i * 7, z: { crater: 0, pillar: 12, floe: 24, bloom: 36, scorch: 48 }[k], y: 1, r: 2.2, len: k === 'floe' ? 11 : 0, yaw: 0, h: 0.6, src: 'slam' });
  };
  return { scene, field, view, cuts, all };
}
describe('the drawing of a change', () => {
  it('costs nothing with nothing changed, and four draws and 16,000 triangles at the very most', () => {
    const r = rig(); r.view.sync(1 / 60);
    expect(r.view.stats()).toEqual({ quads: 0, draws: 0, tris: 0 });
    expect(r.scene.meshes.filter((m) => m.isEnabled() && m.getTotalVertices() > 0)).toHaveLength(0);
    r.all(0); r.field.step(1); r.view.sync(1 / 60);
    const s = r.view.stats(); expect(s.draws).toBe(4); expect(s.tris).toBeLessThan(16000);
    expect(r.scene.meshes.filter((m) => m.isEnabled()).length).toBe(4);
    for (const m of r.scene.meshes) expect(m.name.startsWith('__'), `${m.name} would cast a shadow`).toBe(true);
    r.scene.dispose();
  });
  it('gives the land back when everything has mended, and when the place closes', () => {
    const r = rig(); r.all(0); r.view.sync(1 / 60); expect(r.cuts.at(-1)).toBeGreaterThan(20);
    r.field.step(Math.max(...Object.values(LIFE).map((l) => l[0])) + 1); r.view.sync(1 / 60); r.view.sync(1);
    expect(r.cuts.at(-1)).toBe(0); expect(r.view.stats().draws).toBe(0);
    r.all(1000); r.view.sync(1 / 60); const n = r.scene.meshes.length; r.view.dispose(); expect(r.cuts.at(-1)).toBe(0); expect(n).toBeGreaterThan(0); expect(r.scene.meshes.length).toBe(0);
    r.scene.dispose();
  });
});
