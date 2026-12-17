import { describe, expect, it } from 'vitest';
import { bedLoopLevels } from './beds';
import { BED_GAIN, CLEAR, SKIES } from './plan';
import { bedGain } from '../worldLife/level';

// lane/env-weather: the loops' levels, built on env-restore's life (lib/worldLife): the living layer at its people share (soundGain),
// the place's own layers at the gain it gives the world's bed (bedGain(drawn, world.drainSound)); the weather never by the life.
const mix = { wind: 1, crowd: 1, brook: 1, waves: 1, birds: 1, gulls: 1 };

describe('env-weather beds', () => {
  it('silent unless the player settings allow sound, and with the places beds off only the weather sounds', () => {
    expect(bedLoopLevels({ mix, sky: SKIES.storm, life: 1, weatherSound: true }, false)).toEqual({ wind: 0, crowd: 0, brook: 0, rain: 0 });
    const w = bedLoopLevels({ mix: null, sky: SKIES.rain, life: 1, weatherSound: true }, true);
    expect([w.wind, w.crowd, w.brook]).toEqual([0, 0, 0]);
    expect(w.rain).toBeGreaterThan(0);
    expect(bedLoopLevels({ mix: null, sky: CLEAR, life: 1, weatherSound: true }, true).rain).toBe(0);
  });

  it('follows env-restore: a drained world hushes the living layer by soundGain and the place by its bed gain; the rain stays', () => {
    const alive = bedLoopLevels({ mix, sky: SKIES.rain, life: 1, weatherSound: true }, true);
    expect(alive.wind).toBeCloseTo(BED_GAIN.wind, 9);
    expect(alive.crowd).toBeCloseTo(BED_GAIN.crowd, 9);
    const place = bedGain(0, 0.55);   // the drained end at env-restore's shipped world.drainSound
    const drained = bedLoopLevels({ mix, sky: SKIES.rain, life: 0.25, place, weatherSound: true }, true);
    expect(drained.wind).toBeCloseTo(BED_GAIN.wind * 0.55, 9);
    expect(drained.brook).toBeCloseTo(BED_GAIN.brook * 0.55, 9);
    expect(drained.crowd).toBeCloseTo(BED_GAIN.crowd * 0.25, 9);
    expect(drained.rain).toBeCloseTo(alive.rain, 12);
    // absent = 1, and clamped
    expect(bedLoopLevels({ mix, sky: CLEAR, life: 1, place: 3, weatherSound: false }, true).wind).toBeCloseTo(BED_GAIN.wind, 9);
  });
});
