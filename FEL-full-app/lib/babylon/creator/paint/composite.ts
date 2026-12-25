// The paint COMPOSITOR (IMPROVE (2026-10-06), CREATOR-PLAN phase 3): the doc's layer stack over a mesh's own albedo,
// texel by texel, into an RGBA buffer. Pure maths over typed arrays — the same code runs in the tests, in the browser
// and on every device; renderPaint.ts is the thin adapter that uploads the buffer as the body's texture.
//
// PER TEXEL: start from the albedo the material showed (its texture × its colour, so an unpainted texel looks exactly as
// it did), then for each layer whose region holds the texel's label, work out the layer's colour and coverage at the
// texel's chart position (bodyChart.ts, in metres) and blend it: NORMAL lays it over, MULTIPLY darkens through it.
// Colours are blended in the texture's own (gamma) bytes, the way a paint program does; a picked hex goes in encoded the
// way every other colour on the body is (PAINT_ENCODE), so it looks the same painted as worn.
//
// ONLY WHAT CHANGED. The map is cut into tiles (rasterise.ts). A layer touches the tiles holding its region's labels,
// and a stamp only the tiles its chart box reaches, so an edit redraws the tiles under the old and the new version of
// the layers that changed (`dirtyTiles`), with every layer re-blended there, in order. A tile no layer touches is the
// albedo, copied.
//
// GLOW (phase 4c, 2026-10-06): a `glow` layer paints over like `normal` AND writes the body's emission — a second, smaller
// buffer (`PaintBuffers.emit`, 1/2 the paint's size on desktop, 1/4 on a phone) that renderPaint binds as the material's
// emissive texture. Emission is blended like a colour channel where only glow layers carry ink: a normal layer painted
// over a glow covers it, a multiply layer darkens it. It is computed in the same per-tile pass, so it costs nothing per
// frame once drawn, and nothing at all on a body with no glow layer (no buffer, no texture, no shader change).
//
// LAYERS ARE COMPILED once per edit (`compileLayers`): region tables, colours as floats, each stamp's placement in the
// chart, so the per-texel loop is arithmetic only.

import { SkinField, type FaceFrame } from './skinMarks';
import { hasSkinMarks, headOnly } from '../../../creator/look/skin';
import type { CreatorSkin } from '../../../creator/look/doc';
import {
  ATOM_COUNT as ATOM_COUNT_, ATOM_GROUP as ATOM_GROUP_, ATOM_MIRROR, GROUP_COUNT as GROUP_COUNT_, GROUP_MIRROR, GROUPS,
  REGION_ATOMS, WRAP_STEP as WRAP_STEP_, atomIndex, regionAnchor, regionLabelMask,
} from './bodyChart';
import { ANG_Q, T_Q, TILE, arcsOverlap, type SurfaceMap } from './rasterise';
import { PATTERN_PERIOD, gradientMix, samplePattern } from './patterns';
import { GLYPH_H, stampDistance, textBlock, textDistance } from './stamps';
import { MAX_PAINT_LAYERS, type CreatorMark, type PaintLayer, type PaintPattern, type PaintStamp } from '../../../creator/look/doc';
import { markField, sampleMark } from './markField';
import { inkArtFor, isBandArt, isWrapArt, sampleInk, type InkArt } from './tattooArt';
import { regionFade, stencilAt, type SkinSurface, type Stencil } from './skinSurface';

// local copies for the hot loop (a transpiled import is a getter on every read)
const ATOM_COUNT = ATOM_COUNT_;
const GROUP_COUNT = GROUP_COUNT_;
const ATOM_GROUP = Uint8Array.from(ATOM_GROUP_);
const TWO_PI = Math.PI * 2;
const WRAP_STEP = WRAP_STEP_;

/** A stamp at scale 1 is this wide (m); text this tall. */
export const STAMP_SIZE = 0.12;
export const TEXT_HEIGHT = 0.06;

/** What the compositor needs from the body's chart. */
export interface ChartInfo {
  /** mean radius per group (m) */
  radius: ArrayLike<number>;
  /** per atom: tMin, tMax, max |s| from the front, max |s| from the back */
  extent: ArrayLike<number>;
  /** lane/builder-bar: the second chart (bodyChart.ChartWrap), for the layers placed on it (`wrap: 2`) */
  wrap?: { radius: ArrayLike<number>; extent: ArrayLike<number>; round: RoundTable } | null;
}
/** The second chart's girth ÷ 2π by height, per group (bodyChart.ChartWrap): a stamp is laid out at the size of the limb where it sits. */
export interface RoundTable { t0: ArrayLike<number>; n: ArrayLike<number>; round: readonly Float32Array[] }
const roundOf = (R: RoundTable, g: number, t: number): number => {
  const tab = R.round[g], n = R.n[g], x = (t - R.t0[g]) / WRAP_STEP, i = x <= 0 ? 0 : x >= n - 1 ? n - 1 : x | 0, j = i + 1 < n ? i + 1 : i, f = x <= 0 ? 0 : x >= n - 1 ? 0 : x - i;
  return tab[i] + (tab[j] - tab[i]) * f;
};

interface Frame { s0: number; t0: number; tSpan: number; flipS: number; fold: boolean; back: boolean }
interface Instance { groupBits: number; group: number; back: boolean; s0: number; t0: number; cos: number; sin: number; hw: number; hh: number; flip: number; reach: number; angLo: number; angSpan: number; tLo: number; tHi: number }

