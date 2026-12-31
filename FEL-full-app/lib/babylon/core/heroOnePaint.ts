// HERO-CLOSET (lane/hero-closet, 2026-12-24) — a finished body's own maps, in a player's colours. One material plugin: no extra draw, no
// extra material, no second set of maps, and nothing read back from the GPU (a phone's maps are compressed). A body nobody dressed never
// gets it, so it draws exactly as it was made.
//
// CLOTH. The kit's map is painted in three colours (`HeroKeys`: the cloth, the panels and lettering, the trim), and every texel is one of
// them, or a blend at an edge, times a fold's shade. The shader splits it back into those shares and puts the player's three colours in
// their place, shade kept: the folds, the knit and the crisp edges stay the ones that were baked. `HeroZone`s say which part of the sheet
// is which garment: a phone wears one mesh and one sheet.
// SKIN. A texel is the body's mean skin times its detail (pores, palms, lips, knuckles). The player's tone replaces the mean and the
// detail's light and dark is kept as a RATIO, raised to `skinContrast`: the painted man is dark-skinned, and his full range on a pale tone
// would read as dirt, where a real pale skin's is narrow. Its hue is kept, so lips and cheeks stay redder than the skin round them.
// EYES. The iris takes the player's colour, its streaks kept; the white and the pupil stay.
// PRINT. The painted number (and the small word over the back's) gives way to the player's own, drawn once into one small mask.
//
// WebGL (GLSL). On WebGPU `canPaint` says no and the rule (heroOneWho.ts) leaves a dressed look on today's body.

import { BROW_GLSL, type BrowPlace, type BrowStyle } from './finishedBrows';
import { Color3, DynamicTexture, MaterialPluginBase, PBRMaterial, RegisterClass, ShaderLanguage, Texture, Vector4 } from '@babylonjs/core';
import type { AbstractEngine, BaseTexture, Material, Nullable, Scene, SubMesh, UniformBuffer } from '@babylonjs/core';

export type RGB = readonly [number, number, number];
export type Rect = readonly [number, number, number, number];   // u0, v0, u1, v1 on the sheet
/** The three colours (linear) a kit's map is painted in. The cloth and the panels must be near grey and the trim saturated. */
export interface HeroKeys { main: RGB; panel: RGB; trim: RGB }
/** One garment's place on its sheet; the first zone whose rect holds the texel wins, `rect` null is everything left. */
export interface HeroZone { part: 'tops' | 'shorts' | 'shoes' | 'soles' | 'hair'; rect: Rect | null; sat?: 'main' | 'trim' }
/** `sat` (docs/CAST-ONE.md 7): which of the zone's three painted colours is the saturated one. 'main': the cloth is coloured and the trim near white; 'trim' (and
 *  when left out): the cloth is near white and the trim coloured. */
/** What the file says about its own maps (`felDress`, docs/HERO-CLOSET.md). */
export interface HeroSheet {
  keys?: HeroKeys;
  zones?: readonly HeroZone[];
  /** where the painted number and the word over the back's sit; `mirrored`: painted reversed, as the game draws bodies */
  print?: { front: Rect; back: Rect; name: Rect };
  /** the mean colour (linear) of the skin the map shows, clothes and hair left out */
  skin?: RGB;
  /** the mean colour (linear) of the hair */
  hair?: RGB;
  /** the skin without the painted stubble: three pictures beside the file, and where they go on this sheet (null: all of it) */
  clean?: { base: string; normal: string; orm: string; rect: Rect | null };
  /** where the face lies on this sheet (null: all of it), said by a body whose skin has no painted hair and so no `clean`: a cut's hairline and a beard's bed are painted there */
  face?: { rect: Rect | null };
  /** the iris's own colour (linear) */
  iris?: RGB;
}
export const MAX_ZONES = 5;

