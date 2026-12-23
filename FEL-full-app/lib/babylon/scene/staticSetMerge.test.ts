import { afterEach, describe, expect, it } from 'vitest';
import { Color3, FreeCamera, HemisphericLight, Matrix, Mesh, MeshBuilder, MultiMaterial, NullEngine, PBRMaterial, Quaternion, Scene, Vector3, VertexBuffer } from '@babylonjs/core';
import { bakeInto, copiesOwner, definesDiffer, groupKey, lookKey, mountStaticSet, whyNotStill, SET_PREFIX, type Baked } from './staticSetMerge';
import { THIN_HIDE_MASK } from './thinLodBatch';

let engine: NullEngine | null = null;
function world(): Scene { engine = new NullEngine(); const s = new Scene(engine); new FreeCamera('c', new Vector3(0, 2, -20), s); new HemisphericLight('l', Vector3.Up(), s); return s; }
afterEach(() => { engine?.dispose(); engine = null; });
const paint = (s: Scene, name: string, hex: string): PBRMaterial => { const m = new PBRMaterial(name, s); m.albedoColor = Color3.FromHexString(hex); m.metallic = 0; m.roughness = 0.8; return m; };
const box = (s: Scene, name: string, m: PBRMaterial, x = 0): Mesh => { const b = MeshBuilder.CreateBox(name, { size: 1 }, s); b.position.x = x; b.material = m; b.isPickable = false; b.computeWorldMatrix(true); return b; };
const baked = (m: Mesh): Baked => { const o: Baked = { data: {}, indices: [], vertices: 0 }; bakeInto(m, o); return o; };