export interface CompiledLayer {
  id: string;
  /** JSON of everything that draws: a layer whose sig is unchanged draws the same texels the same way */
  sig: string;
  kind: 'fill' | 'pattern' | 'gradient' | 'stamp' | 'text' | 'tattoo' | 'sleeve' | 'skin';
  /** lane/builder-bar: the skin's own marks (kind 'skin'), always the lowest layer */
  own?: SkinField;
  labels: Uint8Array;
  labelBits: number;
  multiply: boolean;
  /** phase 4c: lit from within (the emissive channel); false past the tier's glow cap, where it paints as normal */
  glow: boolean;
  opacity: number;
  /** colours as 0..1 floats, rgb rgb rgb */
  col: Float32Array;
  ncol: number;
  weight: number;
  pattern: PaintPattern | null;
  stamp: PaintStamp | null;
  /** phase 4c: a player-drawn stamp's distance field (markField.ts); drawn exactly like a library stamp */
  mark: Float32Array | null;
  text: string;
  cos: number; sin: number;
  invPeriod: number; invStretch: number;
  /** text: metres per glyph-grid unit, up and across */
  textUy: number; textUx: number;
  /** per group (null where the region has no atom in that group) */
  frames: (Frame | null)[];
  inst: Instance[];
  /** lane/builder-bar: placed on the second chart: its girths and mean radii (null: the first chart, as every older layer) */
  round: RoundTable | null;
  radius: ArrayLike<number> | null;
  /** a tattoo (lane/builder-bar): its design and, per instance, the stencil it is laid on; a sleeve: its fade and how it repeats */
  ink: InkLayer | null;
}
interface InkLayer { art: InkArt; on: { at: Stencil; cos: number; sin: number; hw: number; hh: number; flip: number }[]; fade: Stencil | null; band: boolean; k: Float32Array; x0: number; v0: Float32Array; tall: number; along: Float32Array[] }

const hexRgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

/** The power a picked colour is written into the paint bytes with. TUNED: paint colour space linear → sRGB (owner
 *  2026-10-06, "Match everywhere"). Everywhere else in the identity pipe a hex is the material's colour as is (a
 *  garment's tint, a built garment's vertex colour, a part, the skin, the hair: Color3.FromHexString → the albedo), which
 *  the shader takes as LINEAR; these bytes are a texture, which the shader decodes as sRGB (^2.2). Written as the hex's
 *  own bytes (before), a picked colour came out darker painted than worn: #808080 at 0.22 linear against 0.50. Written
 *  as hex^(1/2.2) — the same encoding renderPaint gives a material's tint and clothes/baseRaster a garment's colour — it
 *  decodes to the same linear value, so one hex looks the same in paint, clothing, parts, skin and hair. Existing painted
 *  looks come out a little brighter (black and white do not move). */
export const PAINT_ENCODE = 1 / 2.2;
/** A picked hex → the compositor's colour (0..1, in the texture's gamma bytes / 255). */
export const paintColour = (h: string): [number, number, number] => hexRgb(h).map((c) => Math.pow(c, PAINT_ENCODE)) as [number, number, number];

/** The extent of a region's atoms inside one group: s half-width (front or back) and t range. */
function regionExtent(chart: ChartInfo, atoms: readonly number[], group: number, back: boolean): { sHalf: number; tMin: number; tMax: number } | null {
  let sHalf = 0, tMin = Infinity, tMax = -Infinity, any = false;
  for (const a of atoms) {
    if (ATOM_GROUP[a] !== group) continue;
    any = true;
    tMin = Math.min(tMin, chart.extent[a * 4]); tMax = Math.max(tMax, chart.extent[a * 4 + 1]);
    sHalf = Math.max(sHalf, chart.extent[a * 4 + (back ? 3 : 2)]);
  }
  return any ? { sHalf: Math.max(sHalf, 0.01), tMin, tMax: Math.max(tMax, tMin + 0.01) } : null;
}

export interface CompileOptions {
  /** what is being painted: the skin, or a garment */
  target: 'skin' | 'garment';
  /** suit mode: every layer paints the skin, whatever its surface */
  suit: boolean;
  /** one texel on the body (m), for antialiasing */
  aa: number;
  /** phase 4c: how many glow layers may glow (the tier's cap, GLOW_LAYER_CAP); later ones paint as normal */
  glowCap?: number;
  /** phase 4c: the doc's player-drawn stamps, for `mark` layers */
  marks?: readonly CreatorMark[];
  /** lane/builder-bar: the skin itself, for tattoos (skinSurface.ts); without it a tattoo draws nothing */
  skin?: { surface: SkinSurface; map: SurfaceMap } | null;
  /** lane/builder-bar: what lives in the skin (doc.skin) and where its face is */
  own?: { K: CreatorSkin; F: FaceFrame | null } | null;
}

/** Does a layer paint this target? */
export function layerApplies(l: PaintLayer, o: Pick<CompileOptions, 'target' | 'suit'>): boolean {
  if (l.hidden) return false;
  if (l.type === 'tattoo') return o.target === 'skin';   // in the skin, never on the clothes
  if (o.target === 'skin') return o.suit || l.surface !== 'garments';
  return !o.suit && l.surface !== 'skin';
}

/** Compile the doc's layers for one target: the first MAX_PAINT_LAYERS, hidden and other-surface layers left out. */
export function compileLayers(layers: readonly PaintLayer[], chart: ChartInfo, o: CompileOptions): CompiledLayer[] {
  const out: CompiledLayer[] = [];
  if (o.target === 'skin' && o.skin && o.own && hasSkinMarks(o.own.K)) out.push(compileSkin(o.own.K, o.own.F, o.skin));
  let glows = 0;
  for (const l of layers.slice(0, MAX_PAINT_LAYERS)) {
    if (!layerApplies(l, o)) continue;
    const glow = l.blend === 'glow' && glows < (o.glowCap ?? Infinity);
    if (glow) glows++;
    // a mark layer whose mark is not there (the sanitiser never lets one through) draws nothing
    const markData = l.type === 'mark' ? o.marks?.find((m) => m.id === l.mark)?.data ?? null : null;
    if (l.type === 'mark' && !(markData && markField(markData))) continue;
    if (l.type === 'tattoo') { const t = compileTattoo(l, chart, o); if (t) out.push(t); continue; }
    out.push(compileLayer(l, chart, o.aa, glow, markData));
  }
  return out;
}

