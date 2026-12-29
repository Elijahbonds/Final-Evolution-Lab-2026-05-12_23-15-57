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
import { describe, expect, it, vi } from 'vitest';
import { FreeCamera, Mesh, NullEngine, Scene, Vector3, VertexBuffer } from '@babylonjs/core';
import { mountZoneView } from './zoneView';
import { PIECE_M, ZONE_MIN_X, ZONE_MIN_Z, ZoneStreamer, terrainY, zonePieces } from './zoneLayout';

const onSeam = (v: number, min: number): boolean => Math.abs((v - min) / PIECE_M - Math.round((v - min) / PIECE_M)) < 1e-6;
/** Every ground triangle on screen, as text: corners and colours. `inner`: only those with no corner on a piece's edge. */
function shown(scene: Scene, inner = false): { tris: string[]; draws: number } {
  const tris: string[] = []; let draws = 0;
  for (const m of scene.meshes as Mesh[]) {
    if (!m.name.startsWith('coast_t_') || !m.isEnabled() || !m.isVisible) continue;
    draws++;
    const fine = m.name.startsWith('coast_t_f_');
    const p = m.getVerticesData(VertexBuffer.PositionKind)!, c = m.getVerticesData(VertexBuffer.ColorKind)!, n = m.getVerticesData(VertexBuffer.NormalKind)!, u = m.getVerticesData(VertexBuffer.UVKind)!, I = m.getIndices()!;
    const v = (i: number) => [p[i * 3] + m.position.x, p[i * 3 + 1], p[i * 3 + 2] + m.position.z, n[i * 3], n[i * 3 + 1], c[i * 4], c[i * 4 + 1], c[i * 4 + 2], u[i * 2], u[i * 2 + 1]].map((q) => q.toFixed(3)).join();
    const edge = (i: number) => onSeam(p[i * 3] + m.position.x, ZONE_MIN_X) || onSeam(p[i * 3 + 2] + m.position.z, ZONE_MIN_Z);
    for (let k = 0; k < I.length; k += 3) if (!(inner && fine && (edge(I[k]) || edge(I[k + 1]) || edge(I[k + 2])))) tris.push(`${v(I[k])}|${v(I[k + 1])}|${v(I[k + 2])}`);
  }
  return { tris: tris.sort(), draws };
}
/** Every height drawn at each point of a piece's edge, by every mesh on screen that has it (far ground read along its 8 m line). */
function seams(scene: Scene): { crack: number; low: number } {
  const at = new Map<string, number[]>();
  const add = (x: number, z: number, y: number) => { const k = `${x},${z}`, l = at.get(k); if (l) l.push(y); else at.set(k, [y]); };
  const roughAt = new Set<string>();
  for (const m of scene.meshes as Mesh[]) {
    if (!m.name.startsWith('coast_t_') || !m.isEnabled() || !m.isVisible) continue;
    const p = m.getVerticesData(VertexBuffer.PositionKind)!, I = m.getIndices()!, far = m.name === 'coast_t_far';
    const P = (i: number) => [Math.round(p[i * 3] + m.position.x), p[i * 3 + 1], Math.round(p[i * 3 + 2] + m.position.z)] as const;
    for (let k = 0; k < I.length; k += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
      const A = P(I[k + a]), B = P(I[k + b]), alongZ = A[0] === B[0] && onSeam(A[0], ZONE_MIN_X), alongX = A[2] === B[2] && onSeam(A[2], ZONE_MIN_Z);
      if (!alongZ && !alongX) continue;
      const n = far ? 4 : 1;
      for (let q = 0; q <= n; q++) { const u = q / n, x = A[0] + (B[0] - A[0]) * u, z = A[2] + (B[2] - A[2]) * u; add(x, z, A[1] + (B[1] - A[1]) * u); if (far) roughAt.add(`${x},${z}`); }
    }
  }
  let crack = 0, low = 0;
  for (const [k, ys] of at) { crack = Math.max(crack, Math.max(...ys) - Math.min(...ys)); if (!roughAt.has(k)) { const [x, z] = k.split(',').map(Number); for (const y of ys) low = Math.max(low, Math.abs(terrainY(x, z) - y)); } }
  return { crack, low };
}
describe('coast far ground, one mesh', () => {
  const walk = (oneFar: boolean, steps: [number, number][], look: (scene: Scene) => void) => {
    const scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 40, 0), scene);
    const view = mountZoneView(scene, { streamOn: true, oneFar }), s = new ZoneStreamer({ full: 1, lod: 2, keep: 1 });
    steps.forEach(([i, j], n) => { const ch = s.step(i, j); view.stream(s.tiers, n ? ch : zonePieces().map((p) => p.key)); view.near(i, j); for (let f = 0; f < 12; f++) { view.frame(0, 0, 0.02); scene.render(); } look(scene); });
    view.dispose(); scene.dispose();
  };
  const PATH: [number, number][] = [[5, 3], [4, 3], [3, 3], [3, 4], [2, 4], [1, 5], [2, 4], [3, 3], [4, 2]];

  it('draws exactly what the pieces drew, seams apart, and fewer draws everywhere', () => {
    const a: ReturnType<typeof shown>[] = [], b: ReturnType<typeof shown>[] = [];
    walk(false, [[5, 3]], (sc) => a.push(shown(sc, true))); walk(true, [[5, 3]], (sc) => b.push(shown(sc, true)));
    expect(b[0].tris).toEqual(a[0].tris);
    const da: number[] = [], db: number[] = [];
    walk(false, PATH, (sc) => da.push(shown(sc).draws)); walk(true, PATH, (sc) => db.push(shown(sc).draws));
    da.forEach((n, k) => { expect(db[k]).toBeLessThan(n - 5); expect(db[k]).toBeLessThanOrEqual(10); });
  });

  it('a piece given new heights has its bounds put back (the film found the islands gone: the camera had dropped them)', () => {
    // in a browser the rebuilt bounds sit about the world's origin, because the piece's matrix is frozen; the null engine does not show that,
    // so this holds the order of the two calls
    const said: string[] = [], set = Mesh.prototype.setVerticesData, put = Mesh.prototype.refreshBoundingInfo;
    const a = vi.spyOn(Mesh.prototype, 'setVerticesData').mockImplementation(function (this: Mesh, ...q) { if (q[0] === VertexBuffer.PositionKind && this.isWorldMatrixFrozen) said.push(`set ${this.name}`); return set.apply(this, q); });
    const b = vi.spyOn(Mesh.prototype, 'refreshBoundingInfo').mockImplementation(function (this: Mesh, ...q) { said.push(`put ${this.name}`); return put.apply(this, q); });
    try { walk(true, PATH, () => {}); } finally { a.mockRestore(); b.mockRestore(); }
    const sets = said.map((q, k) => [q, k] as const).filter(([q]) => q.startsWith('set ')); expect(sets.length).toBeGreaterThan(5);
    for (const [q, k] of sets) expect(said[k + 1]).toBe(q.replace('set', 'put'));
  });

  it('no crack at any seam, there and back again; between two fine pieces the seam is the true ground (Reef Rock was drawn 1.1 m low)', () => {
    let was = 0; walk(false, PATH, (sc) => { was = Math.max(was, seams(sc).low); }); expect(was).toBeGreaterThan(1);   // the fault, as it was
    walk(true, PATH, (sc) => { const q = seams(sc); expect(q.crack).toBeLessThan(1e-3); expect(q.low).toBeLessThan(1e-3); });
  });
});
