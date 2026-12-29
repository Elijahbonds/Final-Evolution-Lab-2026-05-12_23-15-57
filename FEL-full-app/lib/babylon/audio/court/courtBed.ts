// EACH COURT HAS ITS OWN SOUND BED (owner 2026-12-25, docs/OWNER-DECISIONS.md "Basketball courts and 5-on-5"). `court.ownSound`, 0 = as before.
//
// Every hoops court started the same crowd bed ('stadium') and nothing else: the rooftop, the orbit and the beach sounded alike. This adds
// the PLACE under that crowd: waves and gulls at Venice, birds and leaves at Blossom Park and the Canopy Court, a low hum in Orbit, city
// air and wind on the Night Rooftop. Nothing is recorded and nothing is new to license: it is the world places' own synthesised layers
// (lib/envWeather/beds.ts: the wind loop, and natureSfx's wave, chirp and gull cues) and one more loop made the same way (the hum).
//
// A SECOND, QUIET CHANNEL, not a second bed: SoundKit plays one bed at a time and that stays the crowd, started by the modes exactly as
// before. These layers play into SoundKit's SFX bus (envWeather's mountBeds), so the player's SFX level, the mute, the output preset and
// the duck under every voice apply to them, and they sound only while the crowd bed itself is sounding (ambience on, a bed playing):
// with the crowd silent the place is silent too. Levels are first guesses that nobody has heard (docs/FEEL-PANEL.md): each is far under a
// dribble or a voice by construction (BED_GAIN 0.012–0.028 against SFX envelopes that peak near 1).
import type { Scene } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { SoundKit } from '../SoundKit';
import { BED_LAYERS, CLEAR, type BedLayer } from '@/lib/envWeather/plan';
import { buildLoop, mountBeds, type Beds } from '@/lib/envWeather/beds';
import { isCourtLocationId, readCourtLocation, type CourtLocationId } from '../../nexus/courtLocations';

/** `court.ownSound`'s shipped value: 1 = each court's own place bed under the crowd, 0 = the crowd alone, as before. */
export const COURT_OWN_SOUND = 1;
/** `court.ownSoundLevel`'s shipped value: × every layer's level in COURT_BEDS (1 = the table). */
export const COURT_OWN_SOUND_LEVEL = 1;
/**
 * The hum's gain at level 1, into the SFX bus (beside BED_GAIN's 0.028 for the wind). Measured, not heard: rendered offline for 8 s
 * (scripts/probes/court-hours/sound.mts) the hum at 0.03 read -45.8 dBFS RMS, OVER the crowd bed's own synth at -48.0, so it is 0.012:
 * about 6 dB under the crowd in Orbit, 10 dB under on the rooftop (x0.6).
 */
export const HUM_GAIN = 0.012;

export type CourtBedLayer = BedLayer | 'hum';
export type CourtBedMix = Readonly<Partial<Record<CourtBedLayer, number>>>;

/** The place under the crowd, per court: each layer's level, 0..1 (× BED_GAIN or the cue's own volume in envWeather/plan.ts). The
 *  envWeather 'crowd' layer is never used here: the crowd is SoundKit's own bed. All first guesses, unheard. */
export const COURT_BEDS: Readonly<Record<CourtLocationId, CourtBedMix>> = {
  venice: { waves: 1, gulls: 0.3, wind: 0.6 },     // the sea beyond the fence, a gull now and then, a sea breeze
  blossom: { birds: 0.8, wind: 0.8 },               // songbirds in the cherry trees, the petals' breeze
  canopy: { birds: 1, wind: 0.9 },                  // a wood full of birds, the leaves moving
  orbit: { hum: 0.85, wind: 0.5 },                  // the station's hum, and its air handling (the part a phone's speaker can carry)
  rooftop: { wind: 0.8, hum: 0.6 },                 // wind over the roof, the city's low rumble under it
  // three more courts (2026-12-27; new, unheard). Indoors there is no wind: the room is its ventilation's hum.
  recgym: { hum: 0.5 },                             // the gym's air handling
  lot: { wind: 0.5, birds: 0.4, hum: 0.25 },        // a breeze over the lot, a bird in the palms, the road's low rumble
  nightrun: { hum: 0.9 },                           // the hall's low rumble under the crowd
};
/**
 * × the volume of a court's scheduled cues (a wave, a bird, a gull), not how often they come. TUNED BY MEASUREMENT, unheard
 * (scripts/probes/court-hours/sound.mts): the recorded crowd bed reads -45.5 dBFS RMS on its bus in a live 1v1. At the worlds' volume
 * a bird sounded at -43 (over the crowd) and peaked at -27; a wave peaked at -30. With these every cue sounds at least 6 dB under
 * the crowd and each court's whole bed sits 8 to 10 dB under it.
 */
