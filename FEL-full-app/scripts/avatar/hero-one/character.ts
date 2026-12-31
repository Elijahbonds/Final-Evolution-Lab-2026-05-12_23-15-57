// A SHORT SPEC FOR A NEW CHARACTER (lane/cast-one, docs/MAKE-A-CHARACTER.md). A person, or a small local model, fills in one short file of named
// choices; this checks it, says in plain words what is wrong and what would be right, and turns it into the full spec build.py reads.
// Nothing here needs Blender: `npx tsx scripts/avatar/hero-one/character.ts <my-character.json>` checks a file in a second.
// Every choice lands inside ranges the two finished characters were built with, so no choice can make a monster. New looks belong in the
// tables below, not in a character's file.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

type Rgb = [number, number, number];
type Bag = Record<string, unknown>;
export interface Checked { errors: string[]; warnings: string[]; full: Bag | null }

/** Tone, linear light. `dark` is the finished man's, the finished woman's lies between `brown` and `tan`; the rest are set beyond them. assumption: by eye */
export const SKINS: Record<string, Rgb> = { deep: [0.125, 0.056, 0.034], dark: [0.24, 0.106, 0.0615], brown: [0.33, 0.172, 0.103], tan: [0.44, 0.262, 0.165], olive: [0.5, 0.33, 0.215], light: [0.53, 0.335, 0.24], fair: [0.59, 0.4, 0.305] };
export const HAIR_COLOURS: Record<string, Rgb> = { black: [0.026, 0.0195, 0.016], 'dark brown': [0.045, 0.026, 0.0165], brown: [0.085, 0.045, 0.025], auburn: [0.13, 0.042, 0.02], blonde: [0.36, 0.23, 0.115], grey: [0.2, 0.185, 0.165] };
export const EYES: Record<string, Rgb | null> = { brown: null, 'dark brown': [0.034, 0.015, 0.007], hazel: [0.085, 0.052, 0.016], green: [0.05, 0.075, 0.032], blue: [0.045, 0.085, 0.14], grey: [0.09, 0.1, 0.11] };
export const COLOURS: Record<string, string> = { black: '#14161d', white: '#e6e3da', grey: '#8b9099', navy: '#152449', blue: '#1f56b5', sky: '#5fa8dc', teal: '#0f8089', green: '#1d7a43', lime: '#9cc832', yellow: '#edc32a', gold: '#c39436', orange: '#dd6a1f', red: '#b2332d', maroon: '#5c1a26', pink: '#dd6b98', purple: '#5a3592', cream: '#e5dcc6' };
/** player: someone may dress them and shape their face. opponent: they are who they are, so their file leaves out what only the builder uses and is smaller. */
export const ROLES = ['player', 'opponent'];
export const BUILDS = ['slim', 'athletic', 'strong', 'heavy', 'big'];      // heavy: soft and wide; big: heavy with a lot of muscle under it
const SHAPES: Record<string, Record<string, number>> = {
  oval: { 'head/head-oval': 0.4 }, square: { 'head/head-square': 0.45, 'head/head-oval': 0.1, 'chin/chin-width-incr': 0.2 }, round: { 'head/head-round': 0.4, 'cheek/*-cheek-volume-incr': 0.15 },
  long: { 'head/head-rectangular': 0.3, 'head/head-scale-vert-incr': 0.15 }, heart: { 'head/head-invertedtriangular': 0.35, 'chin/chin-triangle': 0.2 }, diamond: { 'head/head-diamond': 0.4, 'cheek/*-cheek-bones-incr': 0.15 },
};
/** Each slider: the shape at -3, the shape at +3, and how much of it at the end. */
const SLIDERS: Record<string, [string, string, number]> = {
  jaw_width: ['chin/chin-width-decr', 'chin/chin-width-incr', 0.5], chin: ['chin/chin-prominent-decr', 'chin/chin-prominent-incr', 0.4], cheekbones: ['cheek/*-cheek-bones-decr', 'cheek/*-cheek-bones-incr', 0.35],
  cheeks: ['cheek/*-cheek-volume-decr', 'cheek/*-cheek-volume-incr', 0.45], nose_width: ['nose/nose-width3-decr', 'nose/nose-width3-incr', 0.35], nose_length: ['nose/nose-scale-vert-decr', 'nose/nose-scale-vert-incr', 0.3], nose_bridge: ['nose/nose-hump-decr', 'nose/nose-hump-incr', 0.3],
  lips: ['mouth/mouth-lowerlip-volume-decr', 'mouth/mouth-lowerlip-volume-incr', 0.45], mouth_width: ['mouth/mouth-scale-horiz-decr', 'mouth/mouth-scale-horiz-incr', 0.3], eye_size: ['eyes/*-eye-scale-decr', 'eyes/*-eye-scale-incr', 0.25], eye_tilt: ['eyes/*-eye-corner2-down', 'eyes/*-eye-corner2-up', 0.5],
};
/** How strong the brow is drawn, and which of the free brow sets it comes from (named from the sets' own pictures; `arched` and `full` are worn by the two finished characters). */
const BROWS: Record<string, number> = { thin: 1.4, natural: 2.2, thick: 2.9 };
const BROW_SHAPES: Record<string, string> = { straight: 'eyebrow004', arched: 'eyebrow002', soft: 'eyebrow001', full: 'eyebrow012' };
const EXPRESSIONS: Record<string, Record<string, number>> = {
  calm: { mouthSmileLeft: 0.18, mouthSmileRight: 0.18, mouthPressLeft: 0.3, mouthPressRight: 0.3, browInnerUp: 0.14 },
  friendly: { mouthSmileLeft: 0.26, mouthSmileRight: 0.3, mouthPressLeft: 0.32, mouthPressRight: 0.32, cheekSquintLeft: 0.12, cheekSquintRight: 0.12, browInnerUp: 0.1 },
  focused: { mouthPressLeft: 0.34, mouthPressRight: 0.34, browDownLeft: 0.22, browDownRight: 0.22, mouthSmileLeft: 0.06, mouthSmileRight: 0.06 },
  sure: { mouthSmileLeft: 0.24, mouthSmileRight: 0.16, browInnerUp: 0.14, browOuterUpLeft: 0.1, cheekSquintLeft: 0.1, mouthPressLeft: 0.3, mouthPressRight: 0.3 },
};
const STYLES = ['curls', 'short curls', 'buzz', 'cornrows', 'none'], FADES = ['none', 'low', 'high'], HAIRLINES: Record<string, number> = { low: -0.004, natural: 0, high: 0.006 };
const BEARDS: Record<string, number> = { none: 0, 'light stubble': 0.5, stubble: 0.8 }, FRECKLES: Record<string, number> = { none: 0, few: 0.5, many: 1 }, FITS: Record<string, number> = { close: 1.05, regular: 1.1, loose: 1.14 };
/** What the two finished characters' faces were drawn in by hand on top of the free shapes (their own specs hold the full lists): [out, up, forward] on the head, and how far it goes there in millimetres.
 *  A spec takes the ones of its sex, less of them on a heavy face. The zeros hold a place still. */
