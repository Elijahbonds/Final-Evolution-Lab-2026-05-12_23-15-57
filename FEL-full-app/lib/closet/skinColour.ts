// skinColour — the colour a body wears for a picked skin tone (lane/skin-true, 2026-12-29). Pure, and without Babylon: the Closet's own page asks it too, so that a swatch
// shows what the court gives. The switch and the rest: lib/babylon/core/skinTrue.ts.
import { feel } from '../feel-panel/feel';

export const SKIN_TRUE = 1;   // 0 -> 1: the owner, 2026-12-30, "Yes to your picks"
export function skinTrueAsked(): boolean { try { return feel('ui.skinTrue', SKIN_TRUE) >= 0.5; } catch { return SKIN_TRUE >= 0.5; } }
/** A screen colour's channel as light, and back. */
export const light = (v: number): number => (v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92);
export const screen = (v: number): number => (v > 0.0031308 ? 1.055 * v ** (1 / 2.4) - 0.055 : v * 12.92);

/** The four deepest swatches are flat pictures of a tone, darker than the skin of any person (#241509 gives back 0.9 percent of the light): worn exactly, on a court, eyes, brows and
 *  mouth went into one black shape. Under SKIN_DEEP_FROM (#5A351A is a little under it) a skin goes only this share of the way down: 28, 26, 24 and 22 of lightness for 26, 19, 14 and 8,
 *  still the deepest four, still in order. The owner chose this lighter one of three (0.7, 0.5, 0.3) on 2026-12-30. */
export const SKIN_DEEP_FROM = 0.06, SKIN_DEEP_KEEP = 0.3;
/** Pure: a tone as deep as a body may wear it (linear light in and out): the tone itself, but for the deep end above. */
export function skinDeep(tone: readonly [number, number, number], keep = SKIN_DEEP_KEEP): [number, number, number] {
  const l = 0.2126 * tone[0] + 0.7152 * tone[1] + 0.0722 * tone[2], k = l < SKIN_DEEP_FROM ? (Math.max(l, 1e-3) / SKIN_DEEP_FROM) ** (keep - 1) : 1; return [tone[0] * k, tone[1] * k, tone[2] * k];
}

/** ui.skinSoft: NATURAL BROWN, NOT ORANGE PAINT (the owner, 2026-12-30: "tone down the orange"). A swatch is a flat patch and a stronger colour than the skin of anyone; under a low sun
 *  or a lamp the middle tones read as paint. On the body (never on the swatch) colour strength over SOFT_FROM keeps only part of what it is over. The lightness does not move, so the order of
 *  the tones and how light each one is stay as they were. 0 = the swatch's own colour. */
export const SKIN_SOFT = 1;
/** assumption, by eye on scripts/probes/skin-true's sheets: colour strength as CIELAB counts it. #C68642: 49 to 21; under the evening light it is then seen at about 32, a brown.
 *  The hue stays the swatch's: that light turns every tone some 10 to 15 degrees toward red by itself, and paint turned toward red as well came out salmon. */
export const SOFT_FROM = 16, SOFT_OFF = 0.85;
/** assumption, by eye: a finished body's painter lays the tone on evenly, without the reds a photograph has of its own, and at full strength it came out ashen in a gray light. */
export const SOFT_FINISHED = 0.6;
export const softness = (): number => { try { return Math.min(1.4, Math.max(0, feel('ui.skinSoft', SKIN_SOFT))); } catch { return SKIN_SOFT; } };
const M = [[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]], WP = [0.9505, 1, 1.089];
const cube = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116), uncube = (f: number): number => (f > 0.206893 ? f ** 3 : (f - 16 / 116) / 7.787);
/** Pure (linear light in and out): a skin's colour, softer. Blue, green and other colours nobody has are left alone. */
export function skinSofter(c: readonly [number, number, number], by = 1): [number, number, number] {
  const [x, y, z] = M.map((r, i) => cube((r[0] * c[0] + r[1] * c[1] + r[2] * c[2]) / WP[i])), a = 500 * (x - y), b = 200 * (y - z), s = Math.hypot(a, b), h = Math.atan2(b, a) * 180 / Math.PI;
  const real = Math.min(1, Math.max(0, (h - 30) / 12)) * Math.min(1, Math.max(0, (92 - h) / 12)) * Math.min(1, Math.max(0, (80 - s) / 20));   // 1 for the skin of a person, 0 for a fantasy
  if (by <= 0 || real <= 0 || s < 1) return [c[0], c[1], c[2]];
  const k = (s - Math.max(0, s - SOFT_FROM) * Math.min(1, SOFT_OFF * by) * real) / s;
  const X = uncube(y + a * k / 500) * WP[0], Y = uncube(y), Z = uncube(y - b * k / 200) * WP[2];
  return [Math.max(0, 3.2406 * X - 1.5372 * Y - 0.4986 * Z), Math.max(0, -0.9689 * X + 1.8758 * Y + 0.0415 * Z), Math.max(0, 0.0557 * X - 0.204 * Y + 1.057 * Z)];
}
/** The colour a body wears for a tone (linear light in and out). */
export const skinOwn = (tone: readonly [number, number, number], soft = softness()): [number, number, number] => skinSofter(skinDeep(tone), soft);
/** The same for a finished body (heroOneDress.ts). */
export const skinOwnFinished = (tone: readonly [number, number, number]): [number, number, number] => skinOwn(tone, softness() * SOFT_FINISHED);
/** The same from a screen colour. */
export const skinOwnOf = (tone: { r: number; g: number; b: number }): [number, number, number] => skinOwn([light(tone.r), light(tone.g), light(tone.b)]);

/** What a tone's swatch shows (the tone it stands for, and what is saved, stay the picked one): with ui.skinTrue on, as deep as the body wears it. ui.skinSoft is not in it: the swatches stay as they are (the owner). */
export function skinShown(hex: string): string {
  if (!skinTrueAsked() || !/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), o = skinDeep([light(c[0]), light(c[1]), light(c[2])]);
  return `#${o.map((v) => Math.round(Math.min(1, screen(v)) * 255).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}
