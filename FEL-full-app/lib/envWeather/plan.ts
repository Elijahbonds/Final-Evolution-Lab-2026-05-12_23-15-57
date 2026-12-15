/**
 * ENV · WEATHER — the plan (lane/env-weather, 2026-12-15; owner queue 2026-12-07 item 4: "time of day and weather per world
 * (clear / overcast / rain; the storm you play through in story where it's scripted), wet-ground shading, rain particles within phone
 * budgets, and ambient sound beds per area (waves, birds, wind, distant crowd) … Respect existing audio settings and mute").
 * PURE: no Babylon, no audio. ./mount.ts draws it; ./beds.ts sounds it.
 *
 * THE WORLDS: the Venice hub (`venice_hub`), Stonerise / World 1 in the story (`adventure`, weighted by the camera's z the way the
 * Stonerise art blends: the hub keeps its own air) and the Sanctuary (`sanctuary`). Every knob's 0 is today: with all of them at 0
 * nothing is mounted, nothing read, nothing written.
 *
 * WHAT IT MAY WRITE (fields nobody else writes every frame, or that the world art writes and this multiplies after it):
 *   the sun's and the sky light's INTENSITY (never their colour or direction: env-restore owns the light's colours, the phone's cached
 *   shadow map stays baked, and env-bake's light map — the sky's occlusion — does not depend on the sun), the colour grade's GLOBAL
 *   hue / density / exposure and MIDTONES saturation (env-restore owns the global saturation and the highlights and shadows), the fog's
 *   DENSITY where a world has fog (not its colour), the scene's image-based light (a tint over env-bake's area pictures, never a swap),
 *   the ground materials' roughness and albedo while wet, and the sky domes' brightness. Its own: one rain sheet a layer (no particle).
 * Time of day is a TINT (the brief: "tint or blend, or keep the bake for the default time"): the sun keeps its direction.
 */

// ── the knobs (lib/feel-panel/knobs.ts, group "Env · weather"; each 0 = today) ─────────────────────────────────────────────────────
/** env.weatherWorld1 / env.weatherVenice / env.weatherSanctuary: 0 clear (today) · 1 overcast · 2 rain · 3 storm · 4 changing. */
export const ENV_WEATHER_WORLD1 = 0;
export const ENV_WEATHER_VENICE = 0;
export const ENV_WEATHER_SANCTUARY = 0;
/** env.timeOfDay: 0 each world's own hour (today) · 1 morning · 2 golden hour · 3 dusk. A tint; the sun keeps its direction. */
export const ENV_TIME_OF_DAY = 0;
/**
 * env.rainFx: the rain itself (a sheet of streaks round the camera, no particle) — 0 none · 1 desktop and TV · 2 phones too.
 * Ships 1: measured on the venice_hub phone row with a storm, the sheet's one draw made the sideways worst frame 68 against the row's
 * 67 (shipped 67). Phones still get the wet ground, the sky and the sound.
 */
export const ENV_RAIN_FX = 1;
/** env.wetGround: wet-ground shading while it rains and after — 0 none · 1 desktop and TV (with puddles) · 2 phones too (no puddles). */
export const ENV_WET_GROUND = 2;
/** env.ambientBeds: the places' sound beds (waves, birds, wind, a distant crowd, a brook; rain and thunder when it rains) — 0 / 1. */
export const ENV_AMBIENT_BEDS = 0;
/** env.storyStorm: after Chapter 1 (whose last line says a storm is gathering at the next gate), the storm gathers round the
 *  Stormside Courts gate in the story's hub — 0 / 1. */
export const ENV_STORY_STORM = 0;

export type WeatherWorld = 'venice' | 'stonerise' | 'sanctuary';
export const WEATHER_WORLDS: readonly WeatherWorld[] = ['venice', 'stonerise', 'sanctuary'];
/** The mode that shows each world (scene.metadata.felModeId). The city (makeHubMode with an extension) is not Venice. */
export const WORLD_MODE: Readonly<Record<WeatherWorld, string>> = Object.freeze({ venice: 'venice_hub', stonerise: 'adventure', sanctuary: 'sanctuary' });
export const worldForMode = (modeId: string | null | undefined): WeatherWorld | null =>
  (WEATHER_WORLDS.find((w) => WORLD_MODE[w] === modeId) ?? null);