const SCULPT_ALL: number[][] = [[0, 1.566, 0.167, 0, 0.4, 1], [0, 1.577, 0.16, 0, 0, 0.8], [0, 1.588, 0.154, 0, 0, 0.3], [0, 1.605, 0.146, 0, 0, 0], [0.018, 1.566, 0.15, 0, 0, 0], [0.022, 1.575, 0.143, 0, 0, 0], [0.03, 1.575, 0.14, 0, 0, 0], [0.026, 1.604, 0.14, 0, 0, 0], [0, 1.557, 0.159, 0, 0, -1.44], [0, 1.546, 0.161, 0, 0, -2.4], [0, 1.538, 0.158, 0, 0, -2.4], [0, 1.528, 0.159, 0, 0, -2.64], [0.012, 1.546, 0.16, 0, 0, -2.4], [0.012, 1.528, 0.157, 0, 0, -2.64], [0.022, 1.54, 0.15, 0, 0, -2.4], [0.032, 1.548, 0.141, 0, 0, -1.2]];
const SCULPT_MAN: number[][] = [[0, 1.516, 0.15, 0, 0, -4.8], [0, 1.504, 0.151, 0, 0, -7], [0, 1.495, 0.145, 0, 1.5, -6.5], [0.03, 1.5, 0.13, -4, 2.5, -5.2], [0.042, 1.501, 0.107, -5.5, 4.5, -3.5], [0.046, 1.512, 0.111, -4.5, 1.5, -2.5], [0.047, 1.503, 0.092, -3.5, 4.5, -2], [0.051, 1.543, 0.111, -1.5, 0, -1], [0.057, 1.515, 0.079, -0.5, 2.5, 0], [0.063, 1.544, 0.052, 2.5, 0, 0], [0.058, 1.525, 0.055, 2, 0.5, 0], [0.058, 1.566, 0.106, -2.5, 0, 0], [0.05, 1.581, 0.129, 0, 0, 0], [0.07, 1.579, 0.073, 0, 0, 0], [0, 1.47, 0.1, 0, 0, 0], [0.045, 1.48, 0.06, 0, 0, 0]];
const SCULPT_WOMAN: number[][] = [[0, 1.516, 0.15, 0, 0, -1.8], [0, 1.504, 0.151, 0, 0, -1], [0.03, 1.5, 0.13, -1.6, 0.5, -0.5], [0.046, 1.512, 0.111, -3.2, 0, 0], [0.051, 1.543, 0.111, -2.8, 0, 0], [0.058, 1.566, 0.106, -3.2, 0, 0], [0.05, 1.581, 0.129, -0.8, 0, 0], [0.058, 1.598, 0.112, -0.8, 0, 0]];
/** Names already on a file under public/models/players. */
export const TAKEN = ['hero-one', 'cast-one', 'face-cc0'];