/** sRGB hex → linear. */
export function linearOf(hex: string): [number, number, number] {
  const c = Color3.FromHexString(/^#[0-9a-f]{6}$/i.test(hex) ? hex : '#808080');
  const f = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return [f(c.r), f(c.g), f(c.b)];
}
export const lum = (c: RGB): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** Panels and lettering must read on the cloth: dark ink on a light one, off-white on a dark one. assumption: the line, by eye. */
export const INK: RGB = [0.030, 0.036, 0.050], CHALK: RGB = [0.72, 0.73, 0.74], INK_OVER = 0.16;
export const panelOn = (main: RGB): RGB => (lum(main) > INK_OVER ? INK : CHALK);

/** The white of the eye beside a skin tone: one white for everyone glowed in the shade of the deepest skin. As the file has it from a medium tone up, half of it on the deepest,
 *  and less again where the upper lid hangs over it (EYE_AT). The iris keeps its own light.
 *  assumption: by eye, in the 1v1's low sun (lane/builder-bar, 2026-12-26). */
export function eyeWhite(tone: RGB): number { const l = 0.2126 * tone[0] + 0.7152 * tone[1] + 0.0722 * tone[2], t = Math.min(1, Math.max(0, (l - 0.02) / 0.12)); return 0.5 + 0.5 * t; }
/** The middle of each eye on the eyes' own picture (both files, every size: measured 2026-12-26), and how far up from it, in the picture's units (0.279 = the ball's 15 mm), the lid's shade starts and is full. */
export const EYE_AT: readonly (readonly [number, number])[] = [[0.288, 0.708], [0.703, 0.298]];
export const LID_SHADE: readonly [number, number, number] = [0.01, 0.085, 0.5];
/** How much of the painted skin's light-to-dark range a tone keeps: more than all of it on the deepest, where cheek, brow and lip would
 *  otherwise sink into one dark shape, down to a third on the palest. assumption: the two ends, by eye (docs/HERO-CLOSET.md has the strip). */
export const SKIN_CONTRAST: readonly [number, number] = [1.05, 0.42];
export function skinContrast(tone: RGB): number {
  const l = Math.max(0.004, lum(tone)), t = Math.min(1, Math.max(0, (Math.log(l) - Math.log(0.02)) / (Math.log(0.75) - Math.log(0.02))));
  return SKIN_CONTRAST[0] + (SKIN_CONTRAST[1] - SKIN_CONTRAST[0]) * t;
}
/** lane/cast-face-arms (2026-12-26, the owner: "Let's fix the faces"): that share is for the skin's own light and dark. Hair on skin (a beard, the brows) and the
 *  dark round the eyes are as dark on a light skin as on a deep one, and the one share washed them out: on the tan every account starts with, his brow stood at
 *  0.69 of the skin's light where it is painted 0.52, his beard at 0.57 for 0.38. So what is darker than `from` of the skin gets most (`keep`) of its own back.
 *  `made`: a texel's light over the mean skin's as painted; gives the light it has in the tone. assumption: both numbers, by eye. */
export const SKIN_DARKS = { from: 0.8, keep: 0.8 } as const;
export function skinLight(made: number, contrast: number): number { return Math.max(made, 0.02) ** contrast * Math.min(made / SKIN_DARKS.from, 1) ** (SKIN_DARKS.keep * Math.max(0, 1 - contrast)); }
/** Blood shows where the paint is truly redder than the skin (lips, a little on the nose and ears): from `from` to `full` times the skin's red over green its hue counts
 *  `most` times. Everything else keeps the hue as before: strengthened everywhere, the face went redder than the neck and the map's colour noise showed as
 *  blotches on pale skin (seen in the 1v1, 2026-12-26). assumption: by eye. */
export const SKIN_BLOOD = { from: 1.12, full: 1.26, most: 1.6 } as const;
/** The deepest skins have to show their forms by the light ON them, not by a paler colour: a softer, warm shine off the sky and a little more of the light
 *  thrown back by the court. All of it at the deepest swatch, none from a brown one up (`until`, the tone's own light). assumption: by eye, in the 1v1's low sun. */
export const DEEP_LIGHT = { until: 0.10, glow: 3.0, fill: 1.45, warm: [1.18, 0.98, 0.80], /** the brightest that shine gets: at three times the sky the sun in the reflection picture broke out as orange sparks on shoulder and neck (Dunk Contest, 2026-12-29) */ most: 0.14 } as const;

/** How dark a texel of the skin map is, over the map's mean skin, where it is all painted hair and where it is all skin. The two maps' scalps lie
 *  under 0.12 and a beard's stubble over 0.30 (measured on both files, 2026-12-25). */
export const PAINTED_HAIR: readonly [number, number] = [0.12, 0.30];
/** Where the scalp's hair ends on the face's chart: how far off its middle line (the cheeks are inside that) the edge is the back of the head's, where that edge
 *  starts beside the ear (off the line, along it), how fast it runs down from there and the nape it stops at. Read off his map; hers ends inside it. */
export const HAIR_EDGE = { off: 0.24, from: 0.255, at: 0.45, slope: 2.3, nape: 0.687 } as const;
/** How far above that edge it starts to thin, beside the ear and at the nape: it ends on plain skin, wherever the map ends it. assumption: both by eye. */
export const HAIR_FADE: readonly [number, number] = [0.02, 0.18];
/** The scalp's own depth on that chart, and the share of the modelled hair's colour it takes: close-cut hair sits in its own shade. assumption: by eye. */
export const SCALP_DL = 0.085, SCALP_SHADE = 0.35;

/** The brows on that chart: past the first, and nearer its middle line than the second. Theirs end 0.09 off it on both faces, and the temples' hair begins at 0.12
 *  (measured on both maps): at 0.20 the line ran through the sideburn and left a brown square in front of the ear. */
export const BROWS: readonly [number, number] = [0.44, 0.105];
/** Under his curls the short hair starts as dark as they are and lightens on its way down (from, to on that chart, and its share of the colour at the top):
 *  the curls stand in their own shade, and without this the hair below them began on a line of lighter brown. The curls end at 0.40 behind and 0.46 at
 *  the sides (measured on his file). assumption: the share, by eye. */
export const UNDER_CURLS: readonly [number, number, number] = [0.42, 0.62, 0.3];

/** The swatch is a flat picture of a tone; a face is lit. The palest swatches are near white and read as chalk, so they keep a pale skin's
 *  warmth under the light; the deepest are near black and take the face's shape with them, so they stop at a real deep skin's depth (half way,
 *  so two deep tones stay two). The body of today bends both ends too (playerIdentity: a tone is 0.35 to 1.25 of the photographed skin).
 *  In between, the brown swatches are more orange than any skin (their blue is a third of a real one's), so they take SKIN_HUE of a real one's.
 *  assumption: the five numbers, by eye. */
export const PALE_FROM = 0.4, PALE_WARM: RGB = [0.92, 0.66, 0.56], DEEP_FROM = 0.06, DEEP_KEEP = 0.3, SKIN_HUE = 0.5;
/** 1 for any skin a person has (red over green over blue), 0 a little way off it. lane/builder-bar: a blue, green or grey one is worn as picked, with no brown put in it. */
export function humanHue([r, g, b]: RGB): number { return Math.min(1, Math.max(0, 1 - Math.max(0, g * 1.02 - r, b * 1.02 - g) / (0.12 * Math.max(r, g, b, 1e-3)))); }
export function skinAlbedo(tone: RGB): [number, number, number] {
  const l = lum(tone), x = Math.min(1, Math.max(0, (l - PALE_FROM) / 0.45)), h = humanHue(tone), t = x * x * (3 - 2 * x) * h, k = l < DEEP_FROM ? (Math.max(l, 1e-3) / DEEP_FROM) ** (DEEP_KEEP - 1) : 1;
  const real: RGB = [2.17, 1.0, 0.66], w = SKIN_HUE * (1 - t) * h;   // a brown skin's own hue at brightness 1
  return [0, 1, 2].map((i) => (tone[i] * (1 - w) + (real[i] * l * w) / lum(real)) * (1 + (PALE_WARM[i] - 1) * t) * k) as [number, number, number];
}
/** Cloth in a player's colour. A deep colour (navy, wine, forest) is nearly black as a flat swatch and turns black in a fold's shade: it is
 *  lifted until its hue shows. Black, grey and everything lighter are left alone. assumption: the line and the strength, by eye. */
export const DEEP_CLOTH = 0.07;
export function clothAlbedo(c: RGB): [number, number, number] {
  const l = Math.max(lum(c), 1e-3), hi = Math.max(...c), sat = hi > 0 ? (hi - Math.min(...c)) / hi : 0, k = l < DEEP_CLOTH && hi > 0.012 ? 1 + ((DEEP_CLOTH / l) ** 0.6 - 1) * Math.min(1, sat * 1.2) : 1;
  return c.map((v) => Math.min(1, v * k)) as [number, number, number];
}
/** The lettering's edge: the player's accent, unless it is the lettering's own colour over again (white on white closes a letter up). Then it is
 *  half way to the cloth, and the lettering carries the accent. */
export function trimOn(accent: RGB, panel: RGB, main: RGB): RGB {
  const a = lum(accent) + 0.05, b = lum(panel) + 0.05;
  return Math.max(a, b) / Math.min(a, b) > 1.5 ? accent : [0, 1, 2].map((i) => main[i] * 0.6 + accent[i] * 0.4) as unknown as RGB;
}

/** A dyed kit (HeroZone.sat 'main'): its lettering, piping and hems are the trim, straight on the cloth. The colour wanted, or the kit's own near
 *  white or near black where it would not read there. assumption: the line, by eye. */
export const TRIM_READS = 1.9;
/** A light cloth's panels under black lettering: this share of the cloth's own light. assumption: by eye. */
export const PANEL_SHADE = 0.4;
export function trimOnDyed(want: RGB, main: RGB, white: RGB, black: RGB): RGB {
  const far = (c: RGB): number => { const a = lum(c) + 0.05, b = lum(main) + 0.05; return Math.max(a, b) / Math.min(a, b); };
  return far(want) > TRIM_READS ? want : far(white) >= far(black) ? white : black;
}

/** Can this device recolour a finished body? (GLSL only) */
export function canPaint(engine: { isWebGPU?: boolean } | null | undefined): boolean { return !engine?.isWebGPU; }

const NAME = 'FELHeroPaint';
type Mode = 'off' | 'cloth' | 'skin' | 'eyes';
const V0 = (): Vector4 => new Vector4(0, 0, 0, 0);
/** A painted beard's hairs across the face's picture and down it: a third of a millimetre by a millimetre and a half. assumption: by eye. */
const BEARD_GRAIN = [900, 230] as const;
/** How much of a side's colour a black garment still shows: about what today's opponents show. assumption: by eye. */
export const SIDE_ON_BLACK = 0.10;
/** How bright an opponent's shirt is on its inside, of its own colour. assumption: by eye. */
export const SHIRT_INSIDE = 0.4;
export class HeroPaintPlugin extends MaterialPluginBase {
  private mode: Mode = 'off';
  keyMain: RGB = [1, 1, 1]; keyTrim: RGB = [0, 1, 1]; keyPanel: RGB = [0, 0, 0];
  /** (keyTrim is the saturated painted colour and keyMain the near white one, whichever of them the cloth is)
   *  per zone: its rect, the cloth colour (w: 1 = one colour only, the hair; 2: left as it was made; 3: as made, the cloth's own colour times this), the panel colour (w 1: the cloth is the saturated one) */
  rects = Array.from({ length: MAX_ZONES }, V0); mains = Array.from({ length: MAX_ZONES }, V0); panels = Array.from({ length: MAX_ZONES }, V0);
  /** per zone: its trim (w 1: the lettering is the trim's colour with a panel-coloured edge, as a dyed kit's painted word is; 0: the other way round) */
  trims = Array.from({ length: MAX_ZONES }, V0);
  /** per zone: a side's colour laid over what the garment is (w 1: worn). A phone's body wears one sheet, so the material's own colour would dye the shoes and shorts too */
  dyes = Array.from({ length: MAX_ZONES }, V0); /** which garment each zone is, in the zones' order */ parts: readonly HeroZone['part'][] = [];
  /** the eyes: the iris's new colour */
  trim: RGB = [0, 1, 1];
  /** contrast 0: the skin stays as it was painted, and only the scalp's hair is seen to */
  tone: RGB = [1, 1, 1]; mean: RGB = [1, 1, 1]; contrast = 1;
  printRects = [V0(), V0(), V0()];
  print: Nullable<BaseTexture> = null;
  /** lane/builder-bar: paint, tattoos and the skin's marks over this skin or cloth (creator/paint/renderPaint.ts): colour already weighed by its alpha, sRGB */
  private overTex: Nullable<BaseTexture> = null;
  get over(): Nullable<BaseTexture> { return this.overTex; }
  set over(t: Nullable<BaseTexture>) { const was = !!this.overTex; this.overTex = t; if (was !== !!t) this.markAllDefinesAsDirty(); }
  /** the face without its painted stubble, and its place on this sheet; set once it has loaded, so the face is never missing while it comes */
  private cleanTex: Nullable<BaseTexture> = null; cleanRect = new Vector4(0, 0, 1, 1);
  /** the hair painted on the scalp: its colour, and whether it thins at its edge (1; 2 = and starts dark under curls that hang over it) */
  scalp = new Vector4(0.009, 0.0068, 0.0056, 0);
  get clean(): Nullable<BaseTexture> { return this.cleanTex; }
  set clean(t: Nullable<BaseTexture>) { const was = !!this.cleanTex; this.cleanTex = t; if (was !== !!t) this.markAllDefinesAsDirty(); }
  /** the brow's shape, read off the painted one (finishedBrows.ts); null: as painted */
  private browOn: { place: BrowPlace; style: BrowStyle; size: readonly [number, number] } | null = null;
  get brow(): typeof this.browOn { return this.browOn; }
  set brow(b: typeof this.browOn) { const was = !!this.browOn; this.browOn = b; if (was !== !!b) this.markAllDefinesAsDirty(); }
  /** hair painted on the scalp under a library cut (creator/hair/scalpPaint.ts): how much of it, on the face's own layout, and its colour. Null: none */
  private lineTex: Nullable<BaseTexture> = null; ink: RGB = [0, 0, 0];
  /** how much that hair's edge breaks up hair by hair (renderHair.ts scalpGrain): 0 = the soft shadow it was */
  inkGrain = 0;
  /** a beard painted on the face in the same picture's second colour: its own colour; w 0 = there is none */
  beardInk = new Vector4(0, 0, 0, 0);
  get line(): Nullable<BaseTexture> { return this.lineTex; }
  set line(t: Nullable<BaseTexture>) { const was = !!this.lineTex; this.lineTex = t; if (was !== !!t) this.markAllDefinesAsDirty(); }
  constructor(material: Material) { super(material, NAME, 205, { FEL_HP_CLOTH: false, FEL_HP_SKIN: false, FEL_HP_EYES: false, FEL_HP_PRINT: false, FEL_HP_OVER: false, FEL_HP_CLEAN: false, FEL_HP_BROW: false, FEL_HP_LINE: false }); }
  getClassName(): string { return 'HeroPaintPlugin'; }
  isCompatible(lang: ShaderLanguage): boolean { return lang === ShaderLanguage.GLSL; }
  get kind(): Mode { return this.mode; }
  set kind(v: Mode) { this.mode = v; this.markAllDefinesAsDirty(); this._enable(v !== 'off'); }
  prepareDefines(d: Record<string, unknown>): void {
    d.FEL_HP_CLOTH = this.mode === 'cloth'; d.FEL_HP_SKIN = this.mode === 'skin'; d.FEL_HP_EYES = this.mode === 'eyes';
    d.FEL_HP_PRINT = this.mode === 'cloth' && !!this.print;
    d.FEL_HP_CLEAN = !!this.cleanTex && this.mode === 'skin';
    d.FEL_HP_LINE = !!this.lineTex && this.mode === 'skin';
    d.FEL_HP_BROW = !!this.browOn && this.mode === 'skin';
    d.FEL_HP_OVER = !!this.overTex && (this.mode === 'skin' || this.mode === 'cloth');
  }
  getSamplers(s: string[]): void { s.push('felHpPrint', 'felHpOver', 'felHpClean', 'felHpLine'); }
  getActiveTextures(a: BaseTexture[]): void { if (this.print) a.push(this.print); if (this.overTex) a.push(this.overTex); if (this.cleanTex) a.push(this.cleanTex); if (this.lineTex) a.push(this.lineTex); }
  hasTexture(t: BaseTexture): boolean { return this.print === t || this.overTex === t || this.cleanTex === t || this.lineTex === t; }
  isReadyForSubMesh(): boolean { return (this.mode !== 'cloth' || !this.print || this.print.isReady()) && (!this.overTex || this.overTex.isReady()); }
  private names(): { n: string; v: () => Vector4 | RGB }[] {
    const out: { n: string; v: () => Vector4 | RGB }[] = [];
    for (let i = 0; i < MAX_ZONES; i++) out.push({ n: `felHpR${i}`, v: () => this.rects[i] }, { n: `felHpM${i}`, v: () => this.mains[i] }, { n: `felHpP${i}`, v: () => this.panels[i] }, { n: `felHpW${i}`, v: () => this.trims[i] }, { n: `felHpD${i}`, v: () => this.dyes[i] });
    for (let i = 0; i < 3; i++) out.push({ n: `felHpQ${i}`, v: () => this.printRects[i] });
    out.push({ n: 'felHpKM', v: () => this.keyMain }, { n: 'felHpKP', v: () => this.keyPanel }, { n: 'felHpKT', v: () => this.keyTrim }, { n: 'felHpT', v: () => this.trim },
      { n: 'felHpTone', v: () => new Vector4(this.tone[0], this.tone[1], this.tone[2], this.contrast) }, { n: 'felHpMean', v: () => this.mean }, { n: 'felHpCR', v: () => this.cleanRect }, { n: 'felHpSc', v: () => this.scalp }, { n: 'felHpInk', v: () => new Vector4(this.ink[0], this.ink[1], this.ink[2], this.inkGrain) }, { n: 'felHpInkB', v: () => this.beardInk });
    const b = () => this.browOn; out.push({ n: 'felHpB0', v: () => { const p = b()?.place; return new Vector4(p?.mid ?? 0, p?.from ?? 0, p?.to ?? 1, p?.half ?? 1); } }, { n: 'felHpB1', v: () => { const l = b()?.place.line; return new Vector4(l?.[0] ?? 0, l?.[1] ?? 0, l?.[2] ?? 0, b()?.style.straight ?? 0); } }, { n: 'felHpB2', v: () => new Vector4(b()?.style.open ?? 0, b()?.style.dark ?? 0, b()?.size[0] ?? 1, b()?.size[1] ?? 1) });
    return out;
  }
  private readonly vars = this.names();
  getUniforms(): { ubo: { name: string; size: number; type: string }[]; fragment: string } {
    const ubo = this.vars.map((x) => ({ name: x.n, size: 4, type: 'vec4' }));
    return { ubo, fragment: `\n#if defined(FEL_HP_CLOTH) || defined(FEL_HP_SKIN) || defined(FEL_HP_EYES)\n${ubo.map((u) => `uniform vec4 ${u.name};`).join('\n')}\n#endif\n` };
  }
  bindForSubMesh(ubo: UniformBuffer, _scene: Scene, _engine: AbstractEngine, _subMesh: SubMesh): void {
    if (this.mode === 'off') return;
    for (const x of this.vars) { const v = x.v(); if (v instanceof Vector4) ubo.updateFloat4(x.n, v.x, v.y, v.z, v.w); else ubo.updateFloat4(x.n, v[0], v[1], v[2], 0); }
    if (this.print && this.mode === 'cloth') ubo.setTexture('felHpPrint', this.print);
    if (this.overTex && (this.mode === 'skin' || this.mode === 'cloth')) ubo.setTexture('felHpOver', this.overTex);
    if (this.cleanTex && this.mode === 'skin') ubo.setTexture('felHpClean', this.cleanTex);
    if (this.lineTex && this.mode === 'skin') ubo.setTexture('felHpLine', this.lineTex);
  }
  getCustomCode(shaderType: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (shaderType !== 'fragment' || lang === ShaderLanguage.WGSL) return null;
    const pick = Array.from({ length: MAX_ZONES }, (_, i) => `if (!got && felHpIn(felHpR${i}, uv) > 0.5) { got = true; M = felHpM${i}; P = felHpP${i}; W = felHpW${i}; D = felHpD${i}; }`).join('\n');
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        #if defined(FEL_HP_CLOTH) || defined(FEL_HP_SKIN) || defined(FEL_HP_EYES)
        float felHpLum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
        float felHpIn(vec4 r, vec2 q) { return step(r.x, q.x) * step(q.x, r.z) * step(r.y, q.y) * step(q.y, r.w); }
        // the share of the painted trim: its hue is the only saturated one, so the part of a texel's colour that leans its way measures it
        float felHpTrim(vec3 a) { vec3 u = felHpKT.rgb - vec3(dot(felHpKT.rgb, vec3(1.0 / 3.0))), c = a - vec3(dot(a, vec3(1.0 / 3.0))); return clamp(dot(c, u) / max(dot(u, u), 1e-5) * 1.15 - 0.12, 0.0, 1.0); }
        // the same for cloth that is saturated all over: read off the hue alone, so a fold's shade is not taken for the dark panel
        float felHpDyed(vec3 a) {
          vec3 k = felHpKT.rgb / max(max(felHpKT.r, max(felHpKT.g, felHpKT.b)), 1e-4), n = a / max(max(a.r, max(a.g, a.b)), 1e-4), u = k - vec3(dot(k, vec3(1.0 / 3.0))), c = n - vec3(dot(n, vec3(1.0 / 3.0)));
          float lp = felHpLum(felHpKP.rgb); return smoothstep(0.25, 0.75, dot(c, u) / max(dot(u, u), 1e-5)) * smoothstep(lp * 1.4, lp * 2.6, felHpLum(a));
        }
        #endif
        #ifdef FEL_HP_PRINT
        uniform sampler2D felHpPrint;
        #endif
        #ifdef FEL_HP_CLEAN
        uniform sampler2D felHpClean;
        #endif
        #ifdef FEL_HP_EYES
        float felHpDim = 0.0;
        #endif
        #ifdef FEL_HP_LINE
        uniform sampler2D felHpLine;
        float felHpInked = 0.0;
        float felHpH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float felHpN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(felHpH(i), felHpH(i + vec2(1.0, 0.0)), f.x), mix(felHpH(i + vec2(0.0, 1.0)), felHpH(i + vec2(1.0, 1.0)), f.x), f.y); }
        #endif
        #ifdef FEL_HP_BROW${BROW_GLSL}
        #endif
        #ifdef FEL_HP_OVER
        uniform sampler2D felHpOver;
        // over the colour c, k: how light or dark the skin or the cloth is there: ink and dye take most of it, so pores and folds run through them
        vec3 felHpLay(vec3 c, vec2 uv, float k) { vec4 o = texture2D(felHpOver, uv); return pow(max(pow(max(c, vec3(0.0)), vec3(1.0 / 2.2)) * (1.0 - o.a) + o.rgb * mix(1.0, k, 0.8), vec3(0.0)), vec3(2.2)); }
        #endif
      `,
      CUSTOM_FRAGMENT_UPDATE_ALBEDO: `
        #ifdef FEL_HP_CLOTH
        {
          vec2 uv = fract(vAlbedoUV), ux = dFdx(vAlbedoUV), uy = dFdy(vAlbedoUV); vec4 M = vec4(1.0), P = vec4(0.0), W = vec4(0.0), D = vec4(0.0); bool got = false;
          ${pick}
          if (got) {
            vec3 a = surfaceAlbedo; float shade = 1.0;
            // the hair: one colour, its strands kept (a little closer together on a light one, or its tips burn); 2 = as it was made
            // (3 = as it was made, its cloth moved to another colour: what has the cloth's hue takes the ratio, the yellow letters keep theirs)
            if (M.w > 2.5) surfaceAlbedo = a * mix(vec3(1.0), M.rgb, 1.0 - smoothstep(0.2, 0.55, distance(a / max(felHpLum(a), 1e-4), felHpKT.rgb / max(felHpLum(felHpKT.rgb), 1e-4))));
            else if (M.w > 0.5) { if (M.w < 1.5) surfaceAlbedo = M.rgb * 0.75 * pow(clamp(felHpLum(a) / max(felHpLum(felHpMean.rgb), 1e-4), 0.02, 2.5), 0.7); }
            else {
              bool dyed = P.w > 0.5; float t = dyed ? felHpDyed(a) : felHpTrim(a), l = felHpLum(max(a - t * felHpKT.rgb, vec3(0.0))) / max(1.0 - t, 0.08), lp = felHpLum(felHpKP.rgb), lm = felHpLum(felHpKM.rgb);
              float m = clamp((l - lp * 1.35) / (lm * 0.68 - lp * 1.35), 0.0, 1.0);
              shade = clamp(felHpLum(a) / max(felHpLum(mix(mix(felHpKP.rgb, felHpKM.rgb, m), felHpKT.rgb, t)), 1e-4), 0.0, 1.5);
              // (from here m is the share of the cloth and t of the trim)
              if (dyed) { float w0 = (1.0 - t) * m, q0 = t; t = w0; m = q0 / max(1.0 - w0, 1e-3); }
              // the panels are nearly black: their few levels of grey are mostly the compression's, so a light colour in their place takes half
              shade = mix(sqrt(shade), shade, max(m, t));
              vec3 p = P.rgb, w = W.rgb;
              #ifdef FEL_HP_PRINT
              for (int i = 0; i < 3; i++) {
                vec4 q = i == 0 ? felHpQ0 : (i == 1 ? felHpQ1 : felHpQ2);
                // (4 px more than the painted figure is cleared: its outline's soft edge is in the maps too)
                if (q.z <= q.x || felHpIn(q + vec4(-0.002, -0.002, 0.002, 0.002), uv) < 0.5) continue;
                vec2 s = clamp((uv - q.xy) / (q.zw - q.xy), 0.0, 1.0); s.x = 1.0 - s.x;
                s = i == 2 ? vec2(s.x, 0.6875 + s.y * 0.3125) : vec2(s.x * 0.65625, s.y * 0.6640625);
                // (its size on the screen comes from the sheet's own steps: worked out in here, the pixels along the print's edge read far too small a copy and drew a dashed line)
                vec2 z = (i == 2 ? vec2(1.0, 0.3125) : vec2(0.65625, 0.6640625)) / (q.zw - q.xy);
                #ifdef WEBGL2
                vec4 k = textureGrad(felHpPrint, s, ux * z, uy * z);
                #else
                vec4 k = texture2D(felHpPrint, s);
                #endif
                if (W.w > 0.5) { t = k.g; m = 1.0 - clamp(k.r - k.g, 0.0, 1.0); } else { m = 1.0 - k.g; t = clamp(k.r - k.g, 0.0, 1.0); } shade = clamp(shade, 0.85, 1.05);
              }
              #endif
              surfaceAlbedo = mix(mix(p, M.rgb, m), w, t) * shade;
            }
            #ifdef NORMAL
            // (an opponent's shirt is one layer of cloth: through the armhole one saw the back's number, bright yellow, on the inside of it. Inside, it is the shirt's own colour, in its own shade)
            if (P.w > 1.5) surfaceAlbedo = mix(surfaceAlbedo, felHpKT.rgb * (M.w > 2.5 ? M.rgb : vec3(1.0)) * ${SHIRT_INSIDE.toFixed(2)}, smoothstep(0.05, 0.25, -dot(normalize(vNormalW), normalize(vEyePosition.xyz - vPositionW))));   // (this hook is a function above main: main's own viewDirectionW does not exist here)
            #endif
            if (D.w > 0.5) surfaceAlbedo = D.rgb * (surfaceAlbedo + vec3(${SIDE_ON_BLACK.toFixed(2)} * (1.0 - felHpLum(surfaceAlbedo))));   // (the side's colour is seen on a black shirt too)
            #ifdef FEL_HP_OVER
            surfaceAlbedo = felHpLay(surfaceAlbedo, uv, pow(clamp(shade, 0.02, 1.5), 0.4545));
            #endif
          }
        }
        #endif
        #ifdef FEL_HP_SKIN
        {
          vec2 fuv = vAlbedoUV;
          #ifdef FEL_HP_BROW
          vec2 brow = felHpBrow(fuv / felHpB2.zw); fuv.x += brow.x * felHpB2.z;
          vec3 read = pow(texture2D(albedoSampler, fuv).rgb, vec3(2.2)); if (abs(brow.x) > 1e-6) surfaceAlbedo = read;
          #endif
          #ifdef FEL_HP_CLEAN
          if (felHpIn(felHpCR, vAlbedoUV) > 0.5) surfaceAlbedo = pow(texture2D(felHpClean, (fuv - felHpCR.xy) / (felHpCR.zw - felHpCR.xy)).rgb, vec3(2.2));
          #endif
          #ifdef FEL_HP_BROW
          surfaceAlbedo *= 1.0 - felHpB2.y * brow.y * (1.0 - smoothstep(0.3, 0.75, felHpLum(surfaceAlbedo) / max(felHpLum(felHpMean.rgb), 1e-4)));   // darker hairs, the skin between them as it is
          #endif
          // light and dark keep felHpTone.w of their range; the hue (lips, cheeks) keeps its own, all of it on a deep skin and over half on a pale one, never cooler than the skin:
          // a beard's grey shadow is neutral on a brown skin and would read green on a pale one
          vec3 d = max(surfaceAlbedo / max(felHpMean.rgb, vec3(1e-4)), vec3(0.02)); float dl = felHpLum(d); vec3 h = d / dl;
          h = min(h, vec3(h.r)); h = pow(h / felHpLum(h), vec3(mix(0.55, 1.1, clamp((felHpTone.w - ${SKIN_CONTRAST[1].toFixed(2)}) / ${(SKIN_CONTRAST[0] - SKIN_CONTRAST[1]).toFixed(2)}, 0.0, 1.0)) * mix(1.0, ${SKIN_BLOOD.most.toFixed(2)}, smoothstep(${SKIN_BLOOD.from.toFixed(2)}, ${SKIN_BLOOD.full.toFixed(2)}, h.r / max(h.g, 1e-3)))));
          // hair painted on the scalp (the shaved sides and back under a cut, the brows) is not skin, or it turns into a brown patch beside the modelled hair:
          // it takes that hair's own colour, its painted grain kept, and at the nape it thins out over the skin (the map ends it on a line)
          vec3 toned = felHpTone.w > 0.0 ? min(felHpTone.rgb * h * pow(dl, felHpTone.w) * pow(min(dl / ${SKIN_DARKS.from.toFixed(2)}, 1.0), ${SKIN_DARKS.keep.toFixed(2)} * max(0.0, 1.0 - felHpTone.w)), vec3(0.95)) : surfaceAlbedo;
          {
            vec2 q = (vAlbedoUV - felHpCR.xy) / (felHpCR.zw - felHpCR.xy); float k = abs(q.y - 0.5), side = step(${HAIR_EDGE.off.toFixed(2)}, k) * step(0.5, felHpSc.w);
            float hair = (1.0 - smoothstep(${PAINTED_HAIR[0].toFixed(2)}, ${PAINTED_HAIR[1].toFixed(2)}, dl)) * max(step(${BROWS[1].toFixed(3)}, k), 1.0 - step(${BROWS[0].toFixed(2)}, q.x));   // (the brows are left to the skin)
            // the edge follows the head from the ear down to the nape: q.x at which the map stops the hair, and how much of the fade is done there
            float edge = clamp(${HAIR_EDGE.at.toFixed(2)} + ${HAIR_EDGE.slope.toFixed(2)} * (k - ${HAIR_EDGE.from.toFixed(3)}), ${HAIR_EDGE.at.toFixed(2)}, ${HAIR_EDGE.nape.toFixed(3)});
            float fade = mix(${HAIR_FADE[0].toFixed(2)}, ${HAIR_FADE[1].toFixed(2)}, (edge - ${HAIR_EDGE.at.toFixed(2)}) / ${(HAIR_EDGE.nape - HAIR_EDGE.at).toFixed(3)});
            float bare = side * smoothstep(-fade, -0.012, q.x - edge);
            float under = felHpSc.w >= 1.5 ? mix(${UNDER_CURLS[2].toFixed(2)}, 1.0, smoothstep(${UNDER_CURLS[0].toFixed(2)}, ${UNDER_CURLS[1].toFixed(2)}, q.x)) : 1.0;
            vec3 skin = felHpTone.w > 0.0 ? felHpTone.rgb : felHpMean.rgb;
            toned = mix(toned, skin, bare * (1.0 - smoothstep(0.60, 1.0, dl)) * (1.0 - smoothstep(0.04, 0.08, q.x - edge)));   // (the soft edge the map ends the hair with, or it stays as a dark line)
            toned = mix(toned, mix(felHpSc.rgb * under * clamp(dl / ${SCALP_DL.toFixed(3)}, 0.6, 1.6), skin, bare), hair);
          }
          surfaceAlbedo = toned;
          #ifdef FEL_HP_LINE
          if (felHpIn(felHpCR, vAlbedoUV) > 0.5) { vec2 hq = (vAlbedoUV - felHpCR.xy) / (felHpCR.zw - felHpCR.xy); vec4 hs = texture2D(felHpLine, hq);   // (a trace of a bright colour is no hair, it is a glow on the skin)
            hs.r *= mix(1.0, smoothstep(0.02, 0.3, hs.r), felHpInk.w); felHpInked = hs.r; vec3 hk = felHpInk.rgb;
            if (felHpInk.w > 0.0 && hs.r > 0.004) { vec2 w = hq * vec2(${BEARD_GRAIN[0].toFixed(1)}, ${BEARD_GRAIN[1].toFixed(1)}); float n = mix(felHpN(w), 0.5, smoothstep(0.7, 1.8, max(fwidth(w.x), fwidth(w.y)))); felHpInked = mix(hs.r, clamp(hs.r + (n - 0.5) * 2.8 * hs.r * (1.1 - hs.r), 0.0, 1.0), felHpInk.w); hk *= mix(1.0, 0.65 + 0.7 * n, felHpInk.w); }
            surfaceAlbedo = pow(mix(pow(max(surfaceAlbedo, vec3(0.0)), vec3(1.0 / 2.2)), pow(max(hk, vec3(0.0)), vec3(1.0 / 2.2)), felHpInked), vec3(2.2));
            if (felHpInkB.w > 0.5 && hs.g > 0.004) {   // (a beard thins hair by hair, not as a shadow: short fine strokes, until they are too small to see)
              vec2 w = hq * vec2(${BEARD_GRAIN[0].toFixed(1)}, ${BEARD_GRAIN[1].toFixed(1)}); float far = smoothstep(0.7, 1.8, max(fwidth(w.x), fwidth(w.y))), n = mix(0.65 * felHpN(w) + 0.35 * felHpN(w * 1.9 + 7.3), 0.5, far), k = clamp(hs.g + (n - 0.5) * 3.4 * hs.g * (1.12 - hs.g), 0.0, 1.0);
              surfaceAlbedo = pow(mix(pow(max(surfaceAlbedo, vec3(0.0)), vec3(1.0 / 2.2)), pow(max(felHpInkB.rgb * (0.55 + 0.9 * n), vec3(0.0)), vec3(1.0 / 2.2)), k), vec3(2.2)); felHpInked = max(felHpInked, k); } }   // (even to the eye: mixed as light, half a fade was still pale skin and the cards above it ended in a step)
          #endif
          #ifdef FEL_HP_OVER
          surfaceAlbedo = min(felHpLay(surfaceAlbedo, vAlbedoUV, pow(dl, felHpTone.w * 0.4545)), vec3(0.95));
          #endif
        }
        #endif
        #ifdef FEL_HP_EYES
        {
          // the iris is the one saturated thing in the eye: the white, its veins and the pupil are all near grey
          float hi = max(surfaceAlbedo.r, max(surfaceAlbedo.g, surfaceAlbedo.b)), t = smoothstep(0.42, 0.66, (hi - min(surfaceAlbedo.r, min(surfaceAlbedo.g, surfaceAlbedo.b))) / max(hi, 1e-4));
          surfaceAlbedo = mix(surfaceAlbedo, felHpT.rgb * clamp(felHpLum(surfaceAlbedo) / max(felHpLum(felHpKT.rgb), 1e-4), 0.0, 2.2), t * felHpTone.x);
          // (the white round it: eyeWhite; in the lid's shade darker still, the more the deeper the skin)
          vec2 e = vAlbedoUV - (vAlbedoUV.y > vAlbedoUV.x ? vec2(${EYE_AT[0].map((v) => v.toFixed(3)).join(', ')}) : vec2(${EYE_AT[1].map((v) => v.toFixed(3)).join(', ')}));
          float lid = max(smoothstep(${LID_SHADE[0].toFixed(3)}, ${LID_SHADE[1].toFixed(3)}, -e.y), 0.7 * smoothstep(0.09, 0.19, abs(e.x)));
          surfaceAlbedo *= mix(felHpTone.w * (1.0 - ${LID_SHADE[2].toFixed(2)} * lid * (1.0 - smoothstep(0.6, 1.0, felHpTone.w))), 1.0, t);
          felHpDim = mix(mix(0.45, 0.75, lid), mix(0.62, 0.85, lid), 1.0 - smoothstep(0.5, 1.0, felHpTone.w));
        }
        #endif
      `,
      // the clothes carry the light rig's 6 % floor in their own colours (heroOne.ts HERO_ONE_OWN), so in the player's now
      // (painted hair is not skin: at the skin's own gloss the low sun drew the scalp between locs white)
      CUSTOM_FRAGMENT_UPDATE_METALLICROUGHNESS: `
        #if defined(FEL_HP_LINE) && defined(FEL_HP_SKIN)
        metallicRoughness.g = mix(metallicRoughness.g, 1.0, felHpInked);
        #endif
      `,
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
        #if defined(FEL_HP_LINE) && defined(FEL_HP_SKIN) && defined(SPECULARTERM)
        finalSpecularScaled *= 1.0 - 0.8 * felHpInked;
        #endif
        // (cast-one: seen edge-on, skin mirrors the whole sky, and in an armpit or under an elbow there is no sky to mirror: it drew a white streak there.
        //  The mirror fades as the surface turns away from the camera, and with the shade map. assumption: the three numbers, by eye)
        #if defined(FEL_HP_SKIN) && defined(REFLECTION)
        finalRadianceScaled *= mix(0.08, 1.0, smoothstep(0.02, 0.38, dot(normalW, viewDirectionW))) * aoOut.ambientOcclusionColor.r;
        #endif
        #if defined(FEL_HP_SKIN) && defined(REFLECTION)
        {
          float deepSkin = 1.0 - smoothstep(0.03, ${DEEP_LIGHT.until.toFixed(3)}, felHpLum(felHpTone.rgb)) * step(1e-4, felHpTone.w);
          finalRadianceScaled *= mix(vec3(1.0), ${DEEP_LIGHT.glow.toFixed(2)} * vec3(${DEEP_LIGHT.warm.map((v) => v.toFixed(2)).join(', ')}), deepSkin);
          float deepShine = max(finalRadianceScaled.r, max(finalRadianceScaled.g, finalRadianceScaled.b)) / ${DEEP_LIGHT.most.toFixed(2)};
          finalRadianceScaled *= mix(1.0, pow(1.0 + deepShine * deepShine * deepShine, -1.0 / 3.0), deepSkin);
          finalIrradiance *= mix(1.0, ${DEEP_LIGHT.fill.toFixed(2)}, deepSkin);
        }
        #endif
        // (an eye in its socket mirrors lid and cheek, not the open sky: that mirror made a brown iris grey, most of all in a deep skin. The sun's own glint stays. assumption: the four shares, by eye)
        #if defined(FEL_HP_EYES) && defined(REFLECTION)
        finalRadianceScaled *= 1.0 - felHpDim;
        #endif
        // and the light rig's floor (LightRig.liftBlackMaterials: 6 % of the material's colour, here plain white) in the eye's own colours: it is more light than
        // a brown iris gives back, and was what turned it slate (taken off, not scaled: the eye's glint is in the same sum)
        #if defined(FEL_HP_EYES) && !defined(EMISSIVE)
        finalEmissive = max(vec3(0.0), finalEmissive - vEmissiveColor * vLightingIntensity.y * (1.0 - min(surfaceAlbedo, vec3(1.0))));
        #endif
        #if defined(FEL_HP_CLOTH) && !defined(EMISSIVE)
        finalEmissive = surfaceAlbedo * finalEmissive;
        #endif
        // and the skin its share of it: a flat 6 % of white is more than a deep skin's own colour, and greyed it
        #if defined(FEL_HP_SKIN) && !defined(EMISSIVE)
        {
          vec3 floorOf = min(vec3(1.0), pow(surfaceAlbedo / max(felHpMean.rgb, vec3(1e-4)), vec3(0.75)));
          #ifdef FEL_HP_LINE
          floorOf = mix(floorOf, surfaceAlbedo, felHpInked);   // (painted hair takes it as hair does, in its own colour: the skin's share is bluer, and a pink hairline drew purple beside pink hair)
          #endif
          finalEmissive *= floorOf;
        }
        #endif
      `,
    };
  }
}
RegisterClass('BABYLON.HeroPaintPlugin', HeroPaintPlugin);

