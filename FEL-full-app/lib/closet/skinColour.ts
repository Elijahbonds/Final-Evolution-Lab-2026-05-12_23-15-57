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
/** Pure: the colour a body wears for a tone (linear light in and out): the tone itself, but for the deep end above. */
export function skinOwn(tone: readonly [number, number, number], keep = SKIN_DEEP_KEEP): [number, number, number] {
  const l = 0.2126 * tone[0] + 0.7152 * tone[1] + 0.0722 * tone[2], k = l < SKIN_DEEP_FROM ? (Math.max(l, 1e-3) / SKIN_DEEP_FROM) ** (keep - 1) : 1; return [tone[0] * k, tone[1] * k, tone[2] * k];
}
/** The same from a screen colour. */
export const skinOwnOf = (tone: { r: number; g: number; b: number }): [number, number, number] => skinOwn([light(tone.r), light(tone.g), light(tone.b)]);

/** What a tone's swatch shows (the tone it stands for, and what is saved, stay the picked one): with ui.skinTrue on, the colour the body wears. */
export function skinShown(hex: string): string {
  if (!skinTrueAsked() || !/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), o = skinOwnOf({ r: c[0], g: c[1], b: c[2] });
  return `#${o.map((v) => Math.round(Math.min(1, screen(v)) * 255).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}