export function compileLayer(l: PaintLayer, first: ChartInfo, aa: number, glow = l.blend === 'glow', markData: string | null = null): CompiledLayer {
  const second = l.wrap === 2 && first.wrap ? first.wrap : null;
  const chart: ChartInfo = second ?? first;
  const atoms = REGION_ATOMS[l.region].map(atomIndex);
  const labels = regionLabelMask(l.region);
  const placedKind = l.type === 'stamp' || l.type === 'text' || l.type === 'mark';
  // a mirrored stamp's copy lands on the other side's atoms (the right arm for a left-arm stamp)
  if (placedKind && l.mirror) for (const a of atoms) labels[ATOM_MIRROR[a] + 1] = 1;
  let labelBits = 0;
  for (let k = 1; k <= ATOM_COUNT; k++) if (labels[k]) labelBits |= 1 << k;
  const col = new Float32Array(9);
  l.colours.slice(0, 3).forEach((c, i) => col.set(paintColour(c), i * 3));
  const rot = (l.at.rot * Math.PI) / 180;
  // phase 4c: a drawn stamp ('mark') is placed, sized and outlined exactly like a library stamp
  const kind: CompiledLayer['kind'] = l.type === 'tattoo' ? 'tattoo' : l.type === 'pattern' ? (l.pattern === 'gradient' ? 'gradient' : 'pattern') : l.type === 'mark' ? 'stamp' : l.type;
  const weight = l.weight ?? 0.5;
  const anchor = regionAnchor(l.region);
  const back = anchor.back;
  // patterns, fills and gradients: a frame in every group the region reaches
  const frames: (Frame | null)[] = [];
  for (let g = 0; g < GROUP_COUNT; g++) {
    const e = regionExtent(chart, atoms, g, back);
    if (!e) { frames.push(null); continue; }
    const isRight = GROUPS[g].endsWith('R'), centre = GROUP_MIRROR[g] === g;
    frames.push({
      s0: (l.at.x - 0.5) * 2 * e.sHalf, t0: e.tMin + l.at.y * (e.tMax - e.tMin), tSpan: e.tMax - e.tMin,
      // a right-side group's chart is its left twin's mirror image: unmirrored, a pattern is printed the same way round
      // on both sides (s flipped); mirrored, it mirrors (s as is) and on a centre group it folds about the midline
      flipS: !l.mirror && isRight ? -1 : 1, fold: l.mirror && centre, back,
    });
  }
  // stamps and text: one instance in the anchor group, and its mirror image
  const inst: Instance[] = [];
  let textUy = 1, textUx = 1;
  if (kind === 'stamp' || kind === 'text') {
    const e = regionExtent(chart, atoms, anchor.group, back) ?? { sHalf: 0.1, tMin: 0, tMax: 0.2 };
    let hw: number, hh: number;
    if (kind === 'text') {
      const tb = textBlock(l.text ?? '');
      textUy = (TEXT_HEIGHT * l.at.scale) / GLYPH_H; textUx = textUy * l.at.stretch;
      hw = (tb.w / 2) * textUx; hh = (tb.h / 2) * textUy;
    } else {
      const half = (STAMP_SIZE / 2) * l.at.scale, k = Math.sqrt(l.at.stretch);
      hw = half * k; hh = half / k;
    }
    const s0 = (l.at.x - 0.5) * 2 * e.sHalf, t0 = e.tMin + l.at.y * (e.tMax - e.tMin);
    // how far from its centre the instance can draw: a stamp to its square's corner plus the widest outline (0.34 of
    // its half-size), text to its block plus the widest outline (2 grid units); and the antialias
    const reach = (kind === 'text' ? Math.hypot(hw, hh) + 2 * textUy : Math.hypot(hw, hh) * 1.36) + 2 * aa;
    const mk = (group: number, sx: number, r: number, flip: number): Instance => {
      const R = chart.radius[group] || 0.1;
      let groupBits = 0;
      for (let a = 0; a < ATOM_COUNT; a++) if (ATOM_GROUP[a] === group && labels[a + 1]) groupBits |= 1 << (a + 1);
      // the narrowest the limb is where the stamp reaches: the most of the way round it can cover
      let least = R;
      if (second) for (let q = -4; q <= 4; q++) least = Math.min(least, roundOf(second.round, group, t0 + (reach * q) / 4));
      return {
        groupBits, group, back, s0: sx, t0, cos: Math.cos(r), sin: Math.sin(r), hw, hh, flip, reach,
        angLo: (second ? sx / R - reach / least : (sx - reach) / R) + (back ? Math.PI : 0), angSpan: (2 * reach) / least, tLo: t0 - reach, tHi: t0 + reach,
      };
    };
    inst.push(mk(anchor.group, s0, rot, 1));
    // the mirror image: the other side's group (or the same centre group) at −s; a shape is flipped, text never is
    if (l.mirror) inst.push(mk(GROUP_MIRROR[anchor.group], -s0, -rot, kind === 'text' ? 1 : -1));
  }
  const stretch = l.at.stretch;
  return {
    id: l.id,
    sig: JSON.stringify([l.type, l.region, l.pattern, l.stamp, l.text, l.at, l.colours, l.opacity, l.mirror, l.blend, weight, ...(glow ? ['glow'] : []), ...(markData ? [markData] : []), ...(second ? ['w2'] : [])]),
    kind, labels, labelBits, multiply: l.blend === 'multiply', glow, opacity: l.opacity, col, ncol: Math.min(3, l.colours.length), weight,
    pattern: l.pattern ?? null, stamp: l.stamp ?? null, mark: markData ? markField(markData) : null, text: l.text ?? '',
    cos: Math.cos(rot), sin: Math.sin(rot),
    invPeriod: 1 / (PATTERN_PERIOD * l.at.scale), invStretch: 1 / stretch,
    textUy, textUx,
    frames, inst, round: second?.round ?? null, radius: second?.radius ?? null, ink: null,
  };
}

