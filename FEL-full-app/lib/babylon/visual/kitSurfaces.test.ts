// 2026-12-17: the surfaces laid on the flat-coloured kit models (kitSurfaces).
import { afterEach, describe, expect, it } from 'vitest';
import { MeshBuilder, NullEngine, PBRMaterial, RawTexture, Scene, VertexBuffer } from '@babylonjs/core';
import { PLANT_VARY, SURFACES, boxUv2, dressMaterial, isPlant, kitSurfaceOn, surfaceAt, surfaceFor, surfaceKitMesh, surfacePixels, varyPlant } from './kitSurfaces';
import { VENUE_PROP_SETS } from './venuePropSets';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

afterEach(() => resetFeelForTests());

describe('kit surfaces', () => {
  it('tile without a seam', () => {
    for (const k of SURFACES) for (let i = 0; i < 16; i++) {
      const t = i / 16, a = surfaceAt(k, 0, t), b = surfaceAt(k, 1, t), c = surfaceAt(k, t, 0), d = surfaceAt(k, t, 1);
      expect(b, `${k} u seam at ${t}`).toBeCloseTo(a, 6); expect(d, `${k} v seam at ${t}`).toBeCloseTo(c, 6);
    }
  });
  it('keep the colour they are laid on: the detail averages out to neutral, and is not flat', () => {
    for (const k of SURFACES) {
      const px = surfacePixels(k, 64); let sum = 0, lo = 255, hi = 0; const n = px.length / 4;
      for (let i = 0; i < px.length; i += 4) { sum += px[i]; lo = Math.min(lo, px[i]); hi = Math.max(hi, px[i]); }
      expect(Math.abs(sum / n - 127.5), `${k} mean ${sum / n}`).toBeLessThan(8);
      expect(hi - lo, `${k} range`).toBeGreaterThan(12);
    }
  });
  it('a model with tangents and no bump map loses them: with a detail map alone Babylon cannot build a shader for it, and it was never drawn', () => {
    const sc = new Scene(new NullEngine()), make = (bump: boolean) => { const b = MeshBuilder.CreateBox('column', { size: 1 }, sc), m = new PBRMaterial('colormap', sc); if (bump) m.bumpTexture = new RawTexture(new Uint8Array(4), 1, 1, 5, sc); b.material = m; b.setVerticesData(VertexBuffer.TangentKind, new Array(b.getTotalVertices() * 4).fill(1)); expect(surfaceKitMesh(sc, b, 'mini-arena', 'column')).toBe('stone'); return b; };
    expect(make(false).isVerticesDataPresent(VertexBuffer.TangentKind)).toBe(false); expect(make(true).isVerticesDataPresent(VertexBuffer.TangentKind)).toBe(true);
  });
  it('sit on their own UV set, so a palette model keeps its colours', () => {
    const sc = new Scene(new NullEngine()), b = MeshBuilder.CreateBox('b', { size: 2 }, sc), uv = [...b.getVerticesData(VertexBuffer.UVKind)!];
    expect(boxUv2(b, 'wood')).toBe(true);
    expect([...b.getVerticesData(VertexBuffer.UVKind)!]).toEqual(uv);
    expect(b.getVerticesData(VertexBuffer.UV2Kind)!.length).toBe(uv.length);
    const m = new PBRMaterial('m', sc); dressMaterial(sc, m, 'wood');
    expect(m.detailMap.isEnabled).toBe(true); expect(m.detailMap.texture!.coordinatesIndex).toBe(1);
  });
  it('vary plants, never the rocks a rider can hit', () => {
    expect(isPlant('nature', 'tree_pineTallA')).toBe(true);
    for (const p of Object.values(VENUE_PROP_SETS).flat()) if (/^rock|^fence/.test(p.model)) expect(isPlant(p.kit, p.model), p.model).toBe(false);
    for (let i = 0; i < 60; i++) {
      const v = varyPlant(i * 3.1, -i, i);
      expect(Math.abs(v.scale - 1)).toBeLessThanOrEqual(PLANT_VARY.scale + 1e-9); expect(v).toEqual(varyPlant(i * 3.1, -i, i));
    }
  });
  it('dress the nature kit, and the knob takes it off', () => {
    expect(surfaceFor('nature', 'tree_oak', 'woodBark')).toBe('bark');
    setFeelUser(true); setFeelSession(null); setFeelOverride('venue.kitSurfaceV1', 0); expect(kitSurfaceOn()).toBe(false);
  });
});
