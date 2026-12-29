// quality pass 28 — WHO MAKES THE RAIN AND THE THUNDER.
//
// lib/envWeather/beds.ts already hisses the rain and rolls the thunder wherever a world's weather is on, at one level indoors and
// out. With `audio.weatherSoundOn` the city's world layer (worldAudio.ts) makes them instead (by the ground, muffled in a room), so
// while that layer is mounted the old pair stands down: never two rains, never two thunders. Nothing takes the weather sound unless
// that switch is on and the city is mounted, so everywhere else, and with the switch at 0, lib/envWeather sounds exactly as before.
//
// No imports (lib/envWeather/beds.ts reads it every update).

let takers = 0;

/** The world layer takes the weather sound; the returned release gives it back (a second call does nothing). */
export function takeWeatherSound(): () => void {
  takers++;
  let released = false;
  return () => { if (!released) { released = true; takers = Math.max(0, takers - 1); } };
}

/** True while a world layer makes the rain and the thunder itself. */
export const weatherSoundTaken = (): boolean => takers > 0;
