// skinLight — ui.skinLight: the light let through a skin goes with that skin (lane/skin-true, 2026-12-29).
//
// The engine adds the light that comes through a body (ears, fingers, a face with the sun behind it) without asking the skin's colour: the same red on every one. On the
// deepest swatch it was more than the skin itself: lightness 41 on the daylight court, 15 without it, 10 for a plain card of the same colour (scripts/probes/skin-true).
//   1 (A) = it takes the skin's own colour, as on the finished bodies (skinThrough.ts)
//   2 (B) = the starting skin and every lighter one keep it as it is; a deeper one gets as much less of it as it is deeper
// Today's builder bodies only; the Physics Arena and Karate Endless keep today's; the Dunk Contest and the Dunk Duel follow (the owner, 2026-12-30).
import { Color3, type PBRMaterial } from '@babylonjs/core';
import { feel } from '../../feel-panel/feel';
import { looksLocked } from './cleanRiggingSwitch';
import { lightThroughSkin } from './skinThrough';

export const SKIN_LIGHT = 1;   // 0 -> 1: the owner, 2026-12-30, "Yes to your picks" (way A)
export function skinLightWay(scene: { metadata?: unknown }): 0 | 1 | 2 {
  let v = SKIN_LIGHT; try { v = feel('ui.skinLight', SKIN_LIGHT); } catch { /* the default */ }
  return looksLocked(scene) ? 0 : v >= 1.5 ? 2 : v >= 0.5 ? 1 : 0;
}
/** The engine's tint for that light on every skin (skinShading.ts). */
export const THROUGH_TINT: readonly [number, number, number] = [0.82, 0.36, 0.28];
/** B begins below the skin every account starts with. */
export const KEPT_FROM = '#C68642';
/** Pure: how much of that light a tone keeps (both screen colours), red, green and blue apart. */
export function keptLight(tone: Color3): [number, number, number] {
  const a = tone.toLinearSpace(true), b = Color3.FromHexString(KEPT_FROM).toLinearSpace(true); return [Math.min(1, a.r / b.r), Math.min(1, a.g / b.g), Math.min(1, a.b / b.b)];
}
export function applySkinLight(mat: PBRMaterial, tone: Color3, scene: { metadata?: unknown }): void {
  const way = skinLightWay(scene); if (way === 1) lightThroughSkin(mat);
  const k = way === 2 ? keptLight(tone) : null; mat.subSurface.translucencyColor = k ? new Color3(THROUGH_TINT[0] * k[0], THROUGH_TINT[1] * k[1], THROUGH_TINT[2] * k[2]) : null;   // null: the tint itself
}