describe('staticSetMerge (football-perf)', () => {
  it('bakes a plain mesh where it stands, its normals turned with it', () => {
    const s = world(), m = box(s, 'b', paint(s, 'm', '#ff0000'), 5);
    m.scaling.set(2, 1, 1); m.rotation.y = 0.7; m.computeWorldMatrix(true);
    const o = baked(m), src = m.getVerticesData(VertexBuffer.PositionKind)!, w = m.getWorldMatrix();
    for (let i = 0; i < m.getTotalVertices(); i++) {
      const want = Vector3.TransformCoordinates(Vector3.FromArray(src, i * 3), w);
      expect(Vector3.Distance(want, Vector3.FromArray(o.data.position, i * 3))).toBeLessThan(1e-5);
    }
    const n = m.getVerticesData(VertexBuffer.NormalKind)!, it = Matrix.Transpose(Matrix.Invert(w));
    for (let i = 0; i < m.getTotalVertices(); i++) {
      const want = Vector3.TransformNormal(Vector3.FromArray(n, i * 3), it).normalize();
      expect(Vector3.Distance(want, Vector3.FromArray(o.data.normal, i * 3))).toBeLessThan(1e-5);
    }
  });

  it('bakes every thin copy, its own light as the vertex colour, and turns the faces only where the mesh itself is mirrored', () => {
    const s = world(), m = box(s, 'kit', paint(s, 'm', '#00ff00'));
    const buf = new Float32Array(32);
    Matrix.Translation(3, 0, 0).copyToArray(buf, 0);
    Matrix.Compose(new Vector3(-1, 1, 1), Quaternion.Identity(), new Vector3(-3, 0, 0)).copyToArray(buf, 16);   // a mirrored COPY: Babylon does not turn its faces
    m.thinInstanceSetBuffer('matrix', buf, 16, true);
    m.thinInstanceSetBuffer('color', new Float32Array([0.5, 0.5, 0.5, 1, 1, 1, 1, 1]), 4, true);
    const o = baked(m), n = m.getTotalVertices(), idx = Array.from(m.getIndices()!);
    expect(o.vertices).toBe(n * 2);
    expect(o.data.color.slice(0, 4)).toEqual([0.5, 0.5, 0.5, 1]);
    expect(o.data.color.slice(n * 4, n * 4 + 4)).toEqual([1, 1, 1, 1]);
    expect(o.indices.slice(0, idx.length)).toEqual(idx);
    expect(o.indices.slice(idx.length)).toEqual(idx.map((i) => i + n));
    const p = box(s, 'mirror', m.material as PBRMaterial); p.scaling.x = -1; p.computeWorldMatrix(true);
    expect(baked(p).indices.slice(0, 3)).toEqual([idx[0], idx[2], idx[1]]);
  });

  it('two materials of one look share a draw, two looks do not', () => {
    const s = world();
    expect(lookKey(paint(s, 'grey', '#777777'))).toBe(lookKey(paint(s, 'grey 2', '#777777')));
    expect(lookKey(paint(s, 'a', '#777777'))).not.toBe(lookKey(paint(s, 'b', '#787878')));
    const unlit = paint(s, 'c', '#777777'); unlit.unlit = true;
    expect(lookKey(unlit)).not.toBe(lookKey(paint(s, 'd', '#777777')));
  });

  it('leaves alone what it does not model', () => {
    const s = world(), m = paint(s, 'm', '#777777');
    expect(whyNotStill(box(s, 'ok', m))).toBe('');
    const glass = paint(s, 'g', '#777777'); glass.alpha = 0.4;
    expect(whyNotStill(box(s, 'glass', glass))).toBe('see-through');
    const flood = box(s, 'f', m); flood.billboardMode = Mesh.BILLBOARDMODE_ALL; expect(whyNotStill(flood)).toBe('follows the camera');
    const off = box(s, 'o', m); off.setEnabled(false); expect(whyNotStill(off)).toBe('not shown');
    const ink = box(s, 'i', m); ink.renderOutline = true; expect(whyNotStill(ink)).toBe('its own pass');
    const hook = box(s, 'h', m); hook.onBeforeRenderObservable.add(() => {}); expect(whyNotStill(hook)).toBe('a draw hook');
    const live = box(s, 't', m); live.thinInstanceSetBuffer('matrix', new Float32Array(16), 16, false); expect(whyNotStill(live)).toBe('moving copies');
    expect(whyNotStill(box(s, '__batch', m))).toBe('a batch already');
  });

  it('what the renderer decides per mesh keeps pieces apart', () => {
    const s = world(), m = paint(s, 'm', '#777777'), a = box(s, 'a', m), b = box(s, 'b', m);
    expect(groupKey(a)).toBe(groupKey(b));
    b.receiveShadows = true; expect(groupKey(a)).not.toBe(groupKey(b));
  });

  it('only how a copy reaches the shader may differ', () => {
    expect(definesDiffer('#define PBR true\n#define INSTANCES\n#define THIN_INSTANCES\n#define INSTANCESCOLOR', '#define PBR true\n#define VERTEXCOLOR')).toBe('');
    expect(definesDiffer('#define PBR true\n#define SHADOW0 true', '#define PBR true')).toBe('-#define SHADOW0 true');
  });

  it('draws the pieces in one mesh, and puts them back the frame one changes', async () => {
    const s = world(), grey = paint(s, 'g', '#777777'), grey2 = paint(s, 'g2', '#777777'), red = paint(s, 'r', '#ff0000');
    const ms = [box(s, 'a', grey, -2), box(s, 'b', grey2), box(s, 'c', red, 2)];
    const h = mountStaticSet(s, 'test', () => ms);
    expect(h.add()).toBe(3); expect(h.add()).toBe(0);
    for (let i = 0; i < 100 && !h.stats().on; i++) { s.render(); await new Promise((r) => setTimeout(r, 20)); }   // the shader sources load lazily
    s.render();
    const st = h.stats(); expect([st.batches, st.on, st.pieces, st.looks]).toEqual([1, 1, 3, 2]);
    expect(ms.every((m) => m.layerMask === THIN_HIDE_MASK)).toBe(true);
    const active = () => { const a = s.getActiveMeshes(); return a.data.slice(0, a.length).map((m) => m.name); };
    expect(active()).toEqual([`${SET_PREFIX}test_0`]);
    ms[1].visibility = 0.25; s.render();   // the occluder fade's reach
    expect(active().sort()).toEqual(['a', 'b', 'c']);
    ms[1].visibility = 1; s.render(); expect(active()).toEqual([`${SET_PREFIX}test_0`]);
    h.hold(true); s.render(); expect(active().length).toBe(3); h.hold(false); s.render();
    ms[0].dispose(); s.render(); expect(active().sort()).toEqual(['b', 'c']);
    h.dispose(); expect(s.meshes.some((m) => m.name.startsWith(SET_PREFIX))).toBe(false);
    expect(ms[2].layerMask).toBe(0x0fffffff);
  });

  it('a piece that turns out to draw differently is left out, and the rest still merge', async () => {
    const s = world(), grey = paint(s, 'g', '#777777'), red = paint(s, 'r', '#ff0000');
    const ms = [box(s, 'a', grey, -2), box(s, 'b', grey), box(s, 'c', red, 2)];
    const h = mountStaticSet(s, 'test', () => ms);
    h.add(); ms[2].applyFog = false; s.fogMode = Scene.FOGMODE_LINEAR;   // fog reaches the merged mesh, not this piece
    for (let i = 0; i < 100 && !h.stats().on; i++) { s.render(); await new Promise((r) => setTimeout(r, 20)); }
    s.render();
    const st = h.stats(); expect([st.batches, st.on, st.pieces]).toEqual([1, 1, 2]);
    expect(st.left.join()).toContain('c: defines differ');
    const a = s.getActiveMeshes(); expect(a.data.slice(0, a.length).map((m) => m.name).sort()).toEqual([`${SET_PREFIX}test_1`, 'c']);
    h.dispose();
  });
});