export function paintOf(mat: Material): HeroPaintPlugin | null {
  const have = (mat as unknown as { pluginManager?: { getPlugin(n: string): unknown } }).pluginManager?.getPlugin(NAME) as HeroPaintPlugin | null | undefined;
  return have ?? (mat instanceof PBRMaterial ? new HeroPaintPlugin(mat) : null);
}

const DYED: Readonly<Record<string, HeroZone['part']>> = { jersey: 'tops', shorts: 'shorts', shoe: 'shoes' };
/** A mode gives a side its colour by garment (playerIdentity.tintGarmentSlot, `slot` = the first of its names for it): on a dressed finished body the painter lays it
 *  over that garment alone; false = not such a body, tint it as ever. Without this the material was tinted whole, and on a phone, where everything worn is one
 *  material, an opponent's shoes and shorts turned pink with his shirt. */
export function dyeOwn(mat: Material, slot: string, tint: Color3): boolean {
  const p = (mat as unknown as { pluginManager?: { getPlugin(n: string): unknown } }).pluginManager?.getPlugin(NAME) as HeroPaintPlugin | null | undefined, part = DYED[slot];
  if (!p || p.kind !== 'cloth' || !p.parts.length || !part) return false;
  p.parts.forEach((q, i) => { if (q === part) p.dyes[i].set(tint.r, tint.g, tint.b, 1); }); return true;
}