export const COURT_CUE_TRIM: Readonly<Record<CourtLocationId, number>> = { venice: 0.5, blossom: 0.35, canopy: 0.35, orbit: 1, rooftop: 1, recgym: 1, lot: 0.35, nightrun: 1 };

/** Pure: the layers a court asks for at a level knob (`on` false, an unknown place or level 0: null = nothing is mounted). */
export function courtBedMix(location: string | null | undefined, on: boolean, level = 1): Record<CourtBedLayer, number> | null {
  if (!on || !isCourtLocationId(location) || !(level > 0)) return null;
  const m = COURT_BEDS[location], out = { hum: (m.hum ?? 0) * level } as Record<CourtBedLayer, number>;
  for (const l of BED_LAYERS) out[l] = l === 'crowd' ? 0 : (m[l] ?? 0) * level;
  return out;
}

export interface CourtBedState { location: string; allowed: boolean; mix: Record<CourtBedLayer, number>; levels: Record<string, number>; humBuilt: boolean; disposed: boolean }
export interface CourtBedHandle { readonly mix: Record<CourtBedLayer, number>; update(dt: number): void; state(): CourtBedState; dispose(): void }

/** May the place sound right now? The crowd bed is sounding and nothing is muted (the same rule the world places' beds follow). */
const allowedNow = (): boolean => !!SoundKit.graph() && !SoundKit.muted && SoundKit.sampleState().bed !== 'none';

/** The bed of a court, driven by `update(dt)`. Null when the knob is off or the place has none: nothing is built. */
export function createCourtBed(location: string = readCourtLocation(), on = feel('court.ownSound', COURT_OWN_SOUND) >= 0.5, level = feel('court.ownSoundLevel', COURT_OWN_SOUND_LEVEL), beds: Beds = mountBeds()): CourtBedHandle | null {
  const mix = courtBedMix(location, on, level);
  if (!mix) { beds.dispose(); return null; }
  const cueTrim = isCourtLocationId(location) ? COURT_CUE_TRIM[location] : 1;
  let hum: ReturnType<typeof buildLoop> | null = null, humLevel = 0, allowed = false, disposed = false, said = false;
  return {
    mix,
    update(dt) {
      if (disposed) return;
      beds.update(dt, { mix, sky: CLEAR, life: 1, place: 1, weatherSound: false, cueTrim });
      allowed = allowedNow();
      humLevel = allowed ? HUM_GAIN * mix.hum : 0;
      const g = SoundKit.graph();
      if (g) {
        if (!hum && humLevel > 1e-4) hum = buildLoop(g.ctx, 'hum', g.sfx);
        hum?.out.gain.setTargetAtTime(humLevel, g.ctx.currentTime, 0.35);
      }
      if (allowed && !said) { said = true; console.info(`[COURT-BED] ${location}: the place is sounding under the crowd — ${Object.entries(mix).filter(([, v]) => v > 0).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ')}`); }
    },
    state: () => ({ location, allowed, mix, levels: { ...beds.levels(), hum: humLevel }, humBuilt: !!hum, disposed }),
    dispose() {
      if (disposed) return;
      disposed = true; humLevel = 0;
      beds.dispose(); hum?.stop(); hum = null;
      if (said) console.info(`[COURT-BED] ${location}: stopped`);
    },
  };
}

/** Mount the picked court's bed on a scene: stepped every frame, stopped with the handle. Null with the knob off (nothing added to the frame). */
export function mountCourtBed(scene: Scene): CourtBedHandle | null {
  const bed = createCourtBed();
  if (!bed) return null;
  const obs = scene.onBeforeRenderObservable.add(() => bed.update(Math.min(0.1, scene.getEngine().getDeltaTime() / 1000)));
  const meta = (scene.metadata ??= {}) as { felCourtBed?: unknown };
  meta.felCourtBed = bed;   // probes read state()
  return { mix: bed.mix, update: bed.update, state: bed.state, dispose() { scene.onBeforeRenderObservable.remove(obs); bed.dispose(); if (meta.felCourtBed === bed) delete meta.felCourtBed; } };
}