const NO_ART: InkArt = { size: 0, tile: false, line: new Float32Array(0), a: new Float32Array(0), b: new Float32Array(0) };
/** The size of a sleeve's repeat at scale 1 (m), and of a band's. */
export const SLEEVE_TILE = 0.15, BAND_TILE = 0.09;
/** A tattoo's size at scale 1 (m). */
export const TATTOO_SIZE = 0.12;
let lastField: { K: string; S: SkinSurface; map: SurfaceMap; f: SkinField } | null = null;
/** The skin's own marks: one layer under everything a player paints. The last field is kept, so an edit above it does not work them out again. */
function compileSkin(K: CreatorSkin, F: FaceFrame | null, s: { surface: SkinSurface; map: SurfaceMap }): CompiledLayer {
  const { tone: _t, ...draws } = K, key = JSON.stringify(draws), labels = new Uint8Array(ATOM_COUNT + 1); void _t;
  for (let k = 1; k <= ATOM_COUNT; k++) labels[k] = headOnly(K) && ATOM_GROUP[k - 1] !== 0 ? 0 : 1;
  let bits = 0; for (let k = 1; k <= ATOM_COUNT; k++) if (labels[k]) bits |= 1 << k;
  if (!lastField || lastField.K !== key || lastField.S !== s.surface || lastField.map !== s.map) lastField = { K: key, S: s.surface, map: s.map, f: new SkinField(K, s.surface, s.map, F) };
  return { id: '~skin', sig: `skin|${key}`, kind: 'skin', own: lastField.f, labels, labelBits: bits, multiply: false, glow: false, opacity: 1, col: new Float32Array(9), ncol: 0, weight: 0, pattern: null, stamp: null, mark: null, text: '', cos: 1, sin: 0, invPeriod: 1, invStretch: 1, textUy: 1, textUx: 1, frames: [], inst: [], round: null, radius: null, ink: null };
}
/** The mean of the skin in a buffer's own terms (one texel in 64 of the covered ones): what a texel's light and dark are measured against. */
function skinMean(B: PaintBuffers): number {
  if (!B.base) return Math.max(0.05, (B.flat[0] * B.tint[0] + B.flat[1] * B.tint[1] + B.flat[2] * B.tint[2]) / 3);
  let s = 0, n = 0; for (let i = 0; i < B.map.label.length; i += 61) if (B.map.label[i]) { s += B.base[i * 4] * B.tint[0] + B.base[i * 4 + 1] * B.tint[1] + B.base[i * 4 + 2] * B.tint[2]; n++; }
  return n ? Math.max(0.05, s / n / 765) : 0.5;
}
/** Skin with no colour of its own left in it (vitiligo, an old scar), as gamma bytes / 255. */
const BARE = [0.955, 0.825, 0.765];

/** A tattoo: a piece pressed on at a spot (skinSurface.ts), or a sleeve / band that goes all the way round and meets itself. */
function compileTattoo(l: PaintLayer, first: ChartInfo, o: CompileOptions): CompiledLayer | null {
  if (!l.art || !o.skin) return null;
  const chart = first.wrap ?? first, base = compileLayer(l, first, o.aa, false), { surface, map } = o.skin;
  const ink: InkLayer = { art: NO_ART, on: [], fade: null, band: isBandArt(l.art), k: new Float32Array(GROUP_COUNT), x0: (l.at.x - 0.5) * 2, v0: new Float32Array(GROUP_COUNT), tall: l.at.stretch, along: [] };
  const all = new Uint8Array(ATOM_COUNT + 1).fill(1); all[0] = 0;
  if (!isWrapArt(l.art)) {
    const anchor = regionAnchor(l.region), atoms = REGION_ATOMS[l.region].map(atomIndex), e = regionExtent(chart, atoms, anchor.group, anchor.back); if (!e) return null;
    const half = (TATTOO_SIZE / 2) * l.at.scale, k = Math.sqrt(l.at.stretch), hw = half * k, hh = half / k, reach = Math.hypot(hw, hh), s0 = (l.at.x - 0.5) * 2 * e.sHalf, t0 = e.tMin + l.at.y * (e.tMax - e.tMin), rot = (l.at.rot * Math.PI) / 180;
    const put = (g: number, s: number, r: number, flip: number): void => { ink.on.push({ at: stencilAt(surface, map, g, s / (chart.radius[g] || 0.1) + (anchor.back ? Math.PI : 0), t0, reach), cos: Math.cos(r), sin: Math.sin(r), hw, hh, flip }); };
    ink.art = inkArtFor(l.art, (map.metresPerTexel / Math.min(hw, hh)) * 1.2);
    put(anchor.group, s0, rot, 1); if (l.mirror) put(GROUP_MIRROR[anchor.group], -s0, -rot, -1);
    return { ...base, kind: 'tattoo', labels: all, labelBits: -1, ink, sig: `${base.sig}|${l.art}` };
  }
  const regions = l.mirror ? [l.region, mirrorRegion(l.region)] : [l.region], labels = new Uint8Array(ATOM_COUNT + 1);
  for (const r of regions) regionLabelMask(r).forEach((v, i) => { if (v) labels[i] = 1; });
  let labelBits = 0; for (let k = 1; k <= ATOM_COUNT; k++) if (labels[k]) labelBits |= 1 << k;
  ink.fade = regionFade(surface, map, regions);
  for (let g = 0; g < GROUP_COUNT; g++) {
    // repeats that close on themselves: a whole number round the part, the design as tall as it is wide at every height (it narrows with the wrist)
    const R = chart.radius[g] || 0.1; ink.k[g] = Math.max(1, Math.round((TWO_PI * R) / ((ink.band ? BAND_TILE : SLEEVE_TILE) * l.at.scale)));
    if (labelBits && regions.some((r) => REGION_ATOMS[r].some((q) => ATOM_GROUP[atomIndex(q)] === g))) ink.art = inkArtFor(l.art, ((map.metresPerTexel * 2) / ((TWO_PI * R) / ink.k[g])) * 1.2);
    const tab = first.wrap?.round, n = tab ? tab.n[g] : 2, run = new Float32Array(n); for (let i = 1; i < n; i++) run[i] = run[i - 1] + (WRAP_STEP * 2) / ((tab ? tab.round[g][i] + tab.round[g][i - 1] : 2 * R) || 0.1); ink.along.push(run);
    const e = regionExtent(chart, regions.flatMap((r) => REGION_ATOMS[r].map(atomIndex)), g, false); ink.v0[g] = e && tab ? alongOf(tab, run, g, e.tMin + l.at.y * (e.tMax - e.tMin)) : 0;
  }
  return { ...base, kind: 'sleeve', labels, labelBits, ink, inst: [], round: first.wrap?.round ?? null, radius: chart.radius, sig: `${base.sig}|${l.art}` };
}
const alongOf = (R: RoundTable, run: Float32Array, g: number, t: number): number => { const n = R.n[g], x = Math.min(n - 1, Math.max(0, (t - R.t0[g]) / WRAP_STEP)), i = Math.min(n - 1, x | 0), j = Math.min(n - 1, i + 1); return run[i] + (run[j] - run[i]) * (x - i); };
const mirrorRegion = (r: PaintLayer['region']): PaintLayer['region'] => (r.endsWith('Left') ? r.replace('Left', 'Right') : r.endsWith('Right') ? r.replace('Right', 'Left') : r) as PaintLayer['region'];