// ── the player's number and name ────────────────────────────────────────────────────────────────────────────────────────────────────
type P2 = readonly [number, number][];
/** Chamfered block digits on a 6 × 10 grid (x right, y up), the painted lettering's own shape; `h` are holes. */
export const DIGITS: Readonly<Record<string, { o: P2; h?: readonly P2[] }>> = {
  0: { o: [[1, 0], [5, 0], [6, 1], [6, 9], [5, 10], [1, 10], [0, 9], [0, 1]], h: [[[2, 2], [4, 2], [4, 8], [2, 8]]] },
  1: { o: [[2.4, 0], [2.4, 7.2], [1, 6.4], [1, 8.4], [3.2, 10], [4.6, 10], [4.6, 0]] },
  2: { o: [[0, 10], [5, 10], [6, 9], [6, 5], [5, 4], [2, 4], [2, 2], [6, 2], [6, 0], [0, 0], [0, 5], [1, 6], [4, 6], [4, 8], [0, 8]] },
  3: { o: [[0, 10], [5, 10], [6, 9], [6, 5.8], [5.3, 5], [6, 4.2], [6, 1], [5, 0], [0, 0], [0, 2], [4, 2], [4, 4], [1, 4], [1, 6], [4, 6], [4, 8], [0, 8]] },
  4: { o: [[0, 10], [2, 10], [2, 5.5], [4, 5.5], [4, 10], [6, 10], [6, 0], [4, 0], [4, 3.5], [0, 3.5]] },
  5: { o: [[0, 10], [6, 10], [6, 8], [2, 8], [2, 6.2], [5, 6.2], [6, 5.2], [6, 1], [5, 0], [1, 0], [0, 1], [0, 3], [2, 3], [2, 2], [4, 2], [4, 4.2], [0, 4.2]] },
  6: { o: [[1, 10], [6, 10], [6, 8], [2, 8], [2, 6], [5, 6], [6, 5], [6, 1], [5, 0], [1, 0], [0, 1], [0, 9]], h: [[[2, 2], [4, 2], [4, 4], [2, 4]]] },
  7: { o: [[0, 10], [6, 10], [6, 8], [3.6, 0], [1.5, 0], [3.9, 8], [0, 8]] },
  8: { o: [[1, 0], [5, 0], [6, 1], [6, 4.2], [5.3, 5], [6, 5.8], [6, 9], [5, 10], [1, 10], [0, 9], [0, 5.8], [0.7, 5], [0, 4.2], [0, 1]], h: [[[2, 2], [4, 2], [4, 4.1], [2, 4.1]], [[2, 5.9], [4, 5.9], [4, 8], [2, 8]]] },
  9: { o: [[5, 0], [0, 0], [0, 2], [4, 2], [4, 4], [1, 4], [0, 5], [0, 9], [1, 10], [5, 10], [6, 9], [6, 1]], h: [[[2, 6], [4, 6], [4, 8], [2, 8]]] },
};
/** The mask: the number in 336 × 255 px at its top left, the name in the 512 × 120 strip under it. R = the letter and its outline, G = the
 *  letter alone (so it is drawn in the panel's colour, edged in the trim's). */
