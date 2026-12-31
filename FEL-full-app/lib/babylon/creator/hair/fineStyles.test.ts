// lane/builder-bar: the hair library on the two finished heads, computer and phone. No GPU: the pictures are scripts/probes/builder-bar/hair-look.ts and the game's.
import { existsSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { NullEngine, Scene, SceneLoader, type AbstractMesh, type TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { HAIR_STYLES } from '../../../closet/wearable-catalog';
import { BEARD_STYLES } from '../../../creator/look/doc';
import { gateContainerRig } from '../../anim/rigNormalize';
import { skinOf } from '../../core/heroOneDress';
import { ownMaterials } from '../../core/mirrorLook';
import { clothFieldOf } from '../clothes/bodyField';
import { buildHair, type HairGeo } from './build';
import { FB, FINE_BANDS, FINE_FILES } from './fine';
import { FINE_COVERS } from './fineCovers';
import { FINE_STYLES, OPPONENT_STYLES } from './fineStyles';
import { K } from './geo';
import { HeadKit } from './headKit';
import { followSkin, followSkinQuick } from './headSkin';
import { angOf, headFieldOf, sampleMap, type HeadField } from './headField';
import { HAIR_BUDGET, hairColours } from './renderHair';

const COVERINGS = ['Hijab', 'Durag', 'Headwrap', 'Bald'], heads: Record<string, { H: HeadField; winding: 1 | -1 }> = {};
beforeAll(async () => {
  for (const f of ['hero-one', 'cast-one']) {
    const scene = new Scene(new NullEngine()), c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(`public/models/players/${f}/${f}.mobile.glb`).toString('base64'), scene, undefined, '.glb'); gateContainerRig(c, f);
    const inst = c.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true }), root = inst.rootNodes[0] as TransformNode, meshes = root.getChildMeshes(false) as AbstractMesh[]; ownMaterials(root, meshes);
    const ref = skinOf({ root, skeleton: inst.skeletons[0], meshes } as never, scene)!; heads[f] = { H: headFieldOf(ref.body)!, winding: clothFieldOf(ref.body)!.winding };
  }
}, 120_000);
const make = (f: string, style: string, tier: 'desktop' | 'mobile' | 'crowd', beard: string | null = null): HairGeo => buildHair(heads[f].H, { style, beard, acc: [] } as never, { tier, winding: heads[f].winding, follow: true, fine: true });

