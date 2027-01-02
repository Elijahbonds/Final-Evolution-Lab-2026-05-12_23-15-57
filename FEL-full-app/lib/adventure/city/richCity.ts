/**
 * THE RICH CITY, FIRST PART (lane/rich-city, 2026-12-31; the owner, on the rich court at Venice: "Yes, whole game", and for
 * its sky "Day, then pink"). One part of the city so far: Crossroads Court, where a player arrives, and the street out of it
 * to the market. The ground and the light first, then what stands on them.
 *
 *   richCity.ts        this file: the switch, the light by the hour, and the door (the rest is fetched only when it is on)
 *   richCityPlan.ts    where everything stands and what throws shade on what (pure, no scene)
 *   richCityShade.ts   the shaders: the ground, the walls, the sky, the plants and furniture
 *   richCityView.ts    what is drawn
 *
 * It draws INSTEAD of today's: the ground replaces the flat patches (taken out of the far mesh), the street set's lamps
 * stand on the very spots of today's (which are solid, and stay so), and the dressing kit leaves Crossroads Court alone.
 * No solid is added, moved or taken: climbing, wall-running and the grapple meet exactly what they met.
 *
 * Knob art.richCity: ships 1 (the owner saw the pictures, 2026-12-31: "Yes, turn it on"). 0 = the city exactly as before, and nothing is fetched.
 */
import type { Scene, TransformNode } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import type { LightRigHandle } from '@/lib/babylon/scene/LightRig';
import { IDENTITY, type Look, type Sky } from '@/lib/envWeather/plan';
import type { CityView } from './cityView';

/** art.richCity: 1 = Crossroads Court and its street in the rich look, and the city's light by the hour; 0 = as before. */
export const ART_RICH_CITY = 1;
export const richCityOn = (): boolean => feel('art.richCity', ART_RICH_CITY) >= 0.5;

// ── the light by the hour ─────────────────────────────────────────────────────────────────────────────────────────────

