// lane/hero-closet: the finished body in a player's look, on the two real files (no GPU: the pictures are in docs/HERO-CLOSET.md).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NullEngine, PBRMaterial, Scene, SceneLoader, ShaderLanguage, TransformNode, type AbstractMesh, type Mesh } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { gateContainerRig } from '../anim/rigNormalize';
import { defaultEquipped, defaultFace, SKIN_TONES, WEARABLES } from '../../closet/wearable-catalog';
import { hairMeshesOf } from '../creator/hair/renderHair';
import { finishHeroOne, HERO_ONE_MOBILE_URL, HERO_ONE_URL } from './heroOne';
import { bareScale, dressHeroOne, skinOf, finishedFace, isDressed, HERO_ONE_PHONE_SHEET, HERO_ONE_SHEETS, sheetOf } from './heroOneDress';
import { canPaint, CHALK, clothAlbedo, DIGITS, HeroPaintPlugin, INK, linearOf, lum, MAX_ZONES, NAME_WIDE, NUM_WIDE, paintOf, panelOn, skinAlbedo, skinContrast, trimOn, widen, type HeroSheet, type Rect } from './heroOnePaint';
import { KIT_PACKS } from './kit';
import { canFor, HERO_ONE_CAN } from './heroOneWho';
import { CAST_ONE_MOBILE_URL, CAST_ONE_URL } from './castOne';
import { ALL_EARNED_LOOKS } from '../../rewards/earnedLooks';
import { ALL_SEASON_WEARABLES } from '../../season/golden-hour';
import { finishedPaintOf } from '../creator/paint/renderPaint';
import { emptyCreatorDoc as blankDoc } from '../../creator/look/doc';
import { identityFrom, type PlayerIdentity } from './playerIdentity';
import { ownMaterials } from './mirrorLook';

const id = (face: object = {}, palette: Record<string, string> | null = null): PlayerIdentity => identityFrom({ skins: [], look: { face: { ...defaultFace(), ...face }, equipped: defaultEquipped(), jersey: { number: 0, name: '' } } }, { body: 'kit-male', guest: false, frame: null, palette }, null);
async function up(url: string, tier: string) {
  const scene = new Scene(new NullEngine()); (scene.metadata ??= {}).felTier = tier;
  const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(`public${url}`).toString('base64'), scene, undefined, '.glb');
  gateContainerRig(c, url); const inst = c.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true });
  const root = inst.rootNodes[0] as TransformNode, meshes = root.getChildMeshes(false) as AbstractMesh[], shared = new Set(meshes.map((m) => m.material));
  ownMaterials(root, meshes); finishHeroOne(meshes, scene, tier);
  return { scene, c, shared, body: { root, skeleton: inst.skeletons[0], meshes }, mat: (n: string) => meshes.map((m) => m.material).find((m) => m?.name === n) as PBRMaterial };
}
const kind = (m: PBRMaterial): string => paintOf(m)?.kind ?? 'none';

