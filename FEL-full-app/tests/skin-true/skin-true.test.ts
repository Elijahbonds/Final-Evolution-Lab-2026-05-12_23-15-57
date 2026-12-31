// ui.skinTrue (lane/skin-true): the skin a player picks is the skin the body has, for every swatch of the Closet, on him and on her.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Color3, CreateBox, MaterialPluginBase, Mesh, NullEngine, PBRMaterial, Scene, Texture } from '@babylonjs/core';
import { light, SKIN_DEEP_KEEP, SKIN_SOFT, skinDeep, skinShown, skinSofter } from '@/lib/closet/skinColour';
import { applySkinForm, FORM_NONE, formShare, SKIN_FORM, SKIN_FORM_PLUGIN, type SkinFormPlugin } from '@/lib/babylon/core/skinForm';
import { applySkinOthers, DEEP_SKINS, deepSkinOf, SKIN_GLOW_PLUGIN, SKIN_OTHERS, skinOthersOn } from '@/lib/babylon/core/skinOthers';
import { COACH_BODY_URL, KIT_BODY_URL } from '@/lib/babylon/core/heroBody';
import { SKIN_TONES } from '@/lib/closet/wearable-catalog';
import { applySkinMap, skinFor } from '@/lib/babylon/core/playerIdentity';
import { readdirSync, readFileSync } from 'node:fs';
import sharp from 'sharp';
import { linearOf } from '@/lib/babylon/core/heroOnePaint';
import { SKIN_LIGHT, skinLightWay } from '@/lib/babylon/core/skinLight';
import { SKIN_THROUGH_PLUGIN } from '@/lib/babylon/core/skinThrough';
import { keepsTodaysSkin, keepTodaysSkin, SKIN_TRUE, skinOwn, skinOwnFinished, skinOwnOf, skinTrueOn, skinTrueShare } from '@/lib/babylon/core/skinTrue';
import { liftBlackMaterials } from '@/lib/babylon/scene/LightRig';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';

const lin = (v: number): number => (v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92), L = (r: number, g: number, b: number): number => { const y = 0.2126 * r + 0.7152 * g + 0.0722 * b; return 116 * (y > 0.008856 ? Math.cbrt(y) : 7.787 * y + 16 / 116) - 16; };
const lumOf = (c: readonly number[]): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const picked = (hex: string): number => { const c = Color3.FromHexString(hex); return L(lin(c.r), lin(c.g), lin(c.b)); };
let engine: NullEngine, scene: Scene;
/** The lightness of the skin's own mean: the photograph's mean in light, times what it is multiplied by. */
const worn = (hex: string, sex: 'male' | 'female', matched = false): number => { const m = new PBRMaterial('skin', scene), t = Color3.FromHexString(hex), e = skinFor(t, sex)!.meanRGB; applySkinMap(m, t, scene, sex, matched); const c = m.albedoColor; return L(lin(e[0] / 255) * c.r, lin(e[1] / 255) * c.g, lin(e[2] / 255) * c.b); };

beforeEach(() => { resetFeelForTests(); setFeelUser(true); setFeelSession(null); engine = new NullEngine(); scene = new Scene(engine); scene.metadata = { felModeId: 'onevone' }; });
afterEach(() => { scene.dispose(); engine.dispose(); resetFeelForTests(); });
const TO_LIGHT = Array.from({ length: 256 }, (_, i) => light(i / 255));

