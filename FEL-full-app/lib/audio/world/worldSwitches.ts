// quality pass 28 (docs/PASS-LEDGER.md; audit Phase 16, world audio) — THE SWITCHES AND THE LEVELS.
//
// Three switches, all 0: district ambience, weather sound, the in-world radio. With all three at 0 nothing in lib/audio/world is
// constructed (mountWorldAudio returns null) and the city sounds exactly as before. Nobody has heard this build: every level below
// is an `assumption:` (docs/FEEL-PANEL.md "quality pass 28").
//
// Pure: constants and one-line reads. No audio, no DOM.
import { feel } from '../../feel-panel/feel';

/** `audio.districtAmbienceOn`: 1 = each district has its own ambience, crossfaded at the borders; 0 = the hub bed alone, as before. */
export const DISTRICT_AMBIENCE_ON = 0;
/** `audio.districtAmbienceVolume`: × the ambience beds. 1 = their summed gain is capped at the loudest bed the game already has
 *  (the ocean bed, 0.07). assumption. */
export const DISTRICT_AMBIENCE_VOLUME = 1;
/** `audio.weatherSoundOn`: 1 = the world layer makes the rain (by the ground and indoors), the gusts and the thunder, and the
 *  weather beds of lib/envWeather stand down; 0 = the weather sounds as before. */
export const WEATHER_SOUND_ON = 0;
/** `audio.weatherSoundVolume`: × the rain, the gusts and the thunder. 1 = the rain at the level lib/envWeather measured for it. */
export const WEATHER_SOUND_VOLUME = 1;
/** `audio.cityRadioOn`: 1 = in the city the soundtrack is heard at the radios (courts, stalls, rooms) and fades with distance;
 *  0 = the soundtrack at one level everywhere, as before. */
export const CITY_RADIO_ON = 0;
/** `audio.cityRadioVolume`: × the soundtrack at a radio. 1 = standing at a radio the song is as loud as it is everywhere today. */
export const CITY_RADIO_VOLUME = 1;

/** The three level knobs' top (the feel panel's `max`): the headroom figure is computed with every one of them here. */
export const WORLD_VOLUME_MAX = 2;

const vol = (v: number, def: number): number => (Number.isFinite(v) ? Math.max(0, Math.min(WORLD_VOLUME_MAX, v)) : def);
export const districtAmbienceOn = (): boolean => feel('audio.districtAmbienceOn', DISTRICT_AMBIENCE_ON) >= 0.5;
export const districtAmbienceVolume = (): number => vol(feel('audio.districtAmbienceVolume', DISTRICT_AMBIENCE_VOLUME), DISTRICT_AMBIENCE_VOLUME);
export const weatherSoundOn = (): boolean => feel('audio.weatherSoundOn', WEATHER_SOUND_ON) >= 0.5;
export const weatherSoundVolume = (): number => vol(feel('audio.weatherSoundVolume', WEATHER_SOUND_VOLUME), WEATHER_SOUND_VOLUME);
export const cityRadioOn = (): boolean => feel('audio.cityRadioOn', CITY_RADIO_ON) >= 0.5;
export const cityRadioVolume = (): number => vol(feel('audio.cityRadioVolume', CITY_RADIO_VOLUME), CITY_RADIO_VOLUME);

export interface WorldSwitches { ambience: boolean; weather: boolean; radio: boolean }
/** The three switches now (a throw from the knob read is every switch off: the city as before). */
export function readWorldSwitches(): WorldSwitches {
  try { return { ambience: districtAmbienceOn(), weather: weatherSoundOn(), radio: cityRadioOn() }; }
  catch { return { ambience: false, weather: false, radio: false }; }
}