describe.each([['desktop', HERO_ONE_URL], ['mobile', HERO_ONE_MOBILE_URL]] as const)('%s', (tier, url) => {
  it('every material it dresses is found by name, and the shared file’s own materials are never written', async () => {
    const b = await up(url, tier), d = dressHeroOne(b.body, id({ skinTone: SKIN_TONES[0], eyeColor: '#3A5A7A' }, { jersey: '#B0202A' }), b.scene, tier);
    expect(d).toEqual(tier === 'mobile' ? { hair: 'own', skin: 1, cloth: 1 } : { hair: 'own', skin: 2, cloth: 4 });
    expect([kind(b.mat('skin')), kind(b.mat('eyes')), kind(b.mat('jersey.hero_one'))]).toEqual(['skin', 'eyes', 'cloth']);
    expect(paintOf(b.mat('skin'))!.tone).toEqual(skinAlbedo(linearOf(SKIN_TONES[0])));
    for (const m of b.shared) expect((m as unknown as { pluginManager?: { getPlugin(n: string): unknown } })?.pluginManager?.getPlugin('FELHeroPaint') ?? null).toBeNull();
    b.scene.dispose();
  }, 60_000);
  it('what nobody picked stays as made: a new skin leaves the clothes alone, a new shirt leaves the skin alone; the number still goes on', async () => {
    const b = await up(url, tier), made = (b.mat('jersey.hero_one').metadata.gltf.extras.felDress as HeroSheet).keys!.main[0];   // the shirt's own colour, as the file states it
    const top = () => paintOf(b.mat('jersey.hero_one'))!, zone = () => top().mains[(phone ? HERO_ONE_PHONE_SHEET : HERO_ONE_SHEETS['jersey.hero_one']).zones!.findIndex((z) => z.part === 'tops')], phone = tier === 'mobile';
    dressHeroOne(b.body, { ...id({ skinTone: SKIN_TONES[0] }), jersey: null }, b.scene, tier); expect([kind(b.mat('skin')), zone().w]).toEqual(['skin', 2]);
    dressHeroOne(b.body, { ...id({ skinTone: SKIN_TONES[0] }), jersey: { number: 7, name: '' } }, b.scene, tier); expect(zone().w).toBe(0); expect(made).toBeGreaterThan(0); expect(zone().x).toBeCloseTo(made, 5);
    dressHeroOne(b.body, { ...id({}, { jersey: '#B0202A' }), jersey: { number: 7, name: '' } }, b.scene, tier);
    expect([kind(b.mat('skin')), zone().w]).toEqual(['skin', 0]); expect(zone().x).toBeCloseTo(clothAlbedo(linearOf('#B0202A'))[0], 5);
    // an edit that is not the hair does not build the hair again
    dressHeroOne(b.body, id({ hairStyle: 'Afro' }), b.scene, tier); const hair = hairMeshesOf(b.body.root)[0]; dressHeroOne(b.body, id({ hairStyle: 'Afro', skinTone: SKIN_TONES[3] }), b.scene, tier);
    expect(hair).toBeTruthy(); expect(hairMeshesOf(b.body.root)[0]).toBe(hair);
    expect(isDressed(b.body.root)).toBe(true); b.body.root.dispose(); expect(isDressed(b.body.root)).toBe(false); b.scene.dispose();
  }, 60_000);
  it('the body is one bare skin for what is laid on it: hidden, whole, and gone with the body', async () => {
    const b = await up(url, tier), n = b.scene.meshes.length, R = skinOf(b.body, b.scene)!;
    R.body.refreshBoundingInfo(); expect(R.body.getBoundingInfo().boundingBox.maximum.y).toBeLessThan(1.714);   // the scalp, not the twists over it (1.72)
    expect([R.body.isEnabled(), R.body.isVisible, R.body.getTotalVertices()]).toEqual([false, false, R.body.getTotalVertices()]); expect(R.parts.reduce((a, p) => a + p.count, 0)).toBeGreaterThan(3000);
    expect(skinOf(b.body, b.scene)).toBe(R);
    b.body.root.dispose(); expect(b.scene.meshes.length).toBeLessThan(n); expect(R.body.isDisposed()).toBe(true); b.scene.dispose();
  }, 60_000);
  it('a built style takes the own cut off and its own comes back', async () => {
    const b = await up(url, tier), can = { ...HERO_ONE_CAN, builtHair: new Set(['Afro']) };
    const drawn = (): number => b.body.meshes.filter((m) => m.isVisible).reduce((a, m) => a + (m as Mesh).getTotalIndices(), 0);
    dressHeroOne(b.body, id(), b.scene, tier, can); const whole = drawn();
    expect(dressHeroOne(b.body, id({ hairStyle: 'Afro' }), b.scene, tier, can).hair).toBe('Afro');
    expect(hairMeshesOf(b.body.root).length).toBeGreaterThan(0); expect(drawn()).toBeLessThan(whole);
    const lashes = b.body.meshes.find((m) => m.material?.name === 'hair.brows'); if (lashes) expect(lashes.isVisible).toBe(true);
    dressHeroOne(b.body, id(), b.scene, tier, can); expect([hairMeshesOf(b.body.root).length, drawn()]).toEqual([0, whole]);
    b.scene.dispose();
  }, 60_000);
  it('height, build, a beard, paint and a full suit all go on, and all come off again', async () => {
    const b = await up(url, tier), doc = blankDoc(), drawn = (): number => b.body.meshes.filter((m) => m.isVisible && m.isEnabled(false)).reduce((a, m) => a + (m as Mesh).getTotalIndices(), 0), was = b.body.root.scaling.clone();
    dressHeroOne(b.body, id(), b.scene, tier); const whole = drawn();   // (dressed as he comes: the skin under his own kit is left out from then on)
    doc.hair = { ...(doc.hair ?? {}), beard: 'full' } as never;
    doc.paint = [{ id: 'a', type: 'fill', region: 'forearmLeft', surface: 'both', at: { x: 0.5, y: 0.5, rot: 0, scale: 1, stretch: 1 }, colours: ['#1040C0'], opacity: 1, mirror: false }] as never;
    dressHeroOne(b.body, { ...id(), proportions: { heightScale: 1.03, buildScale: 1.02 } as never, creator: doc }, b.scene, tier);
    expect(b.body.root.scaling.y / was.y).toBeCloseTo(1.03, 3); expect(b.body.root.scaling.x / was.x).toBeGreaterThan(1.03);
    expect(hairMeshesOf(b.body.root).length).toBeGreaterThan(0);
    const R = skinOf(b.body, b.scene)!; expect(finishedPaintOf(R.body)!.pages.length).toBe(new Set(R.parts.map((p) => p.mesh.material)).size);
    const suit = blankDoc(); suit.flags.suit = true; dressHeroOne(b.body, { ...id(), creator: suit }, b.scene, tier); expect(drawn()).not.toBe(whole);
    dressHeroOne(b.body, id(), b.scene, tier); expect(drawn()).toBe(whole); expect(bareScale(b.body.root).y).toBeCloseTo(was.y, 6); b.scene.dispose();
  }, 120_000);
});