// ── which tiles a layer touches ──────────────────────────────────────────────────────────────────────────────────────

/** Can this layer change any texel of tile k? */
export function layerTouchesTile(L: CompiledLayer, map: SurfaceMap, k: number): boolean {
  if (L.kind === 'tattoo') return L.ink!.on.some((q) => q.at.has(k));
  const T = L.round && map.wrap ? map.wrap.tiles : map.tiles;
  if (!(T.labels[k] & L.labelBits)) return false;
  if (!L.inst.length) return true;
  for (const I of L.inst) {
    if (!(T.labels[k] & I.groupBits)) continue;   // the tile holds none of this instance's group's labels
    if (T.tHi[k] < I.tLo || T.tLo[k] > I.tHi) continue;
    if (!arcsOverlap(T.angLo[k], T.angSpan[k], I.angLo, I.angSpan)) continue;
    return true;
  }
  return false;
}

/** Mark the tiles a layer touches. */
export function markLayerTiles(L: CompiledLayer, map: SurfaceMap, dirty: Uint8Array): void {
  const n = map.tiles.n * map.tiles.n;
  for (let k = 0; k < n; k++) if (!dirty[k] && layerTouchesTile(L, map, k)) dirty[k] = 1;
}

/**
 * The tiles an edit changes: under the old and the new version of every layer whose drawing changed, moved or went.
 * Returns how many tiles are marked.
 */
export function dirtyTiles(prev: readonly CompiledLayer[], next: readonly CompiledLayer[], map: SurfaceMap, dirty: Uint8Array): number {
  const n = Math.max(prev.length, next.length);
  for (let i = 0; i < n; i++) {
    const a = prev[i], b = next[i];
    if (a && b && a.sig === b.sig) continue;
    if (a) markLayerTiles(a, map, dirty);
    if (b) markLayerTiles(b, map, dirty);
  }
  let c = 0; for (let k = 0; k < dirty.length; k++) c += dirty[k];
  return c;
}

// ── the per-texel loop ───────────────────────────────────────────────────────────────────────────────────────────────

export interface PaintBuffers {
  map: SurfaceMap;
  /** RGBA bytes of the material's own albedo texture at the map's size, or null for a flat colour */
  base: Uint8Array | null;
  /** the flat albedo (0..1) when there is no texture */
  flat: [number, number, number];
  /** the material's colour, as a multiplier on the texture's gamma bytes (renderPaint: colour^(1/2.2)) */
  tint: [number, number, number];
  /** the output, RGBA, size × size */
  out: Uint8Array;
  /** lane/builder-bar: a see-through picture instead of an opaque one, for a finished body whose own maps stay under it: only what the layers add over
   *  `flat`, already weighed by how much of the skin (or cloth) it hides, which is the alpha (heroOnePaint.ts lays it over). */
  over?: boolean;
  /** one texel on the body (m) */
  aa: number;
  radius: ArrayLike<number>;
  /** the skin's mean lightness in these buffers, worked out when marks need it */
  mean?: number;
  /** Phase 4a (hide / cut-out, tool #4): labels to CUT (index by texel label, 1 = cut): those texels get alpha 0, which
   *  the skin's alpha test (renderPaint) turns into a hole. Null or absent: everything opaque, as before. */
  cut?: Uint8Array | null;
  /** Phase 4c: the emission buffer (RGBA, size × size, size = map.size >> shift), present only while a layer glows. Each
   *  of its texels takes the brightest emission of the map texels it covers. */
  emit?: EmitBuffer | null;
}

export interface EmitBuffer { buf: Uint8Array; size: number; shift: number }

