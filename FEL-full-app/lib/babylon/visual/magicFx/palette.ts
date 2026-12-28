/**
 * ONE HUE AN ELEMENT (lane/magic-fx), in three steps: `core` the hot heart, `main` the colour you name it by, `deep` its shade, which is what reads against a
 * bright beach. Foes' magic is none of these: a black heart inside crimson thorns with a pale edge, so it is known by its shape and by light against dark as
 * well as by its colour (magicFx.test.ts holds the distance for full, red-weak and green-weak sight).
 */
import type { Element } from '@/lib/babylon/adventure/contracts';
import type { RGB } from './batch';

export const rgb = (hex: string): RGB => { const n = parseInt(hex.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
export interface Look { readonly core: RGB; readonly main: RGB; readonly deep: RGB }
const look = (core: string, main: string, deep: string): Look => ({ core: rgb(core), main: rgb(main), deep: rgb(deep) });

export const LOOK: Readonly<Record<Element, Look>> = {
  fire: look('#fff0b8', '#ff6a14', '#a81c08'), water: look('#e4fbff', '#1f8cff', '#0a3796'), earth: look('#ffe0a0', '#b8783a', '#54351c'), wind: look('#f2fff6', '#4fdc9a', '#157052'),
  lightning: look('#fffde0', '#ffe01a', '#a86f00'), ice: look('#ffffff', '#86e6ff', '#2f8fd0'), light: look('#ffffff', '#ffeaa6', '#e0a83a'), shadow: look('#d9b8ff', '#8433f5', '#190a30'),
};
/** Mind magic: a calm lavender, always thin rings and lines. */
export const MIND: Look = look('#f6f0ff', '#b9a2ff', '#5a45b8');
/** What foes throw and swing. */
export const FOE: Look = look('#ffe6ec', '#ff2450', '#17030a');
/** A strike without an element: warm gold; a defence: cold steel; a dodge: clear cyan. */
export const BLOW: Look = look('#fffbe8', '#ffb52e', '#a34a08'), GUARD: Look = look('#ffffff', '#7fb4e8', '#27507e'), SLIP: Look = look('#f0feff', '#46d8f0', '#0f6f8a'), STAR: Look = look('#fffbea', '#ffcf4a', '#b06a12');

const tinted = new Map<string, Look>();
/** A look made from one colour (a fighter's own, a super's): its light heart and its shade. The same record each time. */
export function lookOf(hex: string): Look { let l = tinted.get(hex); if (!l) { const c = rgb(hex), m = (k: number, t: number): RGB => [c[0] + (t - c[0]) * k, c[1] + (t - c[1]) * k, c[2] + (t - c[2]) * k]; l = { core: m(0.82, 1), main: c, deep: m(0.62, 0) }; tinted.set(hex, l); } return l; }