/** The city's light at one hour. Colours are screen hex; the sun never moves (the shade on the ground is drawn once). */
export interface RichHour {
  h: number;
  /** The sun (by night: the moon) and the sky's light from above, the ground's from below. */
  sun: string; sunI: number; sky: string; ground: string; hemi: number;
  /** The air: its colour and how thick it is. */
  haze: string; fog: number;
  /** The sky overhead, and over the roofs. */
  tint: string; low: string;
  /** The light a wall gets from everywhere (the city's walls are not physically lit). */
  fill: string;
  /** Lamps and windows, stars: 0..1. */
  lamps: number; stars: number;
  /** The share of the picture of the place in shiny things. */
  env: number;
}
/** New look numbers (nobody has signed them off). Day: clear and blue. Evening: gold, then pink. Night: blue, the lamps up. [TUNE] */
export const RICH_HOURS: readonly RichHour[] = Object.freeze([
  { h: 0, sun: '#b4c2f0', sunI: 1.1, sky: '#5a6c9c', ground: '#34364a', hemi: 0.5, haze: '#2a3a5c', fog: 0.0022, tint: '#0b1636', low: '#22335f', fill: '#626c8c', lamps: 1, stars: 1, env: 0.3 },
  { h: 5, sun: '#b4c2f0', sunI: 1.1, sky: '#5a6c9c', ground: '#34364a', hemi: 0.5, haze: '#2a3a5c', fog: 0.0022, tint: '#0b1636', low: '#22335f', fill: '#626c8c', lamps: 1, stars: 1, env: 0.3 },
  { h: 6.6, sun: '#ffbf9a', sunI: 3.2, sky: '#a9b2de', ground: '#7c675f', hemi: 0.42, haze: '#eac4b4', fog: 0.003, tint: '#5f8fcf', low: '#f2c0ae', fill: '#6b6a86', lamps: 0.25, stars: 0, env: 0.6 },
  { h: 9, sun: '#ffe6c4', sunI: 5.2, sky: '#b4cdf2', ground: '#8a7763', hemi: 0.46, haze: '#c4def0', fog: 0.0016, tint: '#2467bf', low: '#8fc6f2', fill: '#7a859a', lamps: 0, stars: 0, env: 0.85 },
  { h: 15, sun: '#ffeacb', sunI: 5.6, sky: '#b4cdf2', ground: '#8a7763', hemi: 0.46, haze: '#c4def0', fog: 0.0015, tint: '#2467bf', low: '#8fc6f2', fill: '#7a859a', lamps: 0, stars: 0, env: 0.85 },
  { h: 17, sun: '#ffd8a8', sunI: 5.8, sky: '#b6bfe6', ground: '#8a6a55', hemi: 0.42, haze: '#f2d2a6', fog: 0.0021, tint: '#4d86c8', low: '#f6d3a0', fill: '#77738c', lamps: 0.1, stars: 0, env: 0.75 },
  { h: 18.6, sun: '#ffd6ac', sunI: 4.4, sky: '#c0b2d2', ground: '#80706c', hemi: 0.42, haze: '#f0a996', fog: 0.0025, tint: '#7a6fb8', low: '#ff9f8e', fill: '#80748e', lamps: 0.6, stars: 0, env: 0.6 },
  { h: 19.8, sun: '#f0a898', sunI: 2, sky: '#8c80b4', ground: '#4a3a56', hemi: 0.4, haze: '#8d6286', fog: 0.0026, tint: '#38306e', low: '#c4627f', fill: '#6a5f94', lamps: 1, stars: 0.15, env: 0.4 },
  { h: 21.2, sun: '#b4c2f0', sunI: 1.1, sky: '#5a6c9c', ground: '#34364a', hemi: 0.5, haze: '#2a3a5c', fog: 0.0022, tint: '#0b1636', low: '#22335f', fill: '#626c8c', lamps: 1, stars: 1, env: 0.3 },
  { h: 24, sun: '#b4c2f0', sunI: 1.1, sky: '#5a6c9c', ground: '#34364a', hemi: 0.5, haze: '#2a3a5c', fog: 0.0022, tint: '#0b1636', low: '#22335f', fill: '#626c8c', lamps: 1, stars: 1, env: 0.3 },
]);

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export function mixHex(a: string, b: string, t: number): string {
  let out = '#'; for (let i = 1; i < 7; i += 2) out += Math.round(mix(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), t)).toString(16).padStart(2, '0'); return out;
}
/** Pure: the light at an hour, eased between the keys. */
export function richLightAt(hour: number): RichHour {
  const h = ((hour % 24) + 24) % 24, i = Math.max(1, RICH_HOURS.findIndex((k) => k.h > h)), a = RICH_HOURS[i - 1], b = RICH_HOURS[i], t = (h - a.h) / (b.h - a.h), out: Record<string, number | string> = {};
  for (const k of Object.keys(a) as Array<keyof RichHour>) out[k] = typeof a[k] === 'string' ? mixHex(a[k] as string, b[k] as string, t) : mix(a[k] as number, b[k] as number, t);
  out.h = h; return out as unknown as RichHour;
}
/** What the weather's look is laid over while the rich light is on: the hour is in the light itself, so only the mirror dims here. */
export function richLookUnder(hour: number, _sky: Pick<Sky, 'cover'>): Look { return { ...IDENTITY, envK: richLightAt(hour).env }; }

// ── the door ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface RichCityOpts {
  tier: string; lights: LightRigHandle | null | undefined; view: CityView;
  /** The city's hour now (null: the clock is off, and it is mid afternoon). */
  hour: () => number | null;
  /** The weather now. */
  sky: () => Sky | null;
  /** The player. */
  at: () => { x: number; y: number; z: number };
}
export interface RichCityLater { ready: Promise<boolean>; stats(): Record<string, number> | null; dispose(): void }

/** Null with the switch at 0. Else the rich city's code is fetched, and it stands when it has come; until then, and if it never comes, today's city. */
export function mountRichCityLater(scene: Scene, parent: TransformNode, o: RichCityOpts): RichCityLater | null {
  if (!richCityOn()) return null;
  let up: { stats(): Record<string, number>; dispose(): void } | null = null, gone = false;
  const ready = import('./richCityView').then((m) => { if (!gone && !scene.isDisposed) up = m.mountRichCity(scene, parent, o); return !!up; })
    .catch((e: unknown) => { console.warn('[FEL-RICH] the rich city did not come:', e); return false; });
  return { ready, stats: () => up?.stats() ?? null, dispose() { gone = true; up?.dispose(); up = null; } };
}