export const WEATHER_KNOB: Readonly<Record<WeatherWorld, { id: string; def: number }>> = Object.freeze({
  venice: { id: 'env.weatherVenice', def: ENV_WEATHER_VENICE },
  stonerise: { id: 'env.weatherWorld1', def: ENV_WEATHER_WORLD1 },
  sanctuary: { id: 'env.weatherSanctuary', def: ENV_WEATHER_SANCTUARY },
});

/** A tier switch (0 none, 1 desktop and TV, 2 phones too) reaching this tier. */
export const reaches = (v: number, phone: boolean): boolean => v >= 1.5 || (v >= 0.5 && !phone);

// ── the weather ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type WeatherPick = 'clear' | 'overcast' | 'rain' | 'storm' | 'changing';
export const WEATHER_PICKS: readonly WeatherPick[] = ['clear', 'overcast', 'rain', 'storm', 'changing'];
export const pickOf = (v: number): WeatherPick => WEATHER_PICKS[Math.max(0, Math.min(4, Math.round(Number.isFinite(v) ? v : 0)))];

/** The sky at one moment: cloud cover, rain, storm (each 0..1). */
export interface Sky { cover: number; rain: number; storm: number }
export const CLEAR: Sky = Object.freeze({ cover: 0, rain: 0, storm: 0 });
/** [look] The fixed picks. `assumption:` "rain" is a steady medium rain; "storm" is heavy rain and far thunder. */
export const SKIES: Readonly<Record<Exclude<WeatherPick, 'changing'>, Sky>> = Object.freeze({
  clear: CLEAR,
  overcast: Object.freeze({ cover: 1, rain: 0, storm: 0 }),
  rain: Object.freeze({ cover: 1, rain: 0.6, storm: 0 }),
  storm: Object.freeze({ cover: 1, rain: 1, storm: 1 }),
});

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const smooth = (t: number): number => { const c = clamp01(t); return c * c * (3 - 2 * c); };
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const lerpSky = (a: Sky, b: Sky, t: number): Sky => ({ cover: lerp(a.cover, b.cover, t), rain: lerp(a.rain, b.rain, t), storm: lerp(a.storm, b.storm, t) });

/**
 * "Changing": a slow day of weather on the wall clock (so it carries across loads and every player sees the same sky in a world), a
 * period of CYCLE_SEC, each world offset so they differ. Stops: clear, clouds coming, rain, clearing; the turns ease over TURN_SEC.
 * [look] `assumption:` a 12-minute cycle, mostly fair: 5 min clear, 2 overcast, 3 rain, 2 clearing.
 */
export const CYCLE_SEC = 720;
export const TURN_SEC = 40;
export const CYCLE: ReadonlyArray<{ until: number; sky: Sky }> = Object.freeze([
  { until: 300, sky: CLEAR },
  { until: 420, sky: SKIES.overcast },
  { until: 600, sky: SKIES.rain },
  { until: 720, sky: SKIES.overcast },
]);
export const CYCLE_OFFSET: Readonly<Record<WeatherWorld, number>> = Object.freeze({ venice: 0, stonerise: 240, sanctuary: 480 });

/** Pure: the changing sky at `sec` (wall-clock seconds) in a world. Continuous: each stop eases into the next over TURN_SEC. */
export function cycleSky(sec: number, world: WeatherWorld): Sky {
  const t = (((sec + CYCLE_OFFSET[world]) % CYCLE_SEC) + CYCLE_SEC) % CYCLE_SEC;
  let i = CYCLE.findIndex((s) => t < s.until);
  if (i < 0) i = CYCLE.length - 1;
  const here = CYCLE[i], next = CYCLE[(i + 1) % CYCLE.length];
  const into = here.until - t;   // seconds until the next stop
  return into < TURN_SEC ? lerpSky(here.sky, next.sky, smooth(1 - into / TURN_SEC)) : { ...here.sky };
}

/** Pure: a pick's sky now. */
export function skyFor(pick: WeatherPick, world: WeatherWorld, wallSec: number): Sky {
  return pick === 'changing' ? cycleSky(wallSec, world) : { ...SKIES[pick] };
}