/** The cut table for a set of regions (null when nothing is cut). */
export function cutLabels(regions: readonly PaintLayer['region'][]): Uint8Array | null {
  if (!regions.length) return null;
  const m = new Uint8Array(ATOM_COUNT + 1);
  for (const r of regions) { const rm = regionLabelMask(r); for (let k = 1; k < rm.length; k++) if (rm[k]) m[k] = 1; }
  return m;
}

const scratch = new Float32Array(2);
const acc = new Float32Array(1);
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const cover = (d: number, aa: number): number => clamp01(0.5 - d / aa);

/** Composite one tile: the albedo, then every layer that touches it, in order. */
export function compositeTile(B: PaintBuffers, layers: readonly CompiledLayer[], k: number, below?: BelowCache | null): void {
  // phase 4c: emission needs every layer from the bottom (a glow under the edited layer still glows), so no below cache
  if (below && !B.emit && below.from > 0 && below.from <= layers.length) {
    if (!below.valid[k]) { tilePass(B, layers, 0, below.from, k, null, below.buf); below.valid[k] = 1; }
    tilePass(B, layers, below.from, layers.length, k, below.buf, B.out);
    return;
  }
  tilePass(B, layers, 0, layers.length, k, null, B.out);
}

/**
 * THE BELOW CACHE (the editor's fast path). While a player drags one layer, every layer under it draws the same thing
 * every step, so the composite of layers [0, from) is kept per tile (filled the first time a tile is drawn) and each
 * step blends only the edited layer and those above it. renderPaint keeps one while the same single layer keeps
 * changing and drops it on any other edit. Its 8-bit buffer rounds once more than the straight path: the two agree
 * to 1/255 per channel (composite.test.ts).
 */
export interface BelowCache { from: number; buf: Uint8Array; valid: Uint8Array }