export const PRINT_W = 512, PRINT_H = 384, NUM_W = 336, NUM_H = 255, NAME_Y = 264;
/** How far past the painted figure the print reaches sideways: two digits, twelve letters. The rects keep the cells' shapes. */
export const NUM_WIDE = 2.1, NAME_WIDE = 2.5;
/** One painted figure's width over its height. A kit painted with two figures already has two figures' room, so the print is sized off the height. */
export const FIGURE = 0.627;
export const numberRect = (r: Rect): Rect => widen(r, Math.max(1, (NUM_WIDE * FIGURE * (r[3] - r[1])) / (r[2] - r[0])));
export const widen = (r: Rect, k: number): Rect => { const c = (r[0] + r[2]) / 2, h = ((r[2] - r[0]) / 2) * k; return [c - h, r[1], c + h, r[3]]; };

export function drawPrint(ctx: CanvasRenderingContext2D, jersey: { number: number; name: string }): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, PRINT_W, PRINT_H);
  ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'miter'; ctx.miterLimit = 3;
  const digits = String(Math.max(0, Math.min(99, Math.round(jersey.number)))), edge = 13, u = (NUM_H - 2 * edge) / 10, gap = 1.4;
  const w = digits.length * 6 + (digits.length - 1) * gap, x0 = NUM_W / 2 - (w * u) / 2;
  const path = new Path2D();
  [...digits].forEach((d, i) => {
    const g = DIGITS[d], at = (p: readonly [number, number]): [number, number] => [x0 + (i * (6 + gap) + p[0]) * u, NUM_H - edge - p[1] * u];
    for (const ring of [g.o, ...(g.h ?? [])]) { ring.forEach((p, k) => { const [x, y] = at(p); if (k) path.lineTo(x, y); else path.moveTo(x, y); }); path.closePath(); }
  });
  ctx.fillStyle = '#ff0000'; ctx.strokeStyle = '#ff0000'; ctx.lineWidth = edge * 1.7; ctx.fill(path, 'evenodd'); ctx.stroke(path);
  ctx.fillStyle = '#00ff00'; ctx.fill(path, 'evenodd');
  if (jersey.name) {
    let size = 104; const font = (s: number): string => `900 ${s}px "Arial Black", Arial, sans-serif`; ctx.font = font(size);
    size = Math.min(size, (size * (PRINT_W - 26)) / Math.max(1, ctx.measureText(jersey.name).width)); ctx.font = font(size);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const y = NAME_Y + (PRINT_H - NAME_Y) / 2 + size * 0.04;
    ctx.fillStyle = '#ff0000'; ctx.lineWidth = 12; ctx.strokeText(jersey.name, PRINT_W / 2, y); ctx.fillText(jersey.name, PRINT_W / 2, y);
    ctx.fillStyle = '#00ff00'; ctx.fillText(jersey.name, PRINT_W / 2, y);
  }
}
/** The print's texture (null where there is no canvas: tests, workers). */
export function printTexture(scene: Scene, jersey: { number: number; name: string }): DynamicTexture | null {
  if (typeof document === 'undefined') return null;
  const t = new DynamicTexture('felHeroPrint', { width: PRINT_W, height: PRINT_H }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  drawPrint(t.getContext() as unknown as CanvasRenderingContext2D, jersey); t.update(false);
  t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; t.anisotropicFilteringLevel = 4;
  return t;
}