// ── time of day (a tint over each world's own light) ─────────────────────────────────────────────────────────────────────────────
export type TimeOfDay = 'own' | 'morning' | 'golden' | 'dusk';
export const TIMES: readonly TimeOfDay[] = ['own', 'morning', 'golden', 'dusk'];
export const timeOf = (v: number): TimeOfDay => TIMES[Math.max(0, Math.min(3, Math.round(Number.isFinite(v) ? v : 0)))];

/** What the light does, as factors over today's: the sun's and the sky light's intensity, the image-based light, the grade (ColorCurves
 *  global hue in degrees and density 0..100, global exposure −100..100, midtones saturation −100..100), the fog's density and the
 *  sky domes' brightness. `IDENTITY` is today. */
export interface Look {
  sunK: number; hemiK: number; envK: number;
  hue: number; density: number; exposure: number; midSat: number;
  fogK: number; skyK: number; skyGrey: number;
}
export const IDENTITY: Look = Object.freeze({ sunK: 1, hemiK: 1, envK: 1, hue: 0, density: 0, exposure: 0, midSat: 0, fogK: 1, skyK: 1, skyGrey: 0 });

/** [look] `assumption:` each a first cut for the owner's eye. The sun never moves; dusk dims it and cools the frame (a blue hour). */
export const TIME_LOOK: Readonly<Record<TimeOfDay, Look>> = Object.freeze({
  own: IDENTITY,
  morning: Object.freeze({ sunK: 0.88, hemiK: 0.96, envK: 0.95, hue: 205, density: 8, exposure: 2, midSat: -4, fogK: 1.25, skyK: 1, skyGrey: 0 }),
  golden: Object.freeze({ sunK: 0.92, hemiK: 0.82, envK: 0.85, hue: 32, density: 20, exposure: -4, midSat: 8, fogK: 1.1, skyK: 0.95, skyGrey: 0 }),
  dusk: Object.freeze({ sunK: 0.32, hemiK: 0.55, envK: 0.5, hue: 245, density: 26, exposure: -20, midSat: -12, fogK: 1.3, skyK: 0.55, skyGrey: 0 }),
});

/**
 * [look] The weather's look per unit of cover / rain / storm (added up, then clamped). `assumption:` an overcast day: the sun a fifth of
 * itself (soft shadows), the sky light up a touch, a cooler and greyer frame a little darker; rain adds haze; a storm darkens further.
 */
export const WEATHER_LOOK = Object.freeze({
  cover: { sunK: -0.78, hemiK: 0.18, envK: -0.25, hue: 212, density: 10, exposure: -8, midSat: -26, fogK: 0.25, skyK: -0.28, skyGrey: 0.75 },
  rain: { sunK: -0.06, hemiK: -0.1, envK: -0.1, hue: 212, density: 4, exposure: -4, midSat: -8, fogK: 0.45, skyK: -0.12, skyGrey: 0.15 },
  storm: { sunK: -0.08, hemiK: -0.22, envK: -0.15, hue: 225, density: 8, exposure: -10, midSat: -10, fogK: 0.3, skyK: -0.18, skyGrey: 0.1 },
});

/** Pure: two grade tints added as vectors on the hue wheel (so a warm hour under a grey sky leans grey, never flips). */
export function addTint(h1: number, d1: number, h2: number, d2: number): { hue: number; density: number } {
  const r = Math.PI / 180;
  const x = Math.cos(h1 * r) * d1 + Math.cos(h2 * r) * d2, y = Math.sin(h1 * r) * d1 + Math.sin(h2 * r) * d2;
  const density = Math.hypot(x, y);
  if (density < 1e-6) return { hue: 0, density: 0 };
  return { hue: ((Math.atan2(y, x) / r) + 360) % 360, density };
}

/** Pure: the look for a time of day under a sky, weighted by `w` (0 = today, 1 = full: Stonerise by the camera, the gathering storm
 *  by the gate's distance). Every factor stays positive; the grade stays inside ColorCurves' range. */