/** Blend layers [from, to) over the albedo (or over `src`, a below-cache buffer) for one tile into `dst`. */
function tilePass(B: PaintBuffers, layers: readonly CompiledLayer[], from: number, to: number, k: number, src: Uint8Array | null, dst: Uint8Array): void {
  const { map } = B;
  const base = src ?? B.base, out = dst;
  const label = map.label, angQ = map.ang, ttQ = map.tt, radius = B.radius, aa = B.aa, ang2 = map.wrap?.ang ?? null;
  const size = map.size, n = map.tiles.n;
  const x0 = (k % n) * TILE, y0 = Math.floor(k / n) * TILE;
  const x1 = Math.min(size, x0 + TILE), y1 = Math.min(size, y0 + TILE);
  const active: CompiledLayer[] = [];
  for (let li = from; li < to; li++) if (layerTouchesTile(layers[li], map, k)) active.push(layers[li]);
  const na = active.length, own = na && active[0].own ? active[0].own.tile(k) : null, mean = own ? (B.mean ??= skinMean(B)) : 1;
  const [tr, tg, tb] = src ? [1, 1, 1] : B.tint;
  const cut = B.cut ?? null;
  const fr = B.flat[0] * tr, fg = B.flat[1] * tg, fb = B.flat[2] * tb;
  const rgba = RGBA, over = B.over === true;
  // phase 4c: this tile's block of the emission buffer starts dark (tiles are 16 texels and the shift at most 4, so no two
  // tiles share an emission texel); every texel below then writes its emission into it, the brightest winning
  const E = src ? null : B.emit ?? null;
  const es = E ? E.shift : 0;
  if (E) {
    for (let ey = y0 >> es; ey < ((y1 - 1) >> es) + 1; ey++) E.buf.fill(0, (ey * E.size + (x0 >> es)) * 4, (ey * E.size + ((x1 - 1) >> es) + 1) * 4);
  }
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = y * size + x, o = i * 4;
      let r: number, g: number, b: number;
      let er = 0, eg = 0, eb = 0, seen = 1;   // seen: how much of what is under the layers still shows (`over`)
      if (base) { r = base[o] * tr / 255; g = base[o + 1] * tg / 255; b = base[o + 2] * tb / 255; }
      else { r = fr; g = fg; b = fb; }
      const lab = label[i];
      if (lab && na) {
        const grp = ATOM_GROUP[lab - 1];
        const angF = angQ[i] / ANG_Q;
        const t = ttQ[i] / T_Q;
        const R = radius[grp];
        for (let li = 0; li < na; li++) {
          const L = active[li];
          if (!L.labels[lab]) continue;
          let a: number;
          if (L.own) {
            if (!own) continue; const j = ((y - y0) * TILE + (x - x0)) * 4, brown = own[j] / 255, pale = own[j + 1] / 255, red = own[j + 2] / 255, dark = own[j + 3] / 255;
            if (pale) { const lift = Math.pow(Math.max(0.3, Math.min(1.5, (r + g + b) / 3 / mean)), 0.6); r += (Math.min(1, BARE[0] * lift) - r) * pale; g += (Math.min(1, BARE[1] * lift) - g) * pale; b += (Math.min(1, BARE[2] * lift) - b) * pale; }
            if (red) { r *= 1 + 0.03 * red; g *= 1 - 0.2 * red; b *= 1 - 0.17 * red; }
            if (brown) { r *= 1 - 0.54 * brown; g *= 1 - 0.67 * brown; b *= 1 - 0.72 * brown; }
            if (dark) { r *= 1 - 0.46 * dark; g *= 1 - 0.54 * dark; b *= 1 - 0.55 * dark; }
            if (over) seen *= (1 - pale) * (1 - 0.25 * red) * (1 - 0.75 * brown) * (1 - 0.6 * dark);
            continue;
          }
          if (L.ink) {
            if (!inkAt(L, k, (y - y0) * TILE + (x - x0), grp, ang2 ? ang2[i] / ANG_Q : angF, t)) continue;
            // in the skin, not on it: the ink takes the skin's own light and dark, and a little skin always shows through
            for (let ch = 2; ch >= 0; ch--) {
              const q = INK[ch === 2 ? 1 : ch === 1 ? 2 : 0] * L.opacity * (ch ? INK_COLOUR : INK_LINE); if (q <= 0.002) continue;
              const c3 = ch === 2 ? 3 : ch === 1 ? 6 : 0; if (ch && L.ncol < (ch === 2 ? 2 : 3)) continue;
              const cr = L.col[c3], cg = L.col[c3 + 1], cb = L.col[c3 + 2];
              r += (cr * (INK_OWN + INK_SKIN * r) - r) * q; g += (cg * (INK_OWN + INK_SKIN * g) - g) * q; b += (cb * (INK_OWN + INK_SKIN * b) - b) * q;
              seen *= 1 - q; if (E) { er *= 1 - q; eg *= 1 - q; eb *= 1 - q; }
            }
            continue;
          }
          if (L.kind === 'fill') {   // the common case, inline
            a = L.opacity; rgba[0] = L.col[0]; rgba[1] = L.col[1]; rgba[2] = L.col[2];
          } else {
            if (!(L.round ? layerColour(L, grp, ang2 ? ang2[i] / ANG_Q : angF, t, L.radius![grp], aa, rgba) : layerColour(L, grp, angF, t, R, aa, rgba))) continue;
            a = rgba[3] * L.opacity;
          }
          if (a <= 0) continue;
          seen *= 1 - a;
          if (L.multiply) {
            r *= 1 - a + rgba[0] * a; g *= 1 - a + rgba[1] * a; b *= 1 - a + rgba[2] * a;
            if (E) { er *= 1 - a + rgba[0] * a; eg *= 1 - a + rgba[1] * a; eb *= 1 - a + rgba[2] * a; }
          } else {
            r += (rgba[0] - r) * a; g += (rgba[1] - g) * a; b += (rgba[2] - b) * a;
            // emission: a glow layer's ink lights up, any other paint over it covers it
            if (E) {
              if (L.glow) { er += (rgba[0] - er) * a; eg += (rgba[1] - eg) * a; eb += (rgba[2] - eb) * a; }
              else { er *= 1 - a; eg *= 1 - a; eb *= 1 - a; }
            }
          }
        }
      }
      if (E && (er > 0 || eg > 0 || eb > 0)) {
        const eo = (((y >> es) * E.size) + (x >> es)) * 4, eb8 = E.buf;
        const vr = er >= 1 ? 255 : (er * 255 + 0.5) | 0, vg = eg >= 1 ? 255 : (eg * 255 + 0.5) | 0, vb = eb >= 1 ? 255 : (eb * 255 + 0.5) | 0;
        if (vr > eb8[eo]) eb8[eo] = vr;
        if (vg > eb8[eo + 1]) eb8[eo + 1] = vg;
        if (vb > eb8[eo + 2]) eb8[eo + 2] = vb;
        eb8[eo + 3] = 255;
      }
      if (over) { r -= fr * seen; g -= fg * seen; b -= fb * seen; }
      out[o] = r >= 1 ? 255 : r <= 0 ? 0 : (r * 255 + 0.5) | 0;
      out[o + 1] = g >= 1 ? 255 : g <= 0 ? 0 : (g * 255 + 0.5) | 0;
      out[o + 2] = b >= 1 ? 255 : b <= 0 ? 0 : (b * 255 + 0.5) | 0;
      out[o + 3] = over ? ((1 - seen) * 255 + 0.5) | 0 : cut && cut[lab] ? 0 : 255;
    }
  }
}
const RGBA = new Float32Array(4);
const INK = new Float32Array(3), INK1 = new Float32Array(3);
/** How much of the skin a line and a colour hide at full strength; what an ink shows of its own and of the skin's light (pale skin: the ink as picked). */
export const INK_LINE = 0.88, INK_COLOUR = 0.8, INK_OWN = 0.38, INK_SKIN = 0.72;
/** A tattoo's three inks at one texel (line, colour a, colour b) into INK. */
function inkAt(L: CompiledLayer, k: number, o: number, grp: number, ang: number, t: number): boolean {
  const Q = L.ink!; INK[0] = INK[1] = INK[2] = 0;
  if (L.kind === 'tattoo') {
    let any = false;
    for (const I of Q.on) {
      const P = I.at.get(k); if (!P) continue; const U = P[o * 2], V = P[o * 2 + 1]; if (U !== U) continue;
      if (!sampleInk(Q.art, ((U * I.cos + V * I.sin) * I.flip) / I.hw, (-U * I.sin + V * I.cos) / I.hh, INK1)) continue;
      any = true; for (let c = 0; c < 3; c++) if (INK1[c] > INK[c]) INK[c] = INK1[c];
    }
    return any;
  }
  const F = Q.fade?.get(k), w = F ? F[o * 2] : 1; if (!(w > 0.5)) return false;
  const n = Q.k[grp] / Math.PI, x = ang * n * (L.frames[grp]?.flipS ?? 1) + Q.x0, y = ((L.round ? alongOf(L.round, Q.along[grp], grp, t) : t / (L.radius![grp] || 0.1)) - Q.v0[grp]) * n;
  if (Q.band ? Math.abs(y) >= Q.tall : false) return false;
  if (!sampleInk(Q.art, x, Q.band ? y / Q.tall : y / Q.tall, INK)) return false;
  if (!Q.band) { const f = w >= 0.8 ? 1 : (w - 0.5) / 0.3, s = f * f * (3 - 2 * f); INK[0] *= s; INK[1] *= s; INK[2] *= s; }
  return true;
}