describe('the hair library', () => {
  it('has hair of its own for every style a player can own; only cloth and a bare head are made the old way', () => {
    expect(HAIR_STYLES.filter((s) => !FINE_STYLES[s])).toEqual(expect.arrayContaining(COVERINGS)); expect(HAIR_STYLES.filter((s) => !FINE_STYLES[s]).length).toBe(COVERINGS.length);
    expect(Object.keys(OPPONENT_STYLES).filter((s) => (HAIR_STYLES as readonly string[]).includes(s) || !FINE_STYLES[OPPONENT_STYLES[s].like])).toEqual([]);
    expect(Object.keys(FINE_STYLES).filter((s) => !(HAIR_STYLES as readonly string[]).includes(s))).toEqual([]);
  });
  it.each(['hero-one', 'cast-one'])('%s: the durag and the headwrap are cloth over the whole scalp, and leave the face and the ears free', (f) => {
    const { H } = heads[f];
    for (const style of Object.keys(FINE_COVERS)) for (const tier of ['desktop', 'mobile'] as const) {
      const g = make(f, style, tier); let face = 0; const seen = new Set<number>(); expect([...g.kind].every((k) => k === K.fabric || k === K.trim), style).toBe(true);
      for (let v = 0; v < g.verts; v++) { const x = g.hf[v * 3], y = g.hf[v * 3 + 1], z = g.hf[v * 3 + 2], [a, b] = angOf(x, y, z); if (z > 0.04 && Math.abs(a) < 0.8 && y < H.L.brow + 0.004) face++; if (b > 0.6 && Math.hypot(x, y, z) > sampleMap(H.R, a, b) + 0.001) seen.add(Math.floor((a + Math.PI) / (Math.PI / 6))); }
      expect(face, `${style} over the face`).toBe(0); expect(seen.size, `${style} ${tier}: all round`).toBeGreaterThanOrEqual(12);
    }
  });
  it('its picture ships, one for a computer and one for a phone', () => { for (const f of Object.values(FINE_FILES)) expect(existsSync(`public${f}`), f).toBe(true); expect(Math.max(FB.coils, FB.curl)).toBeLessThan(FINE_BANDS); });
  it.each(['desktop', 'mobile'] as const)('a bob hangs down behind on a %s: no lock runs on out past the head', (tier) => {
    const { H } = heads['cast-one'], g = make('cast-one', 'Swept Bob', tier), k = new HeadKit(H); let far = 0; for (let v = 0; v < g.verts; v++) { const x = g.hf[v * 3], y = g.hf[v * 3 + 1], z = g.hf[v * 3 + 2], a = Math.atan2(x, z), b = k.betaAt(a, H.L.ear.y); if (Math.abs(a) > 2.2 && y < H.L.ear.y - 0.01) far = Math.max(far, Math.hypot(x, z) - k.r(a, b) * Math.cos(b)); } expect(far).toBeGreaterThan(0); expect(far).toBeLessThan(0.014);
  });
  it.each(['hero-one', 'cast-one'])('%s: every style, alone and with the longest beard, stays inside the budget and is drawn from the sheet', (f) => {
    for (const tier of ['desktop', 'mobile', 'crowd'] as const) for (const style of HAIR_STYLES) {
      const g = make(f, style, tier, tier === 'crowd' ? null : 'long'); expect(g.tris, `${style} ${tier}`).toBeLessThanOrEqual(HAIR_BUDGET[tier].tris);
      for (let i = 0; i < g.UV.length; i += 2) if (!(g.UV[i] >= 0 && g.UV[i] <= 1)) throw new Error(`${style}: off the sheet`);
      if (!g.P.every(Number.isFinite) || !g.N.every(Number.isFinite)) throw new Error(`${style}: a place that is not a number`);
      if (style !== 'Bald' && tier !== 'crowd') expect(g.kind.includes(K.beard), style).toBe(true);
    }
    // (the heaviest styles with every other beard too: a short one is made of more, finer strands)
    for (const tier of ['desktop', 'mobile'] as const) for (const style of ['Box Braids', 'Afro', 'Curly', 'Twists'] as const) for (const beard of ['short', 'full', 'goatee'] as const) expect(make(f, style, tier, beard).tris, `${style} ${beard} ${tier}`).toBeLessThanOrEqual(HAIR_BUDGET[tier].tris);
  }, 240_000);
  it.each(['hero-one', 'cast-one'])('%s: a beard is painted on the face under its hairs: whole on the jaw, thinning at the cheek, off the lips, the eyes and the ears', (f) => {
    const k = new HeadKit(heads[f].H), L = k.L, on = (g: ReturnType<typeof make>, x: number, y: number): number => { const a = Math.atan2(x, 0.09); return g.beard!(k.surf(a, k.betaAt(a, y))); };
    for (const beard of ['stubble', 'short', 'full', 'long'] as const) {
      const g = make(f, 'Bald', 'desktop', beard); expect(on(g, 0.05, L.chin.y + 0.012), `${beard} jaw`).toBeGreaterThan(0.5);
      expect(on(g, 0, L.mouth.y), `${beard} lips`).toBe(0); expect(on(g, 0, L.brow), `${beard} brow`).toBe(0); expect(g.beard!([0.09, L.ear.bottom, -0.06]), `${beard} behind the ear`).toBe(0);
      const up = Array.from({ length: 80 }, (_, i) => on(g, 0.055, L.chin.y + 0.01 + i * 0.001)); let step = 0; for (let i = 1; i < up.length; i++) step = Math.max(step, Math.abs(up[i] - up[i - 1])); expect(step, `${beard}: no line at the cheek`).toBeLessThan(0.35);
    }
    const m = make(f, 'Bald', 'desktop', 'mustache'); for (let x = 0.04; x < 0.12; x += 0.004) for (let y = L.chin.y; y < L.subnasal + 0.01; y += 0.003) { const b = Math.atan2(x, 0.09), p = k.surf(b, k.betaAt(b, y)); if (Math.abs(p[0]) > 0.037) expect(m.beard!(p), 'a moustache on the cheek').toBe(0); }
    expect(make(f, 'Bald', 'desktop').beard).toBeNull();
  });
  it.each(['hero-one', 'cast-one'])('%s: no hair under the scalp or over the eyes, and the hairline is a thinning, never an edge', (f) => {
    const { H } = heads[f];
    for (const style of ['Fade', 'Waves', 'Afro', 'Taper', 'Straight', 'Wavy', 'Bob', 'Ponytail', 'Bun', 'Afro Puffs', 'Box Braids', 'Cornrows', 'Buzz']) {
      const g = make(f, style, 'desktop'); let deep = 0, face = 0, edge = 0;
      for (let v = 0; v < g.verts; v++) {
        const x = g.hf[v * 3], y = g.hf[v * 3 + 1], z = g.hf[v * 3 + 2], [a, b] = angOf(x, y, z);
        if (y > H.L.ear.bottom && Math.hypot(x, y, z) < sampleMap(H.R, a, b) - 0.0025) deep++;
        if (z > 0.05 && y < H.L.brow - 0.012 && y > H.L.chin.y && Math.abs(a) < 0.62 && g.alpha[v] > 0.4) face++;
        if (g.alpha[v] > 0 && g.alpha[v] < 0.9) edge++;
      }
      expect(deep / g.verts, `${style} under the skin`).toBeLessThan(0.02); expect(face, `${style} over the face`).toBe(0); expect(edge, `${style} edge`).toBeGreaterThan(20);
    }
  }, 120_000);
  it.each(['hero-one', 'cast-one'])('%s: a hair asked on the grid moves with the head as one asked at its own point does', (f) => {
    const S = heads[f].H.skin!()!, g = make(f, 'Straight', 'desktop'); expect(S).toBeTruthy(); let worst = 0, sum = 0, n = 0;
    for (let v = 0; v < g.P.length / 3; v += 7) {
      const [x, y, z] = [g.hf[v * 3], g.hf[v * 3 + 1], g.hf[v * 3 + 2]], far: [number, number, number] = [0, 1, 0], a = followSkin(S, x, y, z, far), b = followSkinQuick(S, x, y, z, far), d = Math.max(...a.map((q, k) => Math.abs(q - b[k])));
      expect(b[0] + b[1] + b[2]).toBeCloseTo(1, 3); worst = Math.max(worst, d); sum += d; n++;
    }
    console.info(`${f} grid: mean ${(sum / n).toFixed(4)} worst ${worst.toFixed(3)} of ${n}`); expect(sum / n).toBeLessThan(0.02); expect(worst).toBeLessThan(0.3);
  });
  it.each(['hero-one', 'cast-one'])('%s: under a band the small points of a coily cut are pressed down with its nets, never left in the air over them', (f) => {
    const { H, winding } = heads[f], reach = (style: string, tier: 'desktop' | 'mobile', cover: 'none' | 'compress'): number => { const g = buildHair(H, { style, beard: null, acc: [] } as never, { tier, winding, cover, follow: true, fine: true }); let m = 0; for (let v = 0; v < g.verts; v++) m = Math.max(m, g.hf[v * 3 + 1]); return m; };
    for (const style of ['Drop Fade', 'Fade', 'Afro']) for (const tier of ['desktop', 'mobile'] as const) { const bare = reach(style, tier, 'none'), under = reach(style, tier, 'compress'); expect(under, `${style} ${tier}`).toBeLessThan(bare - 0.004); }
  });
  it.each(['hero-one', 'cast-one'])('%s: an opponent\'s own bun and tail are fuller than the library\'s, and cost a phone no more than its budget', (f) => {
    const back = (g: HairGeo): number => { let m = 0; for (let v = 0; v < g.verts; v++) m = Math.min(m, g.hf[v * 3 + 2]); return m; }, tips = (g: HairGeo): number => { let m = 9; for (let v = 0; v < g.verts; v++) m = Math.min(m, g.hf[v * 3 + 1]); return m; };
    for (const tier of ['desktop', 'mobile'] as const) { expect(back(make(f, 'Full Bun', tier)), tier).toBeLessThan(back(make(f, 'Bun', tier)) - 0.01); expect(tips(make(f, 'Full Ponytail', tier)), tier).toBeLessThan(heads[f].H.L.chin.y); for (const s of Object.keys(OPPONENT_STYLES)) expect(make(f, s, tier).tris, `${s} ${tier}`).toBeLessThanOrEqual(HAIR_BUDGET[tier].tris); }
  });
  it('beards: skin between the hairs, thinner at the cheek and the lip, and the mouth open', () => {
    const { H } = heads['hero-one'], cover = (b: string): number => { const g = make('hero-one', 'Bald', 'desktop', b); let s = 0; for (const a of g.alpha) s += a > 0.4 ? a : 0; return s / Math.max(1, g.verts); };   // (stubble is all paint)
    expect(cover('stubble')).toBeLessThan(cover('short')); expect(cover('short')).toBeLessThan(cover('full') + 0.05);
    for (const b of BEARD_STYLES) { const g = make('hero-one', 'Bald', 'desktop', b); expect(g.tris, b).toBeLessThan(8_000); let lips = 0; for (let v = 0; v < g.verts; v++) if (g.alpha[v] > 0.4 && Math.abs(g.hf[v * 3]) < 0.014 && Math.abs(g.hf[v * 3 + 1] - H.L.mouth.y) < 0.0035 && g.hf[v * 3 + 2] > 0.05 && g.hf[v * 3 + 2] < H.L.mouth.z + 0.004) lips++; expect(lips, b).toBeLessThan(6); }
  });
  it('a colour is turned into light once: a navy hijab is navy, and fair hair stays fair', () => {
    const { H } = heads['cast-one'], most = (style: string, colour: string): number[] => { const g = make('cast-one', style, 'mobile'), C = hairColours(g, H, { style, beard: null, acc: [], colour, colour2: null, tone: 'tips', accColour: '#FFFFFF', beardColour: colour, skin: '#8A5A3C' } as never, true), m = [0, 0, 0]; for (let v = 0; v < g.verts; v++) for (let j = 0; j < 3; j++) m[j] = Math.max(m[j], C[v * 4 + j]); return m; };
    const navy = most('Hijab', '#2B3A67'); [0x2b, 0x3a, 0x67].forEach((q, j) => { const want = (q / 255) ** 2.2; expect(navy[j]).toBeGreaterThan(want * 0.85); expect(navy[j]).toBeLessThan(want * 1.15); });
    expect(most('Bob', '#D4AF37')[0]).toBeGreaterThan(0.6);
  });
  it('black hair is as dark as the finished pair’s and never darker; a light colour is not blown out', () => {
    const { H } = heads['cast-one'], g = make('cast-one', 'Bob', 'mobile'), look = (c: string) => hairColours(g, H, { style: 'Bob', beard: null, acc: [], colour: c, colour2: null, tone: 'tips', accColour: '#FFFFFF', beardColour: c, skin: '#8A5A3C' } as never, true);
    const top = (c: string): number => { const C = look(c); let m = 0; for (let v = 0; v < g.verts; v++) m = Math.max(m, C[v * 4]); return m; }; expect(top('#000000')).toBeGreaterThan(0.02); expect(top('#000000')).toBeLessThan(0.06); expect(top('#F0DCA8')).toBeLessThan(1.35);
  });
});