const FORM: Record<string, Record<string, string>> = {
  '': { name: 'text', role: 'text', sex: 'text', build: 'text', height: 'number', age: 'number', skin: 'text', freckles: 'text', eyes: 'text', expression: 'text', warmth: 'text', roots: 'block', face: 'block', hair: 'block', beard: 'text', kit: 'block', note: 'text' },
  roots: { african: 'number', european: 'number', asian: 'number' },
  face: { shape: 'text', brows: 'text', brow_shape: 'text', ...Object.fromEntries(Object.keys(SLIDERS).map((k) => [k, 'number'])) },
  hair: { style: 'text', colour: 'text', fade: 'text', hairline: 'text' }, kit: { number: 'number', main: 'text', side: 'text', trim: 'text', shorts: 'text', fit: 'text' },
};

/** How many letters to change to get from a to b. */
function apart(a: string, b: string): number { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length]; }
function near(word: string, list: string[]): string | null { const w = word.toLowerCase().replace(/_/g, ' '); const s = list.map((x) => [apart(w, x.replace(/_/g, ' ')), x] as const).sort((x, y) => x[0] - y[0])[0]; return s && s[0] <= (s[1].length < 4 ? 1 : Math.max(2, Math.floor(s[1].length / 3))) ? s[1] : null; }
const said = (v: unknown): string => (typeof v === 'string' ? `"${v}"` : JSON.stringify(v));
const list = (a: string[]): string => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} or ${a[a.length - 1]}`);
const linear = (hex: string): Rgb => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return Number((c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4).toFixed(4)); }) as Rgb;
const light = (c: Rgb): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const contrast = (a: Rgb, b: Rgb): number => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const mix = (a: Rgb, b: Rgb, k: number): Rgb => a.map((x, i) => Number((x + (b[i] - x) * k).toFixed(4))) as Rgb;

/** Whose free photo skin gives the fine detail: the nearest in roots and age. Its colour is not used, only its pores and lines. */
function photoOf(man: boolean, age: number, roots: number[]): string {
  const k = roots.indexOf(Math.max(...roots)), when = age >= 38 ? 'middleage' : 'young', who = ['african', 'caucasian', 'asian'][k], shade = k === 0 ? 'darkskinned' : 'lightskinned';
  if (man && k === 0) return 'skins02/skins/mindfront_skin_male_african_middleage/skin_male_african_middleage.png';
  return `system/skins/${when}_${who}_${man ? 'male' : 'female'}/${when}_${shade}_${man ? 'male' : 'female'}_diffuse${k === 2 ? (when === 'young' ? 3 : 2) : ''}.png`;
}
/** Check a short spec. All mistakes at once, each with what would be right; `full` only when there are none. */
export function checkCharacter(text: string, taken: string[] = TAKEN): Checked {
  const errors: string[] = [], warnings: string[] = []; let s: Bag;
  try { s = JSON.parse(text) as Bag; } catch (e) {
    const m = /position (\d+)/.exec((e as Error).message), line = m ? text.slice(0, Number(m[1])).split('\n').length : 0;
    return { errors: [`The file is not finished JSON${line ? `: look at line ${line} and the line before it` : ''}. Usual causes: a missing comma between two lines, a comma after the last line of a block, or a missing quote mark.`], warnings, full: null };
  }
  if (typeof s !== 'object' || s === null || Array.isArray(s)) return { errors: ['The file must be one block in curly brackets: { "name": ..., "sex": ..., ... }. Copy specs/people/example.json and change it.'], warnings, full: null };
  const bag = (k: string): Bag => { const v = s[k]; return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Bag) : {}; };
  // names of fields, and what kind of thing each holds
  for (const [part, form] of Object.entries(FORM)) {
    const b = part ? bag(part) : s;
    if (part && s[part] !== undefined && b !== s[part]) errors.push(`"${part}" must be a block in curly brackets with ${list(Object.keys(form).slice(0, 4))} in it, not ${said(s[part])}.`);
    for (const [k, v] of Object.entries(b)) {
      const at = part ? `${part}.${k}` : k, kind = form[k];
      if (!kind) { const n = near(k, Object.keys(form)), other = Object.entries(FORM).find(([p, f]) => p !== part && k in f); errors.push(`There is no "${at}".${n ? ` Did you mean "${part ? `${part}.` : ''}${n}"?` : other ? ` "${k}" goes ${other[0] ? `inside "${other[0]}"` : 'at the top, outside the blocks'}.` : ` ${part ? `Inside "${part}"` : 'At the top'} you can use: ${Object.keys(form).join(', ')}.`}`); continue; }
      if (kind === 'number' && (typeof v !== 'number' || !Number.isFinite(v))) errors.push(`${at} must be a number without quote marks, not ${said(v)}.`);
      if (kind === 'text' && typeof v !== 'string') errors.push(`${at} must be a word in quote marks, not ${said(v)}.`);
    }
  }
  const word = <T extends string>(b: Bag, part: string, k: string, choices: T[], dflt: T | null): T => {
    const at = part ? `${part}.${k}` : k, v = b[k];
    if (v === undefined) { if (dflt === null) errors.push(`"${at}" is missing. Choose ${list(choices)}.`); return dflt ?? choices[0]; }
    if (typeof v !== 'string') return choices[0];
    if ((choices as string[]).includes(v)) return v as T;
    const n = near(v, choices); errors.push(`${at} is ${said(v)}, which is not one of the choices.${n ? ` Did you mean "${n}"?` : ''} Choose ${list(choices)}.`); return choices[0];
  };
  const num = (b: Bag, part: string, k: string, lo: number, hi: number, dflt: number): number => { const v = b[k]; if (typeof v !== 'number') return dflt; if (v < lo || v > hi) { errors.push(`${part ? `${part}.` : ''}${k} is ${v}. Keep it between ${lo} and ${hi}${lo < 0 ? ' (0 is average)' : ''}.`); return dflt; } return v; };

  const name = s.name; if (name === undefined) errors.push('"name" is missing. It becomes the file name: small letters and hyphens, like "river" or "river-two".');
  else if (typeof name === 'string' && !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name)) errors.push(`name is ${said(name)}. Use only small letters, numbers and single hyphens, starting with a letter, like "${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '') || 'river'}".`);
  else if (typeof name === 'string' && (name.length < 2 || name.length > 24)) errors.push(`name is ${name.length} letters long. Use 2 to 24.`);
  else if (typeof name === 'string' && taken.includes(name)) errors.push(`There is already a character called "${name}". Choose another name.`);
  const role = word(s, '', 'role', ROLES, 'player');
  const sex = word(s, '', 'sex', ['man', 'woman'], null), build = word(s, '', 'build', BUILDS, 'athletic'), skin = word(s, '', 'skin', Object.keys(SKINS), null), freck = word(s, '', 'freckles', Object.keys(FRECKLES), 'none');
  const age = num(s, '', 'age', 18, 60, 25), old = Math.max(0, age - 25) / 65;      // the free shapes go from 25 to 90
  const tall = num(s, '', 'height', 1.55, 2.15, 0); if (s.height !== undefined && role !== 'opponent') errors.push('height only works for an opponent: a player is as tall as the look someone gives them. Take the line out.');
  const eye = word(s, '', 'eyes', Object.keys(EYES), 'brown'), look = word(s, '', 'expression', Object.keys(EXPRESSIONS), 'calm'), warm = word(s, '', 'warmth', ['plain', 'warm'], 'plain') === 'warm', beard = word(s, '', 'beard', Object.keys(BEARDS), 'none');
  if (sex === 'woman' && beard !== 'none') errors.push('beard only works for a man: his face is the one the stubble is drawn for. Take the line out.');
  const r = bag('roots'), roots = ['african', 'european', 'asian'].map((k) => num(r, 'roots', k, 0, 100, 0)), sum = roots.reduce((a, x) => a + x, 0);
  if (s.roots === undefined) errors.push('"roots" is missing. It sets the bones of the face, in parts of a hundred: { "african": 60, "european": 30, "asian": 10 }.'); else if (Math.abs(sum - 100) > 0.5 && roots.every((x, i) => typeof r[['african', 'european', 'asian'][i]] !== 'string')) errors.push(`roots add up to ${sum}. They must add up to 100: ${sum < 100 ? `add ${100 - sum} more` : `take ${sum - 100} away`}.`);
  const f = bag('face'), shape = word(f, 'face', 'shape', Object.keys(SHAPES), 'oval'), brows = word(f, 'face', 'brows', Object.keys(BROWS), 'natural'), arch = word(f, 'face', 'brow_shape', Object.keys(BROW_SHAPES), sex === 'woman' ? 'arched' : 'full'), sl = Object.fromEntries(Object.keys(SLIDERS).map((k) => [k, num(f, 'face', k, -3, 3, 0)]));
  const h = bag('hair'), style = word(h, 'hair', 'style', STYLES, null), hc = word(h, 'hair', 'colour', Object.keys(HAIR_COLOURS), 'black'), fade = word(h, 'hair', 'fade', FADES, style === 'cornrows' ? 'none' : 'low'), hl = word(h, 'hair', 'hairline', Object.keys(HAIRLINES), 'natural');
  if (style === 'cornrows' && h.fade !== undefined && fade !== 'none') errors.push(`hair.fade is ${said(fade)}, but cornrows cover the sides. Take the line out, or choose curls, short curls or buzz.`);
  const k = bag('kit'), n = k.number; if (n === undefined) errors.push('"kit.number" is missing. Pick a whole number from 0 to 99.'); else if (typeof n === 'number' && (!Number.isInteger(n) || n < 0 || n > 99)) errors.push(`kit.number is ${n}. Pick a whole number from 0 to 99.`);
  const colour = (key: string, dflt: string | null): Rgb => {
    const v = k[key]; if (v === undefined) { if (dflt === null) errors.push(`"kit.${key}" is missing. Choose ${list(Object.keys(COLOURS))}, or a code like "#1f56b5".`); return linear(COLOURS[dflt ?? 'white']); }
    if (typeof v !== 'string') return linear(COLOURS.white); if (COLOURS[v]) return linear(COLOURS[v]); if (/^#[0-9a-fA-F]{6}$/.test(v)) return linear(v);
    const m = near(v, Object.keys(COLOURS)); errors.push(`kit.${key} is ${said(v)}.${m ? ` Did you mean "${m}"?` : ''} Choose ${list(Object.keys(COLOURS))}, or a code of # and six letters or digits, like "#1f56b5".`); return linear(COLOURS.white);
  };
  const main = colour('main', null), side = colour('side', 'black'), trim = colour('trim', 'white'), shorts = k.shorts === undefined ? main : colour('shorts', null), fit = word(k, 'kit', 'fit', Object.keys(FITS), 'regular');
  if (!errors.length && contrast(main, trim) < 2.2) errors.push(`The number would not be readable: kit.trim is too close to kit.main (${contrast(main, trim).toFixed(1)} to 1, it needs 2.2). Use a much lighter or much darker trim, like "white" or "black".`);
  if (!errors.length && contrast(side, trim) < 1.6 && contrast(side, main) < 1.3) warnings.push('The side panels are close to both the jersey and the trim, so the design will look plain. A darker kit.side usually helps.');
  if (['hazel', 'green', 'blue', 'grey'].includes(eye) && ['deep', 'dark'].includes(skin)) warnings.push(`${eye} eyes with ${skin} skin are rare. It builds fine; check that it is what you want.`);
  if (errors.length) return { errors, warnings, full: null };

  // ── the full spec: the finished man and woman, moved by the choices ──
  const man = sex === 'man', b = BUILDS.indexOf(build), tone = SKINS[skin], ink = HAIR_COLOURS[hc], up = HAIRLINES[hl], row = (x: number[]): number => x[b];
  const sexed = man ? 'male' : 'female', macro: Record<string, number> = man ? { 'macrodetails/universal-male-young-maxmuscle-averageweight': row([0.4, 0.68, 0.85, 0.5, 0.1]) } : { 'macrodetails/universal-female-young-averagemuscle-averageweight': 0.35, 'breast/female-young-averagemuscle-averageweight-mincup-averagefirmness': 0.4, 'macrodetails/universal-female-young-maxmuscle-averageweight': row([0.05, 0.18, 0.38, 0.2, 0.3]) };
  if (build === 'heavy') macro[`macrodetails/universal-${sexed}-young-maxmuscle-maxweight`] = man ? 0.35 : 0.28;
  if (build === 'big') macro[`macrodetails/universal-${sexed}-young-maxmuscle-maxweight`] = man ? 1.1 : 0.55;
  if (build === 'slim') macro[`macrodetails/universal-${sexed}-young-averagemuscle-minweight`] = 0.2;
  const m1 = row([0.55, 0.85, 0.95, 0.8, 0.65]), m2 = row([0.2, 0.35, 0.5, 0.35, 0.4]), fine = row([1, 1, 0.55, 0.6, 0.35]);      // fine: a woman stands on the same joints as a man, so her arms, neck and chest are drawn in, less when she is strong
  const body: Record<string, number> = man ? { 'arms/*-upperarm-shoulder-muscle-incr': m1, 'arms/*-upperarm-muscle-incr': m2, 'arms/*-lowerarm-muscle-incr': m2, 'legs/*-lowerleg-muscle-incr': 0.45, 'legs/*-upperleg-muscle-incr': 0.2, 'stomach/stomach-tone-incr': row([0.25, 0.4, 0.4, 0.1, 0.1]), 'torso/torso-muscle-dorsi-incr': row([0.2, 0.35, 0.45, 0.3, 0.3]), 'torso/torso-muscle-pectoral-incr': row([0.15, 0.25, 0.35, 0.25, 0.3]), 'torso/torso-vshape-incr': row([0.25, 0.35, 0.45, 0.1, 0.15]), 'neck/neck-scale-horiz-incr': row([0.3, 0.45, 0.55, 0.55, 0.85]), 'neck/neck-scale-depth-incr': row([0.25, 0.35, 0.4, 0.4, 0.65]) }
    : { 'arms/*-upperarm-scale-horiz-decr': 0.45 * fine, 'arms/*-upperarm-scale-depth-decr': 0.45 * fine, 'arms/*-lowerarm-scale-horiz-decr': 0.35 * fine, 'arms/*-lowerarm-scale-depth-decr': 0.35 * fine, 'arms/*-upperarm-shoulder-muscle-decr': 0.25 * fine, 'torso/torso-scale-horiz-decr': 0.25 * fine, 'torso/torso-vshape-decr': 0.2, 'hip/hip-scale-horiz-incr': 0.25, 'legs/*-lowerleg-muscle-incr': 0.3, 'legs/*-upperleg-muscle-incr': 0.2, 'stomach/stomach-tone-incr': row([0.2, 0.3, 0.35, 0.05, 0.1]), 'neck/neck-scale-horiz-decr': 0.35 * fine, 'neck/neck-scale-depth-decr': 0.3 * fine };
  if (build === 'big' && man) body['stomach/stomach-pregnant-incr'] = 0.12;
  const face: Record<string, number> = { 'head/head-fat-decr': build === 'heavy' || build === 'big' ? 0.05 : man ? 0.35 : 0.3, 'mouth/mouth-cupidsbow-incr': 0.4, 'eyes/*-eye-corner2-up': man ? 0.15 : 0.3, 'cheek/*-cheek-bones-incr': man ? 0.15 : 0.1,
    ...(man ? { 'head/head-square': 0.12, 'chin/chin-bones-incr': 0.5, 'chin/chin-width-incr': 0.2, 'chin/chin-prominent-incr': 0.2, 'eyes/*-eye-height2-decr': 0.18, 'neck/neck-scale-horiz-incr': 0.3, 'neck/neck-scale-depth-incr': 0.2 } : { 'chin/chin-width-decr': 0.3, 'chin/chin-triangle': 0.15, 'chin/chin-bones-decr': 0.25, 'nose/nose-hump-decr': 0.15, 'nose/nose-scale-vert-decr': 0.12, 'mouth/mouth-lowerlip-volume-incr': 0.2, 'mouth/mouth-upperlip-volume-incr': 0.15, 'ears/*-ear-scale-decr': 0.5, 'neck/neck-scale-horiz-decr': 0.2 }) };
  const add = (t: string, w: number): void => { face[t] = Number(((face[t] ?? 0) + w).toFixed(3)); };
  for (const [t, w] of Object.entries(SHAPES[shape])) add(t, w);
  for (const [q, v] of Object.entries(sl)) if (v) { const [lo, hi, most] = SLIDERS[q]; add(v < 0 ? lo : hi, (Math.abs(v) / 3) * most); if (q === 'lips') add(v < 0 ? 'mouth/mouth-upperlip-volume-decr' : 'mouth/mouth-upperlip-volume-incr', (Math.abs(v) / 3) * most * 0.7); }
  const line: number[][] = (man ? [[0, 1.667], [20, 1.669], [30, 1.667], [37, 1.655], [45, 1.64], [57, 1.63], [61, 1.612], [63, 1.592], [72, 1.59], [78, 1.592], [82, 1.59], [104, 1.59], [114, 1.576], [124, 1.556], [150, 1.54], [180, 1.536]]
    : [[0, 1.649], [18, 1.649], [32, 1.643], [42, 1.63], [54, 1.616], [60, 1.6], [63, 1.6], [70, 1.6], [76, 1.6], [82, 1.6], [104, 1.59], [114, 1.576], [126, 1.556], [150, 1.54], [180, 1.534]]).map(([a, y]) => [a, Number((a <= 45 ? y + up : y).toFixed(4))]);
  const top = { curls: 0.0175, 'short curls': 0.0105, buzz: 0.0045, cornrows: 0, none: 0 }[style] as number, fd = { none: [1.56, 1.62, 0.016], low: [1.585, 1.66, 0.034], high: [1.612, 1.705, 0.055] }[fade] as number[];
  const both = [5, 10, 15, 20, 25, 30, 35.2, 40.5, 45.9, 51.6, 57.6, 64.4, 72, 80.4, 89.4, 99.1, 108, 115.8, 123.1, 130.4, 137.7, 144.9, 152.2, 159.5, 166.5, 173].flatMap((x) => [x, -x]);
  const hair: Bag = { style: style === 'cornrows' ? 'braids' : style === 'none' ? 'none' : 'coils', ink: style === 'cornrows' && hc === 'black' ? [0.028, 0.0175, 0.012] : ink, line, fade: 0.013, fade_side: style === 'cornrows' ? 0.016 : fd[2], fade_from: fd[0], fade_to: fd[1], short: style === 'cornrows' ? 0 : Math.min(0.0012, top), long: top,
    ...(style === 'cornrows' ? { braids: { from: [0, ...both], tie: [0, 1.672, -0.06], bow: 0.1, radius: 0.0032, knot: 0.019, length: 0.235, band: main, hang: 0.0036 } } : {}) };
  const full_ = row([1, 1, 0.9, 0.5, 0.4]), sculpt = [...SCULPT_ALL, ...(man ? SCULPT_MAN : SCULPT_WOMAN)].map(([x, y, z, ...d]) => [x, y, z, ...d.map((v) => Number((v * full_).toFixed(2)))]);      // assumption: by eye
  const pale = Math.min(1, light(tone) / 0.42), full: Bag = {
    id: (name as string).replace(/-/g, '_'), ...(role === 'opponent' ? { role } : {}), ...(tall ? { height: tall } : {}), note: `Made from a short spec (docs/MAKE-A-CHARACTER.md). An invented adult, nobody's likeness.${typeof s.note === 'string' ? ` ${s.note}` : ''}`, sex: sexed,
    race: { african: roots[0] / 100, caucasian: roots[1] / 100, asian: roots[2] / 100 }, body: { size: man ? 1.0 : 1.02, head: build === 'big' ? 0.985 : man ? 0.955 : 0.945, ...(man ? {} : { head_big: 1.13 }), ...(old ? { old: Number(old.toFixed(3)) } : {}), macro, shape: body }, face,
    skin: { photo: photoOf(man, age, roots), tone, lips: warm ? [0.47, 0.125, 0.1] : mix([tone[0] * 0.94, tone[1] * 0.72, tone[2] * 0.95], [0.56, 0.2, 0.17], pale * 0.85), palm: mix(tone, [0.62, 0.41, 0.31], 0.5), nail: mix(tone, [0.66, 0.44, 0.37], 0.6), ...(man ? (old ? { folds: Number((1 + old * 1.8).toFixed(2)) } : {}) : { folds: Number((0.25 + old * 1.6).toFixed(2)) }), melanin: 1, blood: Number((1.12 + 0.2 * pale).toFixed(2)), detail: man ? 0.85 : 0.7, lines: Number(((man ? 0.55 : 0.15) + old * 2.6).toFixed(2)), veins: man ? 0.6 : 0.2, relief: man ? 1 : 0.55, freckles: FRECKLES[freck] },
    hair, brow: warm ? Number((BROWS[brows] * 1.3).toFixed(2)) : BROWS[brows], brow_style: BROW_SHAPES[arch], ...(arch === 'full' ? {} : { brow_fit: 'surface', ...(man || arch === 'soft' ? {} : { brow_level: 0.0036 }) }), kit: { number: n, main, panel: side, trim, ...(shorts === main ? {} : { shorts }), loose: { jersey: FITS[fit] } }, open_eyes: man ? 0.03 : -0.06, rest: man ? EXPRESSIONS[look] : { ...EXPRESSIONS[look], mouthPressLeft: 0.12, mouthPressRight: 0.12, mouthSmileLeft: Number(((EXPRESSIONS[look].mouthSmileLeft ?? 0) + 0.18).toFixed(2)), mouthSmileRight: Number(((EXPRESSIONS[look].mouthSmileRight ?? 0) + 0.18).toFixed(2)), ...(arch === 'arched' ? { browInnerUp: Number(((EXPRESSIONS[look].browInnerUp ?? 0) + 0.2).toFixed(2)) } : { browInnerUp: 0 }) },      // (a woman's mouth on this head turns down at rest without it)
    cheek: build === 'heavy' || build === 'big' ? 12 : 24, split: man ? [0.0085, 0.0085] : [0.0102, 0.016], ...(man ? {} : { body_split: 0.0132 }), sculpt, phone: man ? { under: [1500, 0.45, 0.16] } : { skin: 0.628, scalp: 0.3 },
    ...(EYES[eye] ? { iris: EYES[eye] } : {}), ...(BEARDS[beard] ? { beard: { line: [[62, 1.58], [56, 1.556], [46, 1.541], [34, 1.531], [23, 1.528], [17, 1.545], [13, 1.555], [-90, 1.557], [-90, 1.47], [20, 1.47], [45, 1.484], [60, 1.507], [71, 1.545], [70, 1.58]], density: BEARDS[beard], length: 0.0024 } } : {}),
  };
  return { errors, warnings, full };
}

/** What to print for a checked file. */
export function report(file: string, c: Checked): string {
  const n = c.errors.length;
  return [n ? `${file}: ${n === 1 ? '1 thing' : `${n} things`} to fix.` : `${file}: ready to build.`, ...c.errors.map((e, i) => `  ${i + 1}. ${e}`), ...c.warnings.map((w) => `  Note: ${w}`)].join('\n');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2]; if (!file || !fs.existsSync(file)) { console.error(file ? `There is no file ${file}.` : 'Say which file to check: npx tsx scripts/avatar/hero-one/character.ts scripts/avatar/hero-one/specs/people/example.json'); process.exit(2); }
  const c = checkCharacter(fs.readFileSync(file, 'utf8')); console.log(report(file, c)); process.exit(c.errors.length ? 1 : 0);
}