describe('field-perf: two masters on one geometry (a kit model placed plain and tinted)', () => {
  it('each is baked at the places it really draws at (the last upload\'s), and one with more copies than those keeps drawing, with its owner', async () => {
    const eng = new NullEngine(), s = new Scene(eng); new FreeCamera('c', new Vector3(0, 0, -5), s);
    const at = (...xs: number[]): Float32Array => new Float32Array(xs.flatMap((x) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1]));
    const pair = (n: string, tintedAt: number[], plainAt: number[]): Mesh[] => {
      const plain = MeshBuilder.CreateBox(`plain${n}`, {}, s), tinted = plain.clone(`tinted${n}`);
      plain.material = new PBRMaterial('m', s); tinted.material = new PBRMaterial('t', s); (tinted.material as PBRMaterial).metallic = 0.5;
      tinted.thinInstanceSetBuffer('matrix', at(...tintedAt), 16, true); plain.thinInstanceSetBuffer('matrix', at(...plainAt), 16, true);
      return [plain, tinted];
    };
    const [plain, tinted] = pair('A', [90], [3, 5]), more = pair('B', [90, 91], [7]);
    expect(copiesOwner(tinted)).toBe(plain); expect(copiesOwner(plain)).toBeNull();
    for (const m of s.meshes) m.alwaysSelectAsActiveMesh = true;
    const h = mountStaticSet(s, 't', () => [tinted, plain, ...more], { painterOrder: true }); expect(h.add()).toBe(2);
    for (let i = 0; i < 60 && !h.stats().on; i++) { s.render(); await new Promise((r) => setTimeout(r, 5)); }
    s.render(); const a = s.getActiveMeshes(), names = a.data.slice(0, a.length).map((m) => m.name);
    expect(names.filter((n) => n.startsWith(SET_PREFIX)).length).toBe(1); expect(names).toEqual(expect.arrayContaining(['plainB', 'tintedB'])); expect(names.length).toBe(3);
    const one = a.data.find((m) => m.name.startsWith(SET_PREFIX)) as Mesh, xs = one.getVerticesData('position')!.filter((_, i) => i % 3 === 0);
    expect(Math.max(...xs)).toBeCloseTo(5.5); expect(xs.length).toBe(24 * 3);   // two plain copies, and the tinted one where the first plain one stands
    expect((one.material as MultiMaterial).subMaterials.map((m) => m!.name)).toEqual(['m', 't']);   // the tinted copy lies over the plain one, as it was
    h.dispose(); eng.dispose();
  });
});

describe('field-perf: flat paints that differ only in colour are one draw (opts.tint)', () => {
  it('keeps the first paint, holds the others as a ratio in the vertices, and lets go when a paint changes', async () => {
    const s = world(), a = box(s, 'vs_red', paint(s, 'r', '#b3382c'), -2), b = box(s, 'vs_blue', paint(s, 'b', '#2f6db3'), 0), c = box(s, 'vs_rough', paint(s, 'c', '#d9a21f'), 2), d = box(s, 'other', paint(s, 'd', '#3f8a5a'), 4);
    (c.material as PBRMaterial).roughness = 0.3;
    for (const m of s.meshes) m.alwaysSelectAsActiveMesh = true;
    const h = mountStaticSet(s, 't', () => [a, b, c, d], { painterOrder: true, tint: (m) => m.name.startsWith('vs_') }); expect(h.add()).toBe(4);
    expect(h.stats().looks).toBe(3);   // red and blue are one; the rougher one and the one not asked for are their own
    for (let i = 0; i < 60 && !h.stats().on; i++) { s.render(); await new Promise((r) => setTimeout(r, 5)); }
    expect(h.stats().on).toBe(1);
    const one = s.meshes.find((m) => m.name.startsWith(SET_PREFIX)) as Mesh, col = one.getVerticesData('color')!, lead = (one.material as MultiMaterial).subMaterials[0] as PBRMaterial;
    expect(lead).toBe(a.material);
    const want = (b.material as PBRMaterial).albedoColor, at = 24 * 4;
    expect([0, 1, 2].map((i) => col[i])).toEqual([1, 1, 1]);
    expect(col[at] * lead.albedoColor.r).toBeCloseTo(want.r, 6); expect(col[at + 1] * lead.albedoColor.g).toBeCloseTo(want.g, 6); expect(col[at + 2] * lead.albedoColor.b).toBeCloseTo(want.b, 6);
    expect(col[at + 4 * 24]).toBe(1); expect(col[at + 3]).toBe(1);
    want.r = 0.9; s.render();
    expect(h.stats().on).toBe(0); expect(h.stats().why.join()).toContain('repainted'); expect(b.layerMask).not.toBe(THIN_HIDE_MASK);
    h.dispose();
  });
  it('a paint with a channel at zero is no ratio: it stays its own draw', () => {
    const s = world(), a = box(s, 'vs_a', paint(s, 'a', '#ff0000')), b = box(s, 'vs_b', paint(s, 'b', '#00ff00'), 2);
    const h = mountStaticSet(s, 't', () => [a, b], { tint: () => true }); h.add(); expect(h.stats().looks).toBe(2); h.dispose();
  });
});