export function lookFor(time: TimeOfDay, sky: Sky, w = 1): Look {
  const T = TIME_LOOK[time];
  const c = clamp01(sky.cover), r = clamp01(sky.rain), s = clamp01(sky.storm);
  const L = WEATHER_LOOK;
  const mul = (base: number, k: 'sunK' | 'hemiK' | 'envK' | 'skyK') => base * Math.max(0.05, 1 + c * L.cover[k] + r * L.rain[k] + s * L.storm[k]);
  let tint = addTint(T.hue, T.density, L.cover.hue, L.cover.density * c);
  tint = addTint(tint.hue, tint.density, L.rain.hue, L.rain.density * r);
  tint = addTint(tint.hue, tint.density, L.storm.hue, L.storm.density * s);
  const full: Look = {
    sunK: mul(T.sunK, 'sunK'), hemiK: mul(T.hemiK, 'hemiK'), envK: mul(T.envK, 'envK'), skyK: mul(T.skyK, 'skyK'),
    hue: tint.hue, density: Math.min(60, tint.density),
    exposure: Math.max(-60, T.exposure + c * L.cover.exposure + r * L.rain.exposure + s * L.storm.exposure),
    midSat: Math.max(-80, Math.min(40, T.midSat + c * L.cover.midSat + r * L.rain.midSat + s * L.storm.midSat)),
    fogK: T.fogK * (1 + c * L.cover.fogK + r * L.rain.fogK + s * L.storm.fogK),
    skyGrey: clamp01(T.skyGrey + c * L.cover.skyGrey + r * L.rain.skyGrey + s * L.storm.skyGrey),
  };
  return blendLook(full, clamp01(w));
}

/** Pure: today's look blended toward `L` by `w` (the tint's density scales; its hue holds). */
export function blendLook(L: Look, w: number): Look {
  if (w >= 1) return L;
  const I = IDENTITY;
  return {
    sunK: lerp(I.sunK, L.sunK, w), hemiK: lerp(I.hemiK, L.hemiK, w), envK: lerp(I.envK, L.envK, w), skyK: lerp(I.skyK, L.skyK, w),
    hue: L.hue, density: L.density * w, exposure: L.exposure * w, midSat: L.midSat * w, fogK: lerp(I.fogK, L.fogK, w), skyGrey: L.skyGrey * w,
  };
}

/** Pure: two looks on top of each other (factors multiply, the grade adds, the tints add on the wheel, the sky greys by the larger). */
export function composeLook(a: Look, b: Look): Look {
  const t = addTint(a.hue, a.density, b.hue, b.density);
  return {
    sunK: a.sunK * b.sunK, hemiK: a.hemiK * b.hemiK, envK: a.envK * b.envK, skyK: a.skyK * b.skyK, fogK: a.fogK * b.fogK,
    hue: t.hue, density: Math.min(60, t.density), exposure: Math.max(-60, a.exposure + b.exposure),
    midSat: Math.max(-80, Math.min(40, a.midSat + b.midSat)), skyGrey: Math.max(a.skyGrey, b.skyGrey),
  };
}

/** Pure: is a look today's (nothing to write)? */
export function isIdentity(L: Look, eps = 1e-4): boolean {
  return Math.abs(L.sunK - 1) < eps && Math.abs(L.hemiK - 1) < eps && Math.abs(L.envK - 1) < eps && Math.abs(L.skyK - 1) < eps
    && L.density < eps && Math.abs(L.exposure) < eps && Math.abs(L.midSat) < eps && Math.abs(L.fogK - 1) < eps && L.skyGrey < eps;
}

// ── wet ground ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** [look] WeatherFx's wet look, shared (the court family's rain): roughness toward 0.18, albedo 30 % darker, at full wetness. */
export const WET_LOOK = Object.freeze({ roughness: 0.18, darken: 0.3, /** StandardMaterial (the garden's phone surfaces): */ specular: 0.35, specPower: 64 });
/** Seconds for the ground to close 63 % of the gap to its target: rain soaks in, the ground dries slower (WeatherKit's numbers). */
export const WET_TAU_SOAK = 8, WET_TAU_DRY = 40;
/** Pure: the wetness a sky leaves on the ground, once soaked. */
export const wetTarget = (sky: Sky): number => (sky.rain > 0.02 ? Math.max(0.35, clamp01(sky.rain)) : 0);
/** Pure: one step of wetness (frame-rate independent). */
export function stepWet(wet: number, target: number, dt: number): number {
  const tau = target > wet ? WET_TAU_SOAK : WET_TAU_DRY;
  return wet + (target - wet) * (1 - Math.exp(-Math.max(0, dt) / tau));
}
/** Pure: a material's wet roughness and albedo factor at `wet` (0..1). */
export function wetMaterial(dryRough: number, wet: number): { roughness: number; albedoK: number } {
  const w = clamp01(wet);
  return { roughness: dryRough + (Math.min(dryRough, WET_LOOK.roughness) - dryRough) * w, albedoK: 1 - WET_LOOK.darken * w };
}

