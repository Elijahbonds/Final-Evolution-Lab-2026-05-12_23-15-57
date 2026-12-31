// lane/hero-closet: the finished body in a player's look, on the two real files (no GPU: the pictures are in docs/HERO-CLOSET.md).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NullEngine, PBRMaterial, Scene, SceneLoader, ShaderLanguage, TransformNode, type AbstractMesh, type Mesh } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { gateContainerRig } from '../anim/rigNormalize';
import { defaultEquipped, defaultFace, SKIN_TONES, WEARABLES } from '../../closet/wearable-catalog';
import { hairMeshesOf } from '../creator/hair/renderHair';
import { finishHeroOne, steadyShapes, HERO_ONE_MOBILE_URL, HERO_ONE_URL } from './heroOne';
import { CAST_ONE_MOBILE_URL, CAST_ONE_URL } from './castOne';
import { bareScale, dressHeroOne, scalpAsMade, skinOf, finishedFace, isDressed, HERO_ONE_PHONE_SHEET, HERO_ONE_SHEETS, sheetOf } from './heroOneDress';
import { canPaint, CHALK, clothAlbedo, DIGITS, HeroPaintPlugin, INK, linearOf, lum, MAX_ZONES, NAME_WIDE, NUM_WIDE, numberRect, PAINTED_HAIR, paintOf, panelOn, skinAlbedo, skinContrast, trimOn, trimOnDyed, widen, type HeroSheet, type Rect } from './heroOnePaint';
import { skinOwnFinished } from './skinTrue';   // ui.skinTrue ships 1: the tone itself
import { canFor, HERO_ONE_CAN } from './heroOneWho';
import { KIT_PACKS } from './kit';
import { ALL_EARNED_LOOKS } from '../../rewards/earnedLooks';
import { ALL_SEASON_WEARABLES } from '../../season/golden-hour';
import { finishedPaintOf } from '../creator/paint/renderPaint';
import { emptyCreatorDoc as blankDoc } from '../../creator/look/doc';
import { identityFrom, type PlayerIdentity } from './playerIdentity';
import { ownMaterials } from './mirrorLook';

const player = (face: object = {}, palette: Record<string, string> | null = null, body = 'kit-male'): PlayerIdentity => identityFrom({ skins: [], look: { face: { ...defaultFace(), ...face }, equipped: defaultEquipped(), jersey: { number: 0, name: '' } } }, { body, guest: false, frame: null, palette } as never, null);
async function up(url: string, tier: string) {
  const scene = new Scene(new NullEngine()); (scene.metadata ??= {}).felTier = tier;
  const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(`public${url}`).toString('base64'), scene, undefined, '.glb');
  gateContainerRig(c, url); const inst = c.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true });
  const root = inst.rootNodes[0] as TransformNode, meshes = root.getChildMeshes(false) as AbstractMesh[], shared = new Set(meshes.map((m) => m.material));
  ownMaterials(root, meshes); finishHeroOne(meshes, scene, tier);
  return { scene, c, shared, body: { root, skeleton: inst.skeletons[0], meshes }, mat: (n: string) => meshes.map((m) => m.material).find((m) => m?.name === n) as PBRMaterial };
}
const kind = (m: PBRMaterial): string => paintOf(m)?.kind ?? 'none';

