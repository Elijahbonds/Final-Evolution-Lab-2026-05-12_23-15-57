/**
 * LANTERNSIDE, PHASE 9 "LIFE II" — the clock's light, the weather and the Block Court's rain, drawn (lane/city-c9). The numbers are
 * cityTime.ts; the drawing is env-weather's own (`lib/envWeather/mount.ts`, never forked): the city mounts it as Venice's world (the
 * city is Venice grown round: its sky dome, its areas, its rain sheet, the wet ground) with the city's own picks (`place`).
 *
 * Nothing mounts unless the clock is on (`city.lifeTime`), the city's weather is not clear (`city.weather` or `?weather=`), or the
 * Block Court can rain (Stormside built and the court drained). The hub calls env-weather's per-frame update itself
 * (VeniceHubMode `envWeatherFrame`), after the art and before env-restore's life, so this adds no frame hook of its own.
 *
 * PHONES: the light and the weather are uniform writes (no draw, no texture); the rain sheet follows env-weather's phone rule
 * (`env.rainFx` ships 1: desktop and TV only), so a phone gets the sky, the light and the wet ground, never the sheet's draw.
 */

import type { Scene } from '@babylonjs/core';
import type { LightRigHandle } from '@/lib/babylon/scene/LightRig';
import { mountEnvWeather, type EnvWeather } from '@/lib/envWeather/mount';
import { isIdentity, type Sky, type WeatherPick } from '@/lib/envWeather/plan';
import { blockCourtSky, cityHour, lightUnder } from './cityTime';
import { richCityOn, richLookUnder } from './richCity';   // lane/rich-city

export interface CityTimeOpts {
  lights: LightRigHandle | null | undefined;
  phone: boolean;
  /** city.lifeTime: the clock drives the light. */
  clock: boolean;
  /** The city's weather pick (clear = none). */
  pick: WeatherPick;
  /** The Block Court is built and drained (its rain that never stops). */
  blockRain: boolean;
  /** The hour's source (tests and probes); the city reads the clock and the URL. */
  hourNow?: () => number;
}

/** How often the clock is read again (s): the light eases over minutes, so a reading a second is plenty. */
const CLOCK_EVERY_S = 1;

export interface CityTime { weather: EnvWeather | null; hour(): number; dispose(): void }

export function mountCityTime(scene: Scene, o: CityTimeOpts): CityTime {
  const hourNow = o.hourNow ?? (() => cityHour(typeof window !== 'undefined' ? window.location.search : '', new Date()));
  let hour = hourNow(), last = typeof performance !== 'undefined' ? performance.now() : 0;
  const read = (): number => {
    const t = typeof performance !== 'undefined' ? performance.now() : last + 1000 * CLOCK_EVERY_S;
    if (t - last >= 1000 * CLOCK_EVERY_S) { last = t; hour = hourNow(); }
    return hour;
  };
  const rich = richCityOn();   // lane/rich-city: the hour is in the light itself, so no tint is laid over it here
  const want = o.clock || o.pick !== 'clear' || o.blockRain;
  const weather = want ? mountEnvWeather(scene, {
    world: 'venice', lights: o.lights, phone: o.phone,
    place: {
      pick: o.pick,
      ...(o.clock ? { look: (sky: Sky) => { const L = rich ? richLookUnder(read(), sky) : lightUnder(read(), sky); return isIdentity(L) ? null : L; } } : {}),
      ...(o.blockRain ? { localSky: (x: number, z: number) => blockCourtSky(x, z) } : {}),
    },
  }) : null;
  return { weather, hour: () => (o.clock ? read() : hourNow()), dispose: () => weather?.dispose() };
}
