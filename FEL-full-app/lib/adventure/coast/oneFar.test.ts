// lane/world-change: the far ground in one mesh is the same ground: the same triangles, heights and colours, one draw, on a walk through the zone.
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
import { Mesh, NullEngine, Scene, VertexBuffer } from '@babylonjs/core';
import { mountZoneView } from './zoneView';
import { ZoneStreamer, zonePieces } from './zoneLayout';

/** Every ground triangle on screen, as text: corners and colours. */
function shown(scene: Scene): { tris: string[]; draws: number } {
  const tris: string[] = []; let draws = 0;
  for (const m of scene.meshes as Mesh[]) {
    if (!m.name.startsWith('coast_t_') || !m.isEnabled() || !m.isVisible) continue;
    draws++;
    const p = m.getVerticesData(VertexBuffer.PositionKind)!, c = m.getVerticesData(VertexBuffer.ColorKind)!, n = m.getVerticesData(VertexBuffer.NormalKind)!, u = m.getVerticesData(VertexBuffer.UVKind)!, I = m.getIndices()!;
    const v = (i: number) => [p[i * 3] + m.position.x, p[i * 3 + 1], p[i * 3 + 2] + m.position.z, n[i * 3], n[i * 3 + 1], c[i * 4], c[i * 4 + 1], c[i * 4 + 2], u[i * 2], u[i * 2 + 1]].map((q) => q.toFixed(3)).join();
    for (let k = 0; k < I.length; k += 3) tris.push(`${v(I[k])}|${v(I[k + 1])}|${v(I[k + 2])}`);
  }
  return { tris: tris.sort(), draws };
}
describe('coast far ground, one mesh', () => {
  it('draws exactly what the pieces drew where no piece is held fine from further off, and fewer draws everywhere', () => {
    const run = (oneFar: boolean) => {
      const scene = new Scene(new NullEngine()), view = mountZoneView(scene, { streamOn: true, oneFar }), s = new ZoneStreamer({ full: 1, lod: 2, keep: 1 });
      s.step(5, 3); view.stream(s.tiers, zonePieces().map((p) => p.key)); view.near(5, 3);
      const out = [shown(scene)];
      for (const [i, j] of [[4, 3], [3, 2], [2, 3]]) { const ch = s.step(i, j); if (ch.length) view.stream(s.tiers, ch); view.near(i, j); out.push(shown(scene)); }
      view.dispose(); scene.dispose(); return out;
    };
    const a = run(false), b = run(true);
    expect(b[0].tris).toEqual(a[0].tris);
    a.forEach((q, k) => { expect(b[k].draws).toBeLessThan(q.draws - 5); expect(b[k].draws).toBeLessThanOrEqual(10); expect(b[k].tris.length).toBeLessThanOrEqual(q.tris.length); });
  });
});
