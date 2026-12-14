import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { read as readKtx } from 'ktx-parse';
import {
  AO_CONTRAST, ART_BAKE_AO, ART_BAKE_REFLECT, ART_BAKE_SANCTUARY, BAKE_LOOK, BAKE_WORLD_GATE, BAKE_WORLDS, COVER_M, MANIFEST, TRACE, aoFile, bakeDir, bakeReaches, bakeTierOf, bakeWorldFor, blur, envFile,
  heightRange, isGroundShape, openLevel, relativeTo, lightAt, nearestProbe, packRgba, skyVisibility, staleKnobs, touchesRect, traceChannels, underCover,
  type BakeManifest, type HeightField,
} from './artBakePlan';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';

const field = (w: number, h: number, s: number, fn: (x: number, z: number) => number): HeightField => {
  const data = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) data[j * w + i] = fn((i + 0.5) * s, (j + 0.5) * s);
  return { w, h, sx: s, sz: s, data };
};

describe('art bake: the plan (lane/env-bake)', () => {
  it('ships on every tier, 0 = today; the knobs read their constants', () => {
    expect([ART_BAKE_AO, ART_BAKE_REFLECT]).toEqual([2, 2]);
    expect(FEEL_KNOB_BY_ID.get('art.bakeAo')!.def).toBe(ART_BAKE_AO);
    expect(FEEL_KNOB_BY_ID.get('art.bakeReflect')!.def).toBe(ART_BAKE_REFLECT);
    for (const id of ['art.bakeAo', 'art.bakeReflect']) {
      const k = FEEL_KNOB_BY_ID.get(id)!;
      expect([k.min, k.max, k.step, k.group]).toEqual([0, 2, 1, 'Art · bake']);
    }
    expect(bakeReaches(0, 'desktop')).toBe(false);
    expect(bakeReaches(1, 'desktop')).toBe(true);
    expect(bakeReaches(1, 'high')).toBe(true);
    expect(bakeReaches(1, 'mobile')).toBe(false);
    expect(bakeReaches(2, 'mobile')).toBe(true);
    expect(bakeTierOf('high')).toBe('desktop');
    expect(bakeTierOf('mobile')).toBe('mobile');
  });

  it('the Sanctuary has its own gate and ships it off (2026-12-14, the measured pass: not clearly better); Venice and World 1 have none', () => {
    expect(ART_BAKE_SANCTUARY).toBe(0);
    expect(BAKE_WORLD_GATE.sanctuary).toEqual({ id: 'art.bakeSanctuary', def: ART_BAKE_SANCTUARY });
    expect(BAKE_WORLD_GATE.venice).toBeUndefined(); expect(BAKE_WORLD_GATE.stonerise).toBeUndefined();
    const k = FEEL_KNOB_BY_ID.get('art.bakeSanctuary')!;
    expect([k.def, k.min, k.max, k.step, k.group]).toEqual([ART_BAKE_SANCTUARY, 0, 2, 1, 'Art · bake']);
    const src = fs.readFileSync('lib/babylon/scene/artBake.ts', 'utf8');
    expect(src).toMatch(/feel\('art\.bakeSanctuary', ART_BAKE_SANCTUARY\)/);
    expect(src).toMatch(/const aoWanted = gate && /); expect(src).toMatch(/const reflWanted = gate && /);
  });

  it('three worlds, one per mode, each map on a power-of-two grid with near-square texels', () => {
    expect(BAKE_WORLDS.map((w) => w.id)).toEqual(['venice', 'stonerise', 'sanctuary']);
    expect(new Set(BAKE_WORLDS.map((w) => w.modeId)).size).toBe(3);
    expect(bakeWorldFor('venice_hub')?.id).toBe('venice');
    expect(bakeWorldFor('adventure')?.id).toBe('stonerise');
    expect(bakeWorldFor('sanctuary')?.id).toBe('sanctuary');
    expect(bakeWorldFor('onevone')).toBeNull();
    for (const w of BAKE_WORLDS) {
      for (const [x, z] of Object.values(w.res)) {
        expect(Math.log2(x) % 1, w.id).toBe(0); expect(Math.log2(z) % 1, w.id).toBe(0);
        const sx = (w.rect.maxX - w.rect.minX) / x, sz = (w.rect.maxZ - w.rect.minZ) / z;
        expect(Math.max(sx, sz) / Math.min(sx, sz), w.id).toBeLessThan(1.25);
      }
      expect(w.res.mobile[0]).toBeLessThan(w.res.desktop[0]);   // phones: a coarser map
      expect(w.probes.length).toBeGreaterThan(0);
      for (const p of w.probes) expect(touchesRect(w.rect, { minX: p.x, maxX: p.x, minZ: p.z, maxZ: p.z }), `${w.id} ${p.id}`).toBe(true);
    }
  });

  it('open ground sees the whole sky; a wall hides about half; an alley more; the void hides nothing', () => {
    const flat = field(64, 64, 0.5, () => 0);
    expect(skyVisibility(flat, 32, 32, 0.02)).toBeCloseTo(1, 5);
    // a 10 m wall along x = 16 m: a point at its foot (half a metre out) loses about half its sky
    const wall = field(64, 64, 0.5, (x) => (x >= 16 && x < 18 ? 10 : 0));
    const foot = skyVisibility(wall, Math.floor(15.25 / 0.5), 32, 0.02);
    expect(foot).toBeGreaterThan(0.4); expect(foot).toBeLessThan(0.65);
    // farther out, more sky
    expect(skyVisibility(wall, Math.floor(10 / 0.5), 32, 0.02)).toBeGreaterThan(foot + 0.15);
    // a 3 m alley between two 10 m walls
    const alley = field(64, 64, 0.5, (x) => (x < 14.5 || x >= 17.5 ? 10 : 0));
    expect(skyVisibility(alley, 32, 32, 0.02)).toBeLessThan(foot - 0.15);
    const voidF = field(16, 16, 0.5, () => NaN);
    expect(skyVisibility(voidF, 8, 8, 0)).toBe(1);
  });

  it('the floor under a thing: darker the lower it stands; a bench is dark, an arch a light shade', () => {
    expect(underCover(0.45)).toBeLessThan(0.35);
    expect(underCover(4)).toBeGreaterThan(0.6);
    expect(underCover(10)).toBeCloseTo(0.8, 5);
    for (let c = 0.2; c < 6; c += 0.3) expect(underCover(c + 0.3)).toBeGreaterThanOrEqual(underCover(c));
  });

  it('traceChannels: a bench on open ground — dark under it, bright on its seat and far away', () => {
    const s = 0.25;
    const bench = (x: number, z: number) => x >= 7 && x < 9 && z >= 7.5 && z < 8.5;
    const top = field(64, 64, s, (x, z) => (bench(x, z) ? 0.45 : 0));
    const ground = field(64, 64, s, () => 0);
    const c = traceChannels(top, ground, TRACE);
    const k = (x: number, z: number) => Math.floor(z / s) * 64 + Math.floor(x / s);
    expect(c.r[k(8, 8)]).toBeLessThan(0.4);          // under the seat
    expect(c.g[k(8, 8)]).toBeGreaterThan(0.9);       // on the seat
    expect(c.r[k(2, 2)]).toBeGreaterThan(0.97);      // open ground
    expect(c.r[k(9.3, 8)]).toBeLessThan(c.r[k(12, 8)]);   // beside it a little shade, gone further out
    expect(COVER_M).toBeLessThan(0.45);
  });

  it('blur keeps a flat field flat and softens an edge', () => {
    const w = 32, h = 8, a = new Float32Array(w * h).fill(0.7);
    expect(Math.max(...blur(a, w, h, 3).map((v) => Math.abs(v - 0.7)))).toBeLessThan(1e-6);
    const e = new Float32Array(w * h); for (let j = 0; j < h; j++) for (let i = 16; i < w; i++) e[j * w + i] = 1;
    const b = blur(e, w, h, 2);
    expect(b[4 * w + 15]).toBeGreaterThan(0.1); expect(b[4 * w + 16]).toBeLessThan(0.9);
  });

  it('the A channel carries the floor\'s height; the void reads 0', () => {
    const ground = new Float32Array([0, 0, 2.5, NaN]);
    const r = heightRange(ground);
    expect(r.hMin).toBe(-1);
    const px = packRgba({ r: new Float32Array([1, 0.5, 0, 1]), g: new Float32Array(4).fill(1), b: new Float32Array(4).fill(1), ground }, r);
    expect(px[0]).toBe(255); expect(px[4]).toBe(Math.round(0.5 ** AO_CONTRAST * 255));
    const back = (a: number) => r.hMin + (a / 255) * r.hRange;
    expect(Math.abs(back(px[3]) - 0)).toBeLessThan(r.hRange / 255 + 1e-9);
    expect(Math.abs(back(px[11]) - 2.5)).toBeLessThan(r.hRange / 255 + 1e-9);
    expect(px[15]).toBe(0);
  });

  it('lightAt (the shader\'s formula): open ground 1; a wall darkest at its foot; ground and tops read their own channels', () => {
    const range = { hMin: -1, hRange: 4 }, floor0 = 1 / 4;
    expect(lightAt([1, 1, 1, floor0], 0, 1, true, range)).toBeCloseTo(1, 5);
    const foot = lightAt([0.5, 1, 0.5, floor0], 0.05, 0, false, range), up = lightAt([0.5, 1, 0.5, floor0], 3, 0, false, range), high = lightAt([0.5, 1, 0.5, floor0], 20, 0, false, range);
    expect(foot).toBeLessThan(up); expect(up).toBeLessThanOrEqual(high); expect(high).toBeCloseTo(1, 5);
    expect(foot).toBeCloseTo(Math.max(0.5, BAKE_LOOK.contactFloor), 2);   // as dark as the floor beside it, never below contactFloor
    expect(lightAt([0.3, 0.9, 1, floor0], 0, 1, true, range)).toBeCloseTo(0.3, 5);
    expect(lightAt([0.3, 0.9, 1, floor0], 0.45, 1, false, range)).toBeCloseTo(0.9, 5);
  });

  it('relative to the open ground: the open texels come back to 1, the hidden ones keep their share', () => {
    const ch = new Float32Array([0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.45]);
    const ground = new Float32Array(10).fill(0);
    const lv = openLevel(ch, ground);
    expect(lv).toBeCloseTo(0.9, 5);
    const r = relativeTo(ch, lv);
    expect(r[0]).toBeCloseTo(1, 5); expect(r[9]).toBeCloseTo(0.5, 5);
    expect(openLevel(new Float32Array([0.2]), new Float32Array([NaN]))).toBe(1);   // no floor: nothing to divide by
  });

  it('isGroundShape, staleKnobs, nearestProbe', () => {
    expect(isGroundShape({ x: 40, y: 0.1, z: 30 })).toBe(true);
    expect(isGroundShape({ x: 2, y: 0.1, z: 30 })).toBe(false);
    expect(isGroundShape({ x: 40, y: 3, z: 30 })).toBe(false);
    expect(staleKnobs({ a: 1, b: 2 }, (id) => (id === 'a' ? 1 : 0))).toEqual(['b']);
    expect(nearestProbe([{ id: 'a', x: 0, z: 0 }, { id: 'b', x: 50, z: 0 }], 40, 3)?.id).toBe('b');
    expect(nearestProbe([], 0, 0)).toBeNull();
  });
});