// ── the rain ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** [look] The rain sheet: cylinders round the camera, streaks drawn by the shader (no texture, no particle). One on a phone. */
export const RAIN = Object.freeze({
  layers: { desktop: [{ r: 4.5, h: 14, cols: 90 }, { r: 12, h: 22, cols: 150 }], phone: [{ r: 6, h: 16, cols: 70 }] },
  /** streak opacity at full rain (the far layer at 0.7 of it) */
  alpha: 0.42,
  /** fall speed (sheet heights a second, per layer) and the wind's slant (radians at full storm) */
  speed: 1.25, slant: 0.22,
});
/** Pure: the sheet's opacity for a sky (0 = not drawn). */
export const rainAlpha = (sky: Sky): number => (sky.rain <= 0.02 ? 0 : RAIN.alpha * Math.min(1, 0.35 + 0.65 * clamp01(sky.rain)));

// ── the gathering storm (env.storyStorm) ─────────────────────────────────────────────────────────────────────────────────────────
/** The Stormside Courts gate (hub.ts gate.w2, on the upper level) and the reach of its storm: full within `near`, none past `far` (m). */
export const STORY_STORM = Object.freeze({ gate: { x: 0, y: 8, z: 30 }, near: 18, far: 70, sky: Object.freeze({ cover: 1, rain: 0.45, storm: 0.6 }) as Sky });
/** Pure: the gathering storm's weight at the camera (0 far from the gate, 1 at it). */
export function stormWeight(x: number, z: number): number {
  const d = Math.hypot(x - STORY_STORM.gate.x, z - STORY_STORM.gate.z);
  return smooth((STORY_STORM.far - d) / (STORY_STORM.far - STORY_STORM.near));
}

// ── the sound beds per area ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** The continuous layers (./beds.ts builds each from noise) and the scheduled ones (natureSfx's cues). */
export type BedLayer = 'wind' | 'crowd' | 'brook' | 'waves' | 'birds' | 'gulls';
export const BED_LAYERS: readonly BedLayer[] = ['wind', 'crowd', 'brook', 'waves', 'birds', 'gulls'];
export type BedMix = Readonly<Partial<Record<BedLayer, number>>>;
export interface BedArea { id: string; x: number; z: number; r: number; mix: BedMix }

/**
 * [sound] The areas, each a soft circle (x, z, r in metres) with its layers' levels (0..1). `assumption:` from each world's layout:
 *   Venice     the beach and the jetty to the west (the sea), the courts, the boardwalk to the east (the shops and the bike path).
 *              Its own bed is the ocean (hubSound); this adds the breakers, gulls, the boardwalk's distant crowd and a sea breeze.
 *   Stonerise  the causeway (high, open: wind), the field, the arena (its stands: a faint crowd). Birds and gusts already play there
 *              (storySfx), so none are added.
 *   Sanctuary  the garden (birdsong), the pond (a brook-like trickle), the hills' edge (wind). Its bed is the breeze.
 */