describe('the numbers it paints with', () => {
  it('panels read on any cloth', () => { expect([panelOn(linearOf('#F4F4F0')), panelOn(linearOf('#14284B')), panelOn(linearOf('#000000'))]).toEqual([INK, CHALK, CHALK]);
    for (const h of ['#B0202A', '#00E5FF', '#A855F7', '#808080', '#0E6B3C', '#FFD700']) { const c = linearOf(h), p = panelOn(c), hi = Math.max(lum(c), lum(p)), lo = Math.min(lum(c), lum(p)); expect((hi + 0.05) / (lo + 0.05), h).toBeGreaterThan(2.2); } });
  it('a paler skin keeps less of the painted man’s contrast, never none', () => { const k = SKIN_TONES.map((t) => skinContrast(linearOf(t))); for (let i = 1; i < k.length; i++) expect(k[i]).toBeGreaterThanOrEqual(k[i - 1]); expect(k[0]).toBeGreaterThan(0.3); expect(k[k.length - 1]).toBeLessThanOrEqual(1.35); });
  it('the twelve tones stay in order, lighter to darker, each warmer than grey', () => { const k = SKIN_TONES.map((t) => skinAlbedo(linearOf(t))); const o = SKIN_TONES.map((t, i) => [lum(linearOf(t)), lum(k[i])]).sort((a, b) => b[0] - a[0]); for (let i = 1; i < o.length; i++) expect(o[i][1]).toBeLessThan(o[i - 1][1]); for (const c of k) { expect(c[0]).toBeGreaterThan(c[1]); expect(c[1]).toBeGreaterThan(c[2]); } });
  it('a navy shirt stays navy, a black one black, and white trim on white lettering is not lost', () => {
    const navy = clothAlbedo(linearOf('#14284B')); expect(lum(navy)).toBeGreaterThan(lum(linearOf('#14284B')) * 1.5); expect(navy[2]).toBeGreaterThan(navy[0] * 4);
    for (const h of ['#000000', '#B0202A', '#F4F4F0', '#00E5FF']) expect(lum(clothAlbedo(linearOf(h))), h).toBeCloseTo(lum(linearOf(h)), 3);
    expect(trimOn(linearOf('#E4E8EE'), CHALK, navy)).not.toEqual(linearOf('#E4E8EE')); expect(trimOn(linearOf('#FFD700'), INK, linearOf('#F4F4F0'))).toEqual(linearOf('#FFD700'));
  });
  it('all ten digits are drawn', () => { expect(Object.keys(DIGITS)).toHaveLength(10); for (const d of Object.values(DIGITS)) for (const r of [d.o, ...(d.h ?? [])]) for (const [x, y] of r) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(6); expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(10); } });
  it('the wide print stays inside the jersey’s place on both sheets', () => {
    for (const [s, x1] of [[HERO_ONE_SHEETS['jersey.hero_one'], 0.42], [HERO_ONE_PHONE_SHEET, 0.305]] as const) for (const r of [widen(s.print!.front, NUM_WIDE), widen(s.print!.back, NUM_WIDE), widen(s.print!.name, NAME_WIDE)] as Rect[]) { expect(r[0]).toBeGreaterThan(0); expect(r[2]).toBeLessThan(x1); }
    for (const s of [...Object.values(HERO_ONE_SHEETS), HERO_ONE_PHONE_SHEET]) expect((s.zones ?? []).length).toBeLessThanOrEqual(MAX_ZONES);
  });
  it('WebGPU is not painted', () => { expect([canPaint({ isWebGPU: true }), canPaint({})]).toEqual([false, true]); const s = new Scene(new NullEngine()), p = new HeroPaintPlugin(new PBRMaterial('m', s)); expect([p.isCompatible(ShaderLanguage.WGSL), p.getCustomCode('fragment', ShaderLanguage.WGSL)]).toEqual([false, null]); s.dispose(); });
});
describe('a menu option is a face shape', () => {
  it('and a slider of the same name wins', () => {
    expect(finishedFace(id({ nose: 'Wide', mouth: 'Full' }))).toMatchObject({ noseWide: 0.8, lipsFull: 0.85 });
    expect(finishedFace(id({ nose: 'Wide', sliders: { noseWide: 0.2 } })).noseWide).toBeCloseTo(0.2, 5);
    expect(Object.values(finishedFace(id())).filter((v) => v > 0)).toEqual([]);
  });
});