describe.each([['desktop', 'kit-male', 'hero_one', HERO_ONE_URL], ['mobile', 'kit-male', 'hero_one', HERO_ONE_MOBILE_URL], ['desktop', 'kit-female', 'cast_one', CAST_ONE_URL], ['mobile', 'kit-female', 'cast_one', CAST_ONE_MOBILE_URL]] as const)('%s, %s', (tier, sex, kit, url) => {
  const id = (face: object = {}, palette: Record<string, string> | null = null): PlayerIdentity => player(face, palette, sex);
  it('every material it dresses is found by name, and the shared file’s own materials are never written', async () => {
    const b = await up(url, tier), d = dressHeroOne(b.body, id({ skinTone: SKIN_TONES[0], eyeColor: '#3A5A7A' }, { jersey: '#B0202A' }), b.scene, tier);
    // (his file's own cut has a hard edge at the back and the temple: he wears the library's Fade, as she can; coordinator, 2026-12-26)
    expect(d).toEqual({ hair: sex === 'kit-male' ? 'Fade' : 'own', ...(tier === 'mobile' ? { skin: 1, cloth: 1 } : { skin: 2, cloth: 4 }) });
    expect([kind(b.mat('skin')), kind(b.mat('eyes')), kind(b.mat(`jersey.${kit}`))]).toEqual(['skin', 'eyes', 'cloth']);
    expect(paintOf(b.mat('skin'))!.tone).toEqual(skinOwnFinished(linearOf(SKIN_TONES[0])));
    for (const m of b.shared) expect((m as unknown as { pluginManager?: { getPlugin(n: string): unknown } })?.pluginManager?.getPlugin('FELHeroPaint') ?? null).toBeNull();
    b.scene.dispose();
  }, 60_000);
  it('what nobody picked stays as made: a new skin leaves the clothes alone, a new shirt leaves the skin alone; the number still goes on', async () => {
    const b = await up(url, tier), made = (b.mat(`jersey.${kit}`).metadata.gltf.extras.felDress as HeroSheet).keys!.main[0];   // the shirt's own colour, as the file states it
    const top = () => paintOf(b.mat(`jersey.${kit}`))!, zone = () => top().mains[(phone ? HERO_ONE_PHONE_SHEET : HERO_ONE_SHEETS['jersey.hero_one']).zones!.findIndex((z) => z.part === 'tops')], phone = tier === 'mobile';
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
    R.body.refreshBoundingInfo(); expect(R.body.getBoundingInfo().boundingBox.maximum.y).toBeLessThan(sex === 'kit-male' ? 1.714 : 1.71);   // the scalp, not the twists over it (1.72)
    expect([R.body.isEnabled(), R.body.isVisible, R.body.getTotalVertices()]).toEqual([false, false, R.body.getTotalVertices()]); expect(R.parts.reduce((a, p) => a + p.count, 0)).toBeGreaterThan(3000);
    expect(skinOf(b.body, b.scene)).toBe(R);
    b.body.root.dispose(); expect(b.scene.meshes.length).toBeLessThan(n); expect(R.body.isDisposed()).toBe(true); b.scene.dispose();
  }, 60_000);
  it('a built style takes the own cut off and its own comes back', async () => {
    const b = await up(url, tier), can = { ...canFor(sex), builtHair: new Set(['Afro']) };
    const drawn = (): number => b.body.meshes.filter((m) => m.isVisible).reduce((a, m) => a + (m as Mesh).getTotalIndices(), 0);
    dressHeroOne(b.body, id(), b.scene, tier, can); const whole = drawn(), own = hairMeshesOf(b.body.root).length, lib = sex === 'kit-male';   // (his cut is the library's from the start, on every device)
   
    expect(dressHeroOne(b.body, id({ hairStyle: 'Afro' }), b.scene, tier, can).hair).toBe('Afro');
    expect(hairMeshesOf(b.body.root).length).toBeGreaterThan(0); expect(own > 0).toBe(lib); if (lib) expect(drawn()).toBe(whole); else expect(drawn()).toBeLessThan(whole);
    const lashes = b.body.meshes.find((m) => m.material?.name === 'hair.brows'); if (lashes) expect(lashes.isVisible).toBe(true);
    dressHeroOne(b.body, id(), b.scene, tier, can); expect([hairMeshesOf(b.body.root).length, drawn()]).toEqual([own, whole]);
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

describe.each([['his', 'kit-male', 'hero_one', HERO_ONE_URL, HERO_ONE_MOBILE_URL], ['her', 'kit-female', 'cast_one', CAST_ONE_URL, CAST_ONE_MOBILE_URL]] as const)('lane/swap-in: %s own file', (_who, sex, kit, desktop, phone) => {
  it.each([['desktop', desktop], ['mobile', phone]] as const)('%s: a picked shirt is the shirt, not its trim; the lettering is the trim, and the side panels stay dark', async (tier, url) => {
    const b = await up(url, tier), at = (part: string): { m: number[]; p: number[]; w: number[] } => { for (const n of [`jersey.${kit}`, `shorts.${kit}`, `shoes.${kit}`]) { const mat = b.mat(n); if (!mat) continue; const zones = (mat.metadata.gltf.extras.felDress as HeroSheet).zones!, i = zones.findIndex((z) => z.part === part); if (i >= 0) { const q = paintOf(mat)!; return { m: q.mains[i].asArray(), p: q.panels[i].asArray(), w: q.trims[i].asArray() }; } } throw new Error(part); };
    const sheet = b.mat(`jersey.${kit}`).metadata.gltf.extras.felDress as HeroSheet, k = sheet.keys!, near = (a: number[], c: readonly number[]): void => c.forEach((v, i) => expect(a[i]).toBeCloseTo(v, 4));
    dressHeroOne(b.body, player({}, null, sex), b.scene, tier);   // nobody picked a colour: the kit as it was made, the figures in its own white
    const q = paintOf(b.mat(`jersey.${kit}`))!; near([...q.keyTrim], k.main); near([...q.keyMain], k.trim);
    near(at('tops').m, k.main); near(at('tops').w, k.trim); near(at('tops').p, k.panel); expect([at('tops').p[3], at('tops').w[3], at('shorts').m[3], at('shoes').m[3]]).toEqual([1, 1, 2, 2]);
    dressHeroOne(b.body, player({}, { jersey: '#F4F4F0', shorts: '#0E6B3C', accent: '#0E6B3C' }, sex), b.scene, tier);
    near(at('tops').m, clothAlbedo(linearOf('#F4F4F0'))); near(at('tops').w, clothAlbedo(linearOf('#0E6B3C'))); near(at('shorts').w, k.trim);   // green on green would not read: her own white
    near(at('shoes').w, clothAlbedo(linearOf('#0E6B3C'))); b.scene.dispose();
  }, 60_000);
  it.each([['desktop', desktop], ['mobile', phone]] as const)('%s: a face of their own goes on every part of the head, and the hair is fitted to that head', async (tier, url) => {
    const b = await up(url, tier), long = (): number[] => b.body.meshes.flatMap((m) => { const g = m.morphTargetManager; return g ? Array.from({ length: g.numTargets }, (_, i) => g.getTarget(i)).filter((t) => t.name === 'faceSquare').map((t) => t.influence) : []; });
    // (the hair's own spread: it is built on the head it finds)
    const wide = (): number => { const p = hairMeshesOf(b.body.root)[0].getVerticesData('position')!; let s = 0; for (let i = 0; i < p.length; i += 3) s += Math.abs(p[i]); return s; };
    dressHeroOne(b.body, player({ hairStyle: 'Afro' }, null, sex), b.scene, tier); const was = wide();
    dressHeroOne(b.body, player({ faceShape: 'Square', hairStyle: 'Afro' }, null, sex), b.scene, tier); expect(long().length).toBeGreaterThan(tier === 'mobile' ? 1 : 2); expect(new Set(long())).toEqual(new Set([0.9])); expect(Math.abs(wide() - was)).toBeGreaterThan(0.01);
    const built = hairMeshesOf(b.body.root)[0]; dressHeroOne(b.body, player({ faceShape: 'Long', hairStyle: 'Afro' }, null, sex), b.scene, tier); expect(hairMeshesOf(b.body.root)[0]).not.toBe(built);
    dressHeroOne(b.body, player({ hairStyle: 'Afro' }, null, sex), b.scene, tier); expect(new Set(long())).toEqual(new Set([0])); expect(wide()).toBeCloseTo(was, 6); b.scene.dispose();
  }, 60_000);
});

describe('the numbers it paints with', () => {
  it('a dyed kit’s trim always reads on its cloth', () => {
    const W = [0.74, 0.72, 0.66] as const, K = [0.012, 0.016, 0.03] as const;
    for (const cloth of ['#F4F4F0', '#101010', '#B0202A', '#14284B', '#FFD700', '#808080', '#A855F7']) for (const want of ['#FFD700', '#F4F4F0', '#101010', cloth]) { const m = clothAlbedo(linearOf(cloth)), t = trimOnDyed(clothAlbedo(linearOf(want)), m, W, K), a = lum(t) + 0.05, c = lum(m) + 0.05; expect(Math.max(a, c) / Math.min(a, c), `${want} on ${cloth}`).toBeGreaterThan(1.9); }
  });
  it('panels read on any cloth', () => { expect([panelOn(linearOf('#F4F4F0')), panelOn(linearOf('#14284B')), panelOn(linearOf('#000000'))]).toEqual([INK, CHALK, CHALK]);
    for (const h of ['#B0202A', '#00E5FF', '#A855F7', '#808080', '#0E6B3C', '#FFD700']) { const c = linearOf(h), p = panelOn(c), hi = Math.max(lum(c), lum(p)), lo = Math.min(lum(c), lum(p)); expect((hi + 0.05) / (lo + 0.05), h).toBeGreaterThan(2.2); } });
  it('a paler skin keeps less of the painted man’s contrast, never none', () => { const k = SKIN_TONES.map((t) => skinContrast(linearOf(t))); for (let i = 1; i < k.length; i++) expect(k[i]).toBeGreaterThanOrEqual(k[i - 1]); expect(k[0]).toBeGreaterThan(0.3); expect(k[k.length - 1]).toBeLessThanOrEqual(1.35); });
  it('the twelve tones stay in order, lighter to darker, each warmer than grey', () => { const k = SKIN_TONES.map((t) => skinAlbedo(linearOf(t))); const o = SKIN_TONES.map((t, i) => [lum(linearOf(t)), lum(k[i])]).sort((a, b) => b[0] - a[0]); for (let i = 1; i < o.length; i++) expect(o[i][1]).toBeLessThan(o[i - 1][1]); for (const c of k) { expect(c[0]).toBeGreaterThan(c[1]); expect(c[1]).toBeGreaterThan(c[2]); } });
  it('a navy shirt stays navy, a black one black, and white trim on white lettering is not lost', () => {
    const navy = clothAlbedo(linearOf('#14284B')); expect(lum(navy)).toBeGreaterThan(lum(linearOf('#14284B')) * 1.5); expect(navy[2]).toBeGreaterThan(navy[0] * 4);
    for (const h of ['#000000', '#B0202A', '#F4F4F0', '#00E5FF']) expect(lum(clothAlbedo(linearOf(h))), h).toBeCloseTo(lum(linearOf(h)), 3);
    expect(trimOn(linearOf('#E4E8EE'), CHALK, navy)).not.toEqual(linearOf('#E4E8EE')); expect(trimOn(linearOf('#FFD700'), INK, linearOf('#F4F4F0'))).toEqual(linearOf('#FFD700'));
  });
  it('a number is as wide on her shirt as on his, though hers was painted with two figures; the painted one is always covered', () => {
    const his: Rect = [0.1793, 0.2259, 0.2371, 0.3181], hers: Rect = [0.1286, 0.2279, 0.2489, 0.3199], shape = (r: Rect): number => (r[2] - r[0]) / (r[3] - r[1]);
    expect(shape(numberRect(hers)) / shape(numberRect(his))).toBeCloseTo(1, 1); for (const r of [his, hers]) { const q = numberRect(r); expect(q[0]).toBeLessThanOrEqual(r[0]); expect(q[2]).toBeGreaterThanOrEqual(r[2]); }
  });
  it('all ten digits are drawn', () => { expect(Object.keys(DIGITS)).toHaveLength(10); for (const d of Object.values(DIGITS)) for (const r of [d.o, ...(d.h ?? [])]) for (const [x, y] of r) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(6); expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(10); } });
  it('the wide print stays inside the jersey’s place on both sheets', () => {
    for (const [s, x1] of [[HERO_ONE_SHEETS['jersey.hero_one'], 0.42], [HERO_ONE_PHONE_SHEET, 0.305]] as const) for (const r of [widen(s.print!.front, NUM_WIDE), widen(s.print!.back, NUM_WIDE), widen(s.print!.name, NAME_WIDE)] as Rect[]) { expect(r[0]).toBeGreaterThan(0); expect(r[2]).toBeLessThan(x1); }
    for (const s of [...Object.values(HERO_ONE_SHEETS), HERO_ONE_PHONE_SHEET]) expect((s.zones ?? []).length).toBeLessThanOrEqual(MAX_ZONES);
  });
  it('the light rig’s floor is in the eye’s own colours: flat, it is more light than a brown iris gives back and turns it slate', () => {
    const s = new Scene(new NullEngine()), code = new HeroPaintPlugin(new PBRMaterial('m', s)).getCustomCode('fragment', ShaderLanguage.GLSL)!.CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION; s.dispose();
    expect(code).toMatch(/defined\(FEL_HP_EYES\) && !defined\(EMISSIVE\)\s+finalEmissive = max\(vec3\(0\.0\), finalEmissive - vEmissiveColor \* vLightingIntensity\.y \* \(1\.0 - min\(surfaceAlbedo/);
    const iris = [0.0495, 0.0173, 0.0058], warm = (c: number[]): number => c[0] / c[2], lit = 0.7;
    expect(warm(iris.map((c) => c * lit + 0.06))).toBeLessThan(1.6); expect(warm(iris.map((c) => c * lit + 0.06 * c))).toBeGreaterThan(8);
  });
  it('every name the shader uses is declared in the mode that uses it (a card compiles it, no test does: an eye was invisible in the 1v1, 2026-12-26)', () => {
    const s = new Scene(new NullEngine()), p = new HeroPaintPlugin(new PBRMaterial('m', s)), code = p.getCustomCode('fragment', ShaderLanguage.GLSL)!, u = p.getUniforms(); s.dispose();
    const on = (src: string, d: readonly string[]): string => {   // the lines this set of defines keeps
      const out: string[] = [], st: boolean[] = [], ask = (x: string): boolean => new Function(`return ${x.replace(/defined\((\w+)\)/g, (_, n: string) => String(d.includes(n)))}`)() as boolean;
      for (const l of src.split('\n')) { const t = l.trim(); if (t.startsWith('#ifdef ')) st.push(d.includes(t.split(' ')[1])); else if (t.startsWith('#ifndef ')) st.push(!d.includes(t.split(' ')[1])); else if (t.startsWith('#if ')) st.push(ask(t.slice(4).split('//')[0])); else if (t.startsWith('#else')) st.push(!st.pop()); else if (t.startsWith('#endif')) st.pop(); else if (st.every(Boolean)) out.push(l.split('//')[0]); }
      expect(st).toEqual([]); return out.join('\n');
    };
    const LIT = ['REFLECTION', 'SPECULARTERM'], sets = [['FEL_HP_EYES'], ['FEL_HP_SKIN'], ['FEL_HP_SKIN', 'FEL_HP_LINE'], ['FEL_HP_SKIN', 'FEL_HP_LINE', 'FEL_HP_CLEAN', 'FEL_HP_BROW', 'FEL_HP_OVER'], ['FEL_HP_CLOTH'], ['FEL_HP_CLOTH', 'FEL_HP_PRINT', 'FEL_HP_OVER']];
    for (const d of sets) {
      const defs = on(`${u.fragment}\n${code.CUSTOM_FRAGMENT_DEFINITIONS}`, [...d, ...LIT]), all = on(Object.values(code).join('\n') + u.fragment, [...d, ...LIT]);
      const has = new Set([...defs.matchAll(/\b(?:float|vec[234]|bool|sampler2D)\s+([^;(]+)[;(]/g)].flatMap((m) => m[1].split(',').map((x) => x.trim().split(/[\s=]/)[0])));
      expect([...new Set(all.match(/\bfelHp\w+/g))].filter((n) => !has.has(n)), d.join(' ')).toEqual([]);
    }
  });
  it('the colour hook uses nothing that only main has: the engine puts it in a function above main, and one such name took the clothes off everybody (2026-12-31)', () => {
    const s = new Scene(new NullEngine()), code = new HeroPaintPlugin(new PBRMaterial('m', s)).getCustomCode('fragment', ShaderLanguage.GLSL)!.CUSTOM_FRAGMENT_UPDATE_ALBEDO.replace(/\/\/.*$/gm, ''); s.dispose();
    expect(code).toContain('surfaceAlbedo'); expect(code.match(/\b(?:viewDirectionW|normalW|geometricNormalW|uvOffset|aoOut|reflectivityOut|microSurface|roughness|final\w+)\b/g) ?? []).toEqual([]);
  });
  it('hair painted on the scalp stays hair, whatever the skin: both files measured, scalp under the line, a beard over it', () => {
    expect(PAINTED_HAIR[0]).toBeGreaterThanOrEqual(0.12); expect(PAINTED_HAIR[1]).toBeLessThanOrEqual(0.3);
    const s = new Scene(new NullEngine()), code = new HeroPaintPlugin(new PBRMaterial('m', s)).getCustomCode('fragment', ShaderLanguage.GLSL)!.CUSTOM_FRAGMENT_UPDATE_ALBEDO; s.dispose();
expect(code).toContain('smoothstep(0.12, 0.30, dl)'); expect(code).toMatch(/toned = mix\(toned, mix\(felHpSc[^;]*skin, bare\), hair\)/);
  });
  it('a body worn as made keeps its painted skin, and its scalp still takes the hair’s colour', async () => {
    for (const [url, tier] of [[HERO_ONE_URL, 'desktop'], [HERO_ONE_MOBILE_URL, 'mobile'], [CAST_ONE_URL, 'desktop'], [CAST_ONE_MOBILE_URL, 'mobile']] as const) {
      const b = await up(url, tier), n = scalpAsMade(b.body.meshes, tier); expect(n, url).toBeGreaterThan(0);
      const p = b.body.meshes.map((m) => (m.material?.name.startsWith('skin') ? paintOf(m.material as PBRMaterial) : null)).find((x) => x && x.scalp.w > 0)!;
      expect([p.contrast, p.kind], url).toEqual([0, 'skin']); expect(p.scalp.x).toBeLessThan(0.012); expect(p.scalp.w > 1, `${url}: darkest under his curls, and her braids have no hem`).toBe(url.includes('hero-one')); expect(p.cleanRect.z, url).toBe(tier === 'mobile' ? 0.5 : 1); b.scene.dispose();
    }
  }, 60_000);
  it('WebGPU is not painted', () => { expect([canPaint({ isWebGPU: true }), canPaint({})]).toEqual([false, true]); const s = new Scene(new NullEngine()), p = new HeroPaintPlugin(new PBRMaterial('m', s)); expect([p.isCompatible(ShaderLanguage.WGSL), p.getCustomCode('fragment', ShaderLanguage.WGSL)]).toEqual([false, null]); s.dispose(); });
});
it.each([HERO_ONE_MOBILE_URL, CAST_ONE_MOBILE_URL, HERO_ONE_URL, CAST_ONE_URL])('%s: a blink or a shout needs no new shader: every mesh that moves says its most up front', async (url) => {
  const b = await up(url, url.includes('mobile') ? 'mobile' : 'desktop'), of = () => b.body.meshes.filter((m) => m.morphTargetManager?.numTargets).map((m) => m.morphTargetManager!);
  const asked = () => of().map((M) => M.numMaxInfluencers || M.numInfluencers);   // what the engine builds the shader for
  expect(steadyShapes(b.body.meshes)).toBe(of().length); expect(of().length).toBeGreaterThan(1); const was = asked(); expect(was).toEqual(of().map((M) => M.numTargets));
  for (const M of of()) for (let t = 0; t < M.numTargets; t += 3) M.getTarget(t).influence = 0.5; expect(asked()).toEqual(was); expect(steadyShapes(b.body.meshes)).toBe(0); b.scene.dispose();
}, 60_000);

describe('a menu option is a face shape', () => {
  it('and a slider of the same name wins', () => {
    expect(finishedFace(player({ nose: 'Wide', mouth: 'Full' }))).toMatchObject({ noseWide: 0.8, lipsFull: 0.85 });
    expect(finishedFace(player({ nose: 'Wide', sliders: { noseWide: 0.2 } })).noseWide).toBeCloseTo(0.2, 5);
    expect(Object.values(finishedFace(player())).filter((v) => v > 0)).toEqual([]);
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