export const BED_AREAS: Readonly<Record<WeatherWorld, readonly BedArea[]>> = Object.freeze({
  venice: [
    { id: 'beach', x: -128, z: -64, r: 40, mix: { waves: 1, gulls: 0.8, wind: 0.45, crowd: 0.1 } },
    { id: 'courts', x: -32, z: -64, r: 60, mix: { waves: 0.3, gulls: 0.3, crowd: 0.45, birds: 0.2, wind: 0.2 } },
    { id: 'boardwalk', x: 52, z: -64, r: 40, mix: { crowd: 0.9, birds: 0.35, waves: 0.15, wind: 0.15 } },
  ],
  stonerise: [
    { id: 'causeway', x: 0, z: -560, r: 90, mix: { wind: 0.9 } },
    { id: 'field', x: 0, z: -330, r: 120, mix: { wind: 0.35 } },
    { id: 'arena', x: 0, z: -170, r: 70, mix: { wind: 0.25, crowd: 0.3 } },
  ],
  sanctuary: [
    { id: 'garden', x: 0, z: 0, r: 22, mix: { birds: 0.8, wind: 0.15 } },
    { id: 'pond', x: 17, z: 17, r: 11, mix: { brook: 0.8, birds: 0.6 } },
    { id: 'hills', x: 0, z: -40, r: 25, mix: { wind: 0.5, birds: 0.3 } },
  ],
});

/** Pure: the layers' levels at (x, z): each area weighs 1 / (1 + (d / r)^4) (inside its circle it dominates), normalised. */
export function bedMixAt(world: WeatherWorld, x: number, z: number): Record<BedLayer, number> {
  const out: Record<BedLayer, number> = { wind: 0, crowd: 0, brook: 0, waves: 0, birds: 0, gulls: 0 };
  let sum = 0;
  const ws = BED_AREAS[world].map((a) => { const q = Math.hypot(x - a.x, z - a.z) / a.r; const w = 1 / (1 + q * q * q * q); sum += w; return w; });
  if (sum <= 0) return out;
  BED_AREAS[world].forEach((a, i) => { for (const l of BED_LAYERS) out[l] += (a.mix[l] ?? 0) * ws[i] / sum; });
  return out;
}

/**
 * [sound] Each continuous layer's gain at level 1, into the SFX bus (the player's SFX level and the voice ducking apply; ×0.55 master).
 * For scale: the worlds' own beds play brown noise band-passed at 0.04 (wind) to 0.07 (ocean) into the crowd duck. `assumption:` the
 * places' layers sit under the bed, the rain about level with it, a storm's rain a little over. Measured (beds.ts measureBeds, RMS
 * dBFS, 2026-12-15): the ocean bed −43, the wind bed −51.6; wind −56.2, crowd −51.2, brook −58; the rain was −32.4 at 0.05 and the
 * storm's −29.5 at 0.07 (10–14 dB over the bed), so both came down to 0.015 and 0.0235 (≈ −43 and −39).
 */
export const BED_GAIN = Object.freeze({ wind: 0.028, crowd: 0.022, brook: 0.012, rain: 0.015, stormRain: 0.0235 });
/** [sound] Scheduled cues: seconds between (min + random span) at level 1, and their volume. Thunder is far and soft (the kids rule:
 *  no sudden bang — a slow swell, a low rumble, under the bed's peak). */
export const BED_CUES = Object.freeze({
  waves: { min: 4.5, span: 5, volume: 0.55 },
  birds: { min: 2.5, span: 6, volume: 0.5 },
  gulls: { min: 7, span: 12, volume: 0.35 },
  thunder: { min: 14, span: 18, volume: 0.2, attackSec: 0.6, sec: 4.5 },   // measured at 0.5: peak −23.2 dBFS (20 dB over the ocean bed); 0.2 ≈ −31
});
/** Pure: how a sky changes the places' layers (birds hush in the rain, the wind rises in a storm, the crowd thins). */
export function skyBedScale(sky: Sky): Record<BedLayer, number> {
  const r = clamp01(sky.rain), s = clamp01(sky.storm);
  return { wind: 1 + 0.6 * clamp01(sky.cover) * 0.5 + 1.2 * s, crowd: 1 - 0.6 * r, brook: 1 + 0.4 * r, waves: 1 + 0.5 * s, birds: Math.max(0, 1 - 0.95 * r - 0.05 * clamp01(sky.cover)), gulls: Math.max(0, 1 - 0.8 * r) };
}

/** Pure: the next wait (s) for a scheduled cue at level `lvl` (0 = never: Infinity), given a random 0..1. */
export function cueWait(c: { min: number; span: number }, lvl: number, r: number): number {
  if (!(lvl > 0.02)) return Infinity;
  return (c.min + c.span * clamp01(r)) / Math.max(0.25, Math.min(1, lvl));
}