/** How far apart two linear colours look (CIE Lab distance; about 2 is the least an eye tells, 20 is another colour). */
const lab = (c: readonly number[]): number[] => { const [r, g, b] = c, f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116), x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
const apart = (a: readonly number[], b: readonly number[]): number => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
it.each([['him', 'desktop', HERO_ONE_URL], ['him', 'mobile', HERO_ONE_MOBILE_URL], ['her', 'desktop', CAST_ONE_URL], ['her', 'mobile', CAST_ONE_MOBILE_URL]] as const)('%s, %s: everything a player buys or earns looks different from the plain made kit', async (who, tier, url) => {
  const b = await up(url, tier), sex = who === 'him' ? 'kit-male' as const : 'kit-female' as const, free = defaultEquipped(), same: string[] = [];
  const wearing = (slot: 'tops' | 'shorts' | 'shoes', item: string | null): PlayerIdentity => identityFrom({ skins: [], look: { face: { ...defaultFace(), skinTone: SKIN_TONES[0] }, equipped: { ...free, ...(item ? { [slot]: item } : {}) }, jersey: { number: 0, name: '' } } }, { body: sex, guest: false, frame: null, palette: null }, null);
  /** the garment's own colour on every part of the body that draws it */
  const drawn = (slot: string, id: PlayerIdentity): number[][] => { dressHeroOne(b.body, id, b.scene, tier, canFor(sex)); const out: number[][] = []; for (const m of new Set(b.body.meshes.map((q) => q.material))) { if (!(m instanceof PBRMaterial)) continue; const p = paintOf(m); if (p?.kind !== 'cloth') continue; sheetOf(m, tier === 'mobile')?.zones?.forEach((z, i) => { if (z.part === slot) out.push([p.mains[i].x, p.mains[i].y, p.mains[i].z]); }); } return out; };
  for (const slot of ['tops', 'shorts', 'shoes'] as const) {
    const plain = drawn(slot, wearing(slot, null)); expect(plain.length, slot).toBeGreaterThan(0);
    for (const w of [...WEARABLES, ...ALL_EARNED_LOOKS, ...ALL_SEASON_WEARABLES]) { if (w.slot !== slot || w.itemId === free[slot] || KIT_PACKS[w.itemId]) continue;   // (a jersey with a cut of its own is told by the cut: the Gridiron's dark red is near her kit's)
      const d = Math.max(...drawn(slot, wearing(slot, w.itemId)).map((c, i) => apart(c, plain[i]))); if (d < 20) same.push(`${w.itemId} (${w.accent}): ${d.toFixed(1)}`); }
  }
  expect(same).toEqual([]); b.scene.dispose();
}, 60_000);