describe('ui.skinTrue', () => {
  it('ships on, in the code and on the panel (the owner, 2026-12-30)', () => { expect(SKIN_TRUE).toBe(1); expect(FEEL_KNOB_BY_ID.get('ui.skinTrue')?.def).toBe(1); expect(SKIN_DEEP_KEEP).toBe(0.3); });
  it('on, every swatch is worn at its own lightness, on him and on her; the deepest four keep room for a face and stay apart', () => {
    setFeelOverride('ui.skinTrue', 1);
    for (const sex of ['male', 'female'] as const) for (const t of SKIN_TONES) { const at = SKIN_TONES.indexOf(t); for (const matched of [false, true]) { const w = worn(t, sex, matched); if (at < 8) expect(Math.abs(w - picked(t)), `${sex} ${t}`).toBeLessThan(1); else { expect(w, t).toBeGreaterThan(16); expect(w, t).toBeLessThan(picked(t) + 14); expect(worn(SKIN_TONES[at - 1], sex, matched) - w, t).toBeGreaterThan(1.7); } } }
  });
  it('off, it is as before: the middle ones 12 or more too light, the four lightest within 7 of each other', () => {
    setFeelOverride('ui.skinTrue', 0);
    expect(worn('#6F4321', 'male') - picked('#6F4321')).toBeGreaterThan(12); expect(worn('#8D5524', 'male') - picked('#8D5524')).toBeGreaterThan(12);
    expect(worn(SKIN_TONES[0], 'male') - worn(SKIN_TONES[3], 'male')).toBeLessThan(7);
  });
  it('a finished body wears the same colour at the same lightness, so a skin does not jump from one to the other', () => {
    expect(readFileSync('lib/babylon/core/heroOneDress.ts', 'utf8')).toContain("p.tone = 'signature' in id ? tone : skinTrueOn(scene) && !keepsTodaysSkin(body.root) ? skinOwnFinished(tone) : skinAlbedo(tone);"); setFeelOverride('ui.skinTrue', 1);
    for (const t of SKIN_TONES) expect(Math.abs(L(...skinOwnFinished(linearOf(t))) - worn(t, 'male')), t).toBeLessThan(0.5);
  });
  it('the Closet swatch shows the colour the body wears once the switch is on, and stands for the same tone', () => {
    setFeelOverride('ui.skinTrue', 0); for (const t of SKIN_TONES) expect(skinShown(t)).toBe(t); setFeelOverride('ui.skinTrue', 1);
    SKIN_TONES.forEach((t, i) => { if (i < 8) expect(skinShown(t)).toBe(t); else expect(Math.abs(picked(skinShown(t)) - worn(t, 'male')), t).toBeLessThan(0.6); });
    for (const f of ['components/closet-view.tsx', 'components/closet/builder-tabs.tsx']) expect(readFileSync(f, 'utf8'), f).toContain('<ColourRow label="Skin tone" swatches={SKIN_TONES} shown={skinShown}');
    expect(readFileSync('lib/closet/skinColour.ts', 'utf8')).not.toMatch(/from '@babylonjs/);
  });
  it('the floor of light glows with the skin itself: on #5A351A as much less than on the paler #6F4321 as it is deeper; off, more, as before', () => {
    const lit = (hex: string, floorFirst: boolean): number => { const mesh = new Mesh('Body', scene), m = new PBRMaterial('skin', scene), t = Color3.FromHexString(hex); mesh.material = m; m.albedoTexture = new Texture(null, scene); if (floorFirst) liftBlackMaterials(scene); applySkinMap(m, t, scene, 'male'); liftBlackMaterials(scene); const e = m.emissiveColor; mesh.dispose(); return 0.2126 * e.r + 0.7152 * e.g + 0.0722 * e.b; };
    setFeelOverride('ui.skinTrue', 0); expect(lit('#5A351A', false)).toBeGreaterThan(lit('#6F4321', false) * 1.5);
    setFeelOverride('ui.skinTrue', 1);
    for (const first of [false, true]) for (const t of SKIN_TONES) { const c = Color3.FromHexString(t); expect(lit(t, first), `${t} ${first}`).toBeCloseTo(0.06 * lumOf(skinOwnOf(c)), 4); }
  });
  it('ui.skinLight ships 1; at 0 it touches nothing; 1 is the finished bodies own mend; 2 keeps the starting skin and every lighter one', () => {
    expect(SKIN_LIGHT).toBe(1); expect(FEEL_KNOB_BY_ID.get('ui.skinLight')?.def).toBe(1); setFeelOverride('ui.skinLight', 0);
    const at = (hex: string): PBRMaterial => { const m = new PBRMaterial('skin', scene); applySkinMap(m, Color3.FromHexString(hex), scene, 'male'); return m; }, plug = (m: PBRMaterial): unknown => m.pluginManager?.getPlugin(SKIN_THROUGH_PLUGIN) ?? null;
    const was = at('#241509'); expect(was.subSurface.translucencyColor).toBeNull(); expect(plug(was)).toBeNull();
    setFeelOverride('ui.skinLight', 1); expect(plug(at('#241509'))).not.toBeNull();
    setFeelOverride('ui.skinLight', 2); const lum = SKIN_TONES.map((t) => { const c = at(t).subSurface.translucencyColor!; return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; });
    for (let i = 0; i < 5; i++) expect(lum[i], SKIN_TONES[i]).toBeCloseTo(lum[0], 6);
    for (let i = 5; i < 12; i++) expect(lum[i], SKIN_TONES[i]).toBeLessThan(lum[i - 1]); expect(lum[11]).toBeLessThan(lum[0] * 0.05);
    scene.metadata = { felModeId: 'karate' }; expect(at('#241509').subSurface.translucencyColor).toBeNull();
  });
  it('the Physics Arena and Karate Endless keep the skin of before; the Dunk Contest and the Dunk Duel follow (the owner: colour only)', () => {
    for (const m of ['onevone', 'dunk', 'dunkduel']) { scene.metadata = { felModeId: m }; expect(skinTrueOn(scene), m).toBe(true); expect(skinLightWay(scene), m).toBe(1); }
    for (const m of ['karate', 'physics_arena_3v3']) { scene.metadata = { felModeId: m }; expect(skinTrueOn(scene), m).toBe(false); expect(skinLightWay(scene), m).toBe(0); }
  });
  it('a Studio game’s onlooker and a finished opponent keep the skin of before; the story’s trainer wears the new one', () => {
    const colour = (today: boolean): Color3 => { const m = new PBRMaterial('skin', scene); applySkinMap(m, Color3.FromHexString('#6F4321'), scene, 'male', false, today); if (today) expect(m.pluginManager?.getPlugin(SKIN_THROUGH_PLUGIN) ?? null).toBeNull(); return m.albedoColor; };
    const on = colour(false), kept = colour(true); setFeelOverride('ui.skinTrue', 0); setFeelOverride('ui.skinLight', 0); expect(kept.equalsWithEpsilon(colour(false), 1e-6)).toBe(true); expect(kept.r).toBeGreaterThan(on.r * 1.2);
    const root = {}; expect(keepsTodaysSkin(root)).toBe(false); keepTodaysSkin(root); expect(keepsTodaysSkin(root)).toBe(true); expect(readFileSync('lib/nexus-studio/castLayer.ts', 'utf8')).toMatch(/keepTodaysSkin\(s\.root\);.*\n\s*applyIdentity\(s, id\);/); expect(readFileSync('lib/babylon/adventure/story/trainerView.ts', 'utf8')).not.toContain('keepTodaysSkin'); expect(readFileSync('lib/babylon/core/CharacterLibrary.ts', 'utf8')).not.toContain('keepTodaysSkin');   // (a finished opponent wears the roster's own skin as it is, and the new skin's shine: heroOneDress.ts, lane/rivals-one)
  });
  it('a share is one of light and has a ceiling', () => { expect(skinTrueShare(lin(0.5), 0.5)).toBeCloseTo(1, 6); expect(skinTrueShare(1, 0.05)).toBe(3); expect(skinTrueShare(0, 0.5)).toBe(0); });
});

const lab = (c: readonly number[]): { s: number; h: number } => { const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116), x = f((0.4124 * c[0] + 0.3576 * c[1] + 0.1805 * c[2]) / 0.9505), y = f(lumOf(c)), z = f((0.0193 * c[0] + 0.1192 * c[1] + 0.9505 * c[2]) / 1.089), a = 500 * (x - y), b = 200 * (y - z); return { s: Math.hypot(a, b), h: Math.atan2(b, a) * 180 / Math.PI }; };
describe('the second round (the owner, 2026-12-30, "Yes to both")', () => {
  it('ui.skinSoft ships 1: tones 4 to 7 lose half or more of their colour strength and keep their hue; none moves in lightness; at 0 the swatch itself', () => {
    expect(SKIN_SOFT).toBe(1); expect(FEEL_KNOB_BY_ID.get('ui.skinSoft')?.def).toBe(1);
    SKIN_TONES.forEach((t, i) => { const c = linearOf(t), o = skinOwn(c), d = skinDeep(c); expect(Math.abs(L(...o) - L(...d)), t).toBeLessThan(0.3); expect(lab(o).s, t).toBeLessThan(lab(d).s + 0.2);
      if (i >= 3 && i <= 6) { expect(lab(o).s / lab(d).s, t).toBeLessThan(0.55); expect(lab(o).s, t).toBeGreaterThan(16); expect(Math.abs(lab(o).h - lab(d).h), t).toBeLessThan(1); } });
    setFeelOverride('ui.skinSoft', 0); for (const t of SKIN_TONES) { const c = linearOf(t); skinOwn(c).forEach((v, k) => expect(v, t).toBeCloseTo(skinDeep(c)[k], 9)); }
  });
  it('a colour nobody has as a skin stays what it was picked: green, blue, gray, white, a loud orange', () => { for (const t of ['#3CB043', '#3A6EA5', '#808080', '#FFFFFF', '#FF7A00', '#7C3AED']) { const c = linearOf(t); skinSofter(c).forEach((v, k) => expect(Math.abs(v - c[k]), t).toBeLessThan(0.004)); } });
  it('ui.skinForm ships 1: more of it the deeper the tone, a little on #6F4321, none on the seven lighter ones, which get no plugin at all; it goes with the tone and with ui.skinTrue', () => {
    expect(SKIN_FORM).toBe(1); expect(FEEL_KNOB_BY_ID.get('ui.skinForm')?.def).toBe(1); expect(formShare(FORM_NONE)).toBe(0); expect(formShare(0)).toBe(1);
    const plug = (m: PBRMaterial): SkinFormPlugin | null => m.pluginManager?.getPlugin<SkinFormPlugin>(SKIN_FORM_PLUGIN) ?? null;
    SKIN_TONES.forEach((t, i) => { const m = new PBRMaterial('skin', scene); applySkinMap(m, Color3.FromHexString(t), scene, 'male'); if (i < 7) expect(plug(m), t).toBeNull(); else { expect(plug(m)!.share, t).toBeGreaterThan(i === 7 ? 0.3 : 0.55); expect(plug(m)!.share, t).toBeGreaterThan(i === 7 ? 0 : formShare(lumOf(linearOf(SKIN_TONES[i - 1])))); } });
    const m = new PBRMaterial('skin', scene), deep = Color3.FromHexString('#241509'); applySkinForm(m, deep, scene); expect(plug(m)!.share).toBeGreaterThan(0.9); applySkinForm(m, Color3.FromHexString('#C68642'), scene); expect(plug(m)!.share).toBe(0);
    setFeelOverride('ui.skinTrue', 0); applySkinForm(m, deep, scene); expect(plug(m)!.share).toBe(0); setFeelOverride('ui.skinTrue', 1); scene.metadata = { felModeId: 'karate' }; const k = new PBRMaterial('skin', scene); applySkinForm(k, deep, scene); expect(plug(k)).toBeNull();
  });
  it('ui.skinOthers ships 1: the coach and the opponents, the Dunk Contest and Duel by the same switch; the story’s people too (the owner, 2026-12-30, “Yes I do”); not an onlooker, a kit body, the Physics Arena or Karate Endless', () => {
    expect(SKIN_OTHERS).toBe(1); expect(FEEL_KNOB_BY_ID.get('ui.skinOthers')?.def).toBe(1); const rival = { url: '/models/rivals/ace.glb'}, coach = { url: COACH_BODY_URL};
    const at = (mode: string, who: Parameters<typeof skinOthersOn>[1]): boolean => skinOthersOn({ metadata: { felModeId: mode } }, who);
    for (const m of ['onevone', 'threevthree', 'tennis', 'dunk', 'dunkduel', 'adventure', 'coast_zone', 'sanctuary']) { expect(at(m, rival), m).toBe(true); expect(at(m, coach), m).toBe(true); expect(at(m, { ...rival, onlooker: true }), m).toBe(false); expect(at(m, { url: KIT_BODY_URL.male }), m).toBe(false); }
    for (const m of ['karate', 'physics_arena', 'physics_arena_3v3']) { expect(at(m, rival), m).toBe(false); expect(at(m, coach), m).toBe(false); }
    setFeelOverride('ui.skinOthers', 0); expect(at('onevone', rival)).toBe(false);
  });
  it('a deep opponent and the coach get the deep player’s light, by the same rule; a light one, an onlooker and Karate Endless get none', () => {
    const share = (url: string, mode = 'onevone', onlooker = false): number | null => { const m = new Mesh('b', scene); m.material = new PBRMaterial('skin', scene); applySkinOthers([m], { metadata: { felModeId: mode } }, { url, onlooker }); return m.material.pluginManager?.getPlugin<SkinFormPlugin>(SKIN_FORM_PLUGIN)?.share ?? null; };
    for (const k of Object.keys(DEEP_SKINS)) if (k !== 'coach') { expect(share(`/models/rivals/${k}.glb`), k).toBe(formShare(DEEP_SKINS[k]) * SKIN_FORM); expect(share(`/models/rivals/${k}.lod1.glb`), k).toBeGreaterThan(0.4); }
    expect(share(COACH_BODY_URL)).toBeCloseTo(formShare(0.107)); expect(share('/models/rivals/bolt.glb')).toBeNull(); expect(share('/models/rivals/ace.glb', 'onevone', true)).toBeNull(); expect(share('/models/rivals/ace.glb', 'karate')).toBeNull(); expect(deepSkinOf('/models/rivals/constructor.glb')).toBeNull();
    setFeelOverride('ui.skinForm', 0); expect(share('/models/rivals/ace.glb')).toBeNull();
  });
  it('a deep skin and a light one never share a shader, whatever the stage adds afterwards (the light one was not drawn: its buffer has no room for the light)', () => {
    class Stage extends MaterialPluginBase { constructor(m: PBRMaterial) { super(m, 'StageLater', 400, {}); this._enable(true); } getClassName(): string { return 'StageLater'; } isCompatible(): boolean { return true; } }
    const key = (url: string | null, dress: (m: PBRMaterial) => void = () => {}): string => { const mesh = CreateBox('b', {}, scene), m = new PBRMaterial('skin', scene); mesh.material = m; if (url) applySkinOthers([mesh], scene, { url }); dress(m); new Stage(m); m.isReadyForSubMesh(mesh, mesh.subMeshes[0]); return String(mesh.subMeshes[0].materialDefines); };
    const deep = key('/models/rivals/ace.glb'), pale = key('/models/rivals/mako.glb'), plain = key(null), player = key(null, (m) => applySkinForm(m, Color3.FromHexString('#241509'), scene));
    expect(deep.length).toBeGreaterThan(100); expect(new Set([deep, pale, plain, player]).size).toBe(4); expect(key('/models/rivals/lux.glb')).toBe(deep);
    for (const [k, on] of [[deep, true], [pale, false], [plain, false], [player, true]] as const) expect(k.includes('FEL_SKIN_FORM')).toBe(on);
  });
  it('how light each of them is, is what their file says, and nobody deep is left out', async () => {
    const files = [...readdirSync('public/models/rivals').filter((f) => /^[a-z]+\.glb$/.test(f)).map((f) => `public/models/rivals/${f}`), 'public/models/coach/fel-elijah-coach.prep2.mobile.glb'];
    for (const file of files) {
      const b = readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + n)), t = j.textures[j.materials.find((m: { name: string }) => /^skin/i.test(m.name)).pbrMetallicRoughness.baseColorTexture.index];
      const v = j.bufferViews[j.images[t.source ?? t.extensions.EXT_texture_webp.source].bufferView], at = 28 + n + (v.byteOffset ?? 0), px = await sharp(b.subarray(at, at + v.byteLength)).removeAlpha().raw().toBuffer(); let sum = 0;
      for (let i = 0; i < px.length; i += 3) sum += 0.2126 * TO_LIGHT[px[i]] + 0.7152 * TO_LIGHT[px[i + 1]] + 0.0722 * TO_LIGHT[px[i + 2]];
      const lum = sum / (px.length / 3), told = deepSkinOf('/' + file); if (told === null) expect(lum, file).toBeGreaterThan(FORM_NONE); else expect(told, file).toBeCloseTo(lum, 2);
    }
  }, 60000);
  it('it goes on the skin alone, once, and the bodies are asked where they arrive', () => {
    const body = (): Mesh[] => ['skin', 'skin.face', 'jersey', 'hair'].map((n) => { const m = new Mesh(n, scene); m.material = new PBRMaterial(n, scene); return m; }), ms = body(), who = { url: '/models/rivals/ace.glb'};
    expect(applySkinOthers(ms, scene, who)).toBe(2); expect(applySkinOthers(ms, scene, who)).toBe(2);
    for (const m of ms) for (const p of [SKIN_THROUGH_PLUGIN, SKIN_GLOW_PLUGIN]) expect(!!m.material!.pluginManager?.getPlugin(p), m.name).toBe(m.name.startsWith('skin'));
    expect(readFileSync('lib/babylon/core/CharacterLibrary.ts', 'utf8')).toContain('if (!mirror) applySkinOthers(meshes, scene, { url: effectiveUrl, onlooker: opts.onlooker });'); expect(readFileSync('lib/babylon/visual/Onlookers.ts', 'utf8')).toContain('onlooker: true');
  });
});