/** A layer's colour and coverage at one texel (group, front-origin angle, t). False when it draws nothing there. */
function layerColour(L: CompiledLayer, grp: number, angF: number, t: number, R: number, aa: number, o: Float32Array): boolean {
  const c = L.col;
  if (L.kind === 'fill') { o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 1; return true; }
  if (L.kind === 'pattern' || L.kind === 'gradient') {
    const F = L.frames[grp];
    if (!F) return false;
    let ang = angF;
    if (F.back) { ang -= Math.PI; if (ang <= -Math.PI) ang += TWO_PI; }
    let s = ang * R * F.flipS;
    if (F.fold) s = Math.abs(s);
    const ds = s - F.s0, dt = t - F.t0;
    const u = ds * L.cos + dt * L.sin, v = -ds * L.sin + dt * L.cos;
    if (L.kind === 'gradient') {
      const gpos = 0.5 + v / (Math.max(F.tSpan, 0.05) / L.invPeriod / PATTERN_PERIOD);
      if (L.ncol === 1) { o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 1 - clamp01(gpos); return true; }
      const m = gradientMix(gpos, L.ncol, L.weight);
      const a = m.from * 3, b = m.to * 3;
      o[0] = c[a] + (c[b] - c[a]) * m.k; o[1] = c[a + 1] + (c[b + 1] - c[a + 1]) * m.k; o[2] = c[a + 2] + (c[b + 2] - c[a + 2]) * m.k; o[3] = 1;
      return true;
    }
    const p = u * L.invPeriod * L.invStretch, q = v * L.invPeriod;
    samplePattern(L.pattern!, p, q, L.weight, aa * L.invPeriod, scratch);
    const ink = scratch[0], acc2 = L.ncol >= 3 ? scratch[1] : 0;
    if (L.ncol === 1) { o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = ink; return ink > 0; }
    // the second colour is the ground, the first the ink over it, the third the accent over both
    let r = c[3] + (c[0] - c[3]) * ink, g = c[4] + (c[1] - c[4]) * ink, b = c[5] + (c[2] - c[5]) * ink;
    if (acc2 > 0) { r += (c[6] - r) * acc2; g += (c[7] - g) * acc2; b += (c[8] - b) * acc2; }
    o[0] = r; o[1] = g; o[2] = b; o[3] = 1;
    return true;
  }
  // stamp / text: the strongest instance in this group
  let best = 0, fill = 0, pupil = 0;
  for (const I of L.inst) {
    if (I.group !== grp) continue;
    let ang = angF;
    if (I.back) { ang -= Math.PI; if (ang <= -Math.PI) ang += TWO_PI; }
    let ds = ang * R - I.s0;
    const dt = t - I.t0;
    if (L.round) ds *= roundOf(L.round, grp, t) / R;   // metres on the skin at this height
    if (ds > I.reach || ds < -I.reach || dt > I.reach || dt < -I.reach) continue;
    const u = (ds * I.cos + dt * I.sin) * I.flip, v = -ds * I.sin + dt * I.cos;
    let sd: number, unit: number, ow: number;
    if (L.kind === 'text') {
      // distances in glyph-grid units (the vertical unit; a stretched line is wider, not thicker)
      unit = L.textUy;
      sd = textDistance(L.text, u / L.textUx, v / L.textUy);
      ow = 0.25 + 1.6 * L.weight;
    } else {
      const ux = u / I.hw, vy = v / I.hh;
      if (ux < -1.36 || ux > 1.36 || vy < -1.36 || vy > 1.36) continue;
      unit = Math.min(I.hw, I.hh);
      acc[0] = Infinity;
      sd = L.mark ? sampleMark(L.mark, ux, vy) : stampDistance(L.stamp!, ux, vy, acc);
      ow = 0.04 + 0.3 * L.weight;
      if (acc[0] !== Infinity) pupil = Math.max(pupil, cover(acc[0], aa / unit));
    }
    const aaU = aa / unit;
    const total = L.ncol >= 2 ? cover(sd - ow, aaU) : cover(sd, aaU);
    if (total > best) { best = total; fill = cover(sd, aaU); }
  }
  if (best <= 0) return false;
  // fill in the first colour; an outline in the second; the eye's pupil in the third (or a hole with fewer colours)
  let r = c[0], g = c[1], b = c[2], a = best;
  if (L.ncol >= 2 && best > 0) {
    const k = fill / best;
    r = c[3] + (c[0] - c[3]) * k; g = c[4] + (c[1] - c[4]) * k; b = c[5] + (c[2] - c[5]) * k;
  }
  if (pupil > 0) {
    const p = pupil * fill;
    if (L.ncol >= 3) { r += (c[6] - r) * p; g += (c[7] - g) * p; b += (c[8] - b) * p; }
    else a = Math.max(0, a - p);
  }
  o[0] = r; o[1] = g; o[2] = b; o[3] = a;
  return a > 0;
}

/** Composite every marked tile (and clear the marks). Returns the texel rectangle it changed, or null. */
export function compositeDirty(B: PaintBuffers, layers: readonly CompiledLayer[], dirty: Uint8Array, budgetMs = Infinity, now: () => number = () => Date.now(), below: BelowCache | null = null): { x0: number; y0: number; x1: number; y1: number; left: number } | null {
  const n = B.map.tiles.n;
  const start = now();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, left = 0;
  for (let k = 0; k < dirty.length; k++) {
    if (!dirty[k]) continue;
    if (now() - start > budgetMs) { left++; continue; }
    compositeTile(B, layers, k, below);
    dirty[k] = 0;
    const tx = (k % n) * TILE, ty = Math.floor(k / n) * TILE;
    x0 = Math.min(x0, tx); y0 = Math.min(y0, ty); x1 = Math.max(x1, Math.min(B.map.size, tx + TILE)); y1 = Math.max(y1, Math.min(B.map.size, ty + TILE));
  }
  return Number.isFinite(x0) ? { x0, y0, x1, y1, left } : left ? { x0: 0, y0: 0, x1: 0, y1: 0, left } : null;
}