describe('art bake: the shipped maps (public/art/bake)', () => {
  const pub = path.join(process.cwd(), 'public');
  for (const w of BAKE_WORLDS) {
    const dir = path.join(pub, bakeDir(w.id));
    const mfPath = path.join(dir, MANIFEST);
    it(`${w.id}: a manifest for both tiers; each map a mipmapped KTX2 of the manifest's size; each area's .env; the knobs as shipped`, () => {
      expect(fs.existsSync(mfPath), `${mfPath} (run scripts/art/bake-light.mts)`).toBe(true);
      const mf = JSON.parse(fs.readFileSync(mfPath, 'utf8')) as BakeManifest;
      expect(mf.world).toBe(w.id);
      for (const t of ['desktop', 'mobile'] as const) {
        const m = mf.tiers[t]!;
        expect(m, `${w.id} ${t}`).toBeTruthy();
        expect(m.rect).toEqual(w.rect);
        expect(m.res).toEqual(w.res[t]);
        expect(m.meshes.length).toBeGreaterThan(5);
        expect(m.hRange).toBeGreaterThan(0);
        const k = readKtx(new Uint8Array(fs.readFileSync(path.join(dir, aoFile(t)))));
        expect([k.pixelWidth, k.pixelHeight]).toEqual(m.res);
        expect(k.levels.length).toBeGreaterThan(4);
        expect(m.probes.map((p) => p.id)).toEqual(w.probes.map((p) => p.id));
        for (const p of m.probes) {
          const env = fs.readFileSync(path.join(dir, envFile(p.id, t)));
          expect(env.length).toBeGreaterThan(1000);
          expect([...env.subarray(0, 8)]).toEqual([0x86, 0x16, 0x87, 0x96, 0xf6, 0xd6, 0x96, 0x36]);   // Babylon's .env magic
        }
        // a stale bake stands itself down on the device: hold the shipped knobs to the bake's, so a lane that changes one re-bakes
        for (const [id, v] of Object.entries(m.knobs)) expect(FEEL_KNOB_BY_ID.get(id)?.def, `${w.id} ${t} ${id}: re-run scripts/art/bake-light.mts`).toBe(v);
        expect(Object.keys(m.knobs).sort()).toEqual([...w.knobs].sort());
      }
    });
  }
});
