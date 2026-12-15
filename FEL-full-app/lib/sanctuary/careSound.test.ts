// lane/finish-p6 (phase 6: "a care sound plays on that frame"): the care cues are short, start at once, stay under the mix, follow
// the creature's size, and respect the player's settings (the switch, the mute, the SFX level) without touching the ambience bed.
import { afterEach, describe, expect, it } from 'vitest';
import { SoundKit } from '@/lib/babylon/audio/SoundKit';
import { careCueLog, cueParts, cuePitch, playCareCue } from './careSound';
import { cueFor, type CareCue } from './careAnswer';

const CUES: CareCue[] = ['pet', 'feed', 'play', 'train', 'refuse', 'nope'];

describe('the care cues (lane/finish-p6)', () => {
  afterEach(() => SoundKit.setEnabled(true, true));
  it('each starts on the press (its first part at 0 s), is short, and peaks well under a full-scale effect', () => {
    for (const c of CUES) {
      const parts = cueParts(c, 1);
      expect(parts.length, c).toBeGreaterThan(0);
      expect(Math.min(...parts.map((p) => p.at)), c).toBe(0);
      expect(Math.max(...parts.map((p) => p.at + p.dur)), c).toBeLessThanOrEqual(0.45);
      expect(Math.max(...parts.map((p) => p.peak)), c).toBeLessThanOrEqual(0.12);
      for (const p of parts) { expect(p.f0).toBeGreaterThan(20); expect(p.f1).toBeGreaterThan(20); }
    }
  });
  it('a different cue for each action, the refusal and a press it could not take', () => {
    const shapes = CUES.map((c) => JSON.stringify(cueParts(c)));
    expect(new Set(shapes).size).toBe(CUES.length);
    expect(cueFor('pet', 'ok')).toBe('pet'); expect(cueFor('feed', 'ok')).toBe('feed'); expect(cueFor('play', 'ok')).toBe('play');
    expect(cueFor('train', 'ok')).toBe('train'); expect(cueFor('feed', 'full')).toBe('refuse'); expect(cueFor('pet', 'cooldown')).toBe('nope');
  });
  it('a hatchling sounds higher than a grown partner (growth is heard too)', () => {
    expect(cuePitch(0)).toBeGreaterThan(cuePitch(1));
    expect(cuePitch(1)).toBeGreaterThan(cuePitch(2));
    expect(cueParts('pet', cuePitch(0))[0].f0).toBeGreaterThan(cueParts('pet', cuePitch(2))[0].f0);
  });
  it('respects the switch, the mute and the missing audio context; never touches the ambience bed', () => {
    const bed = SoundKit.ambientKind();
    expect(playCareCue('pet', { on: false })).toBe(false);
    expect(careCueLog().at(-1)?.why).toBe('off');
    SoundKit.setEnabled(false, true);
    expect(playCareCue('feed')).toBe(false);
    expect(careCueLog().at(-1)?.why).toBe('muted');
    SoundKit.setEnabled(true, true);
    expect(playCareCue('play')).toBe(false);   // no audio context on the server / before a gesture
    expect(careCueLog().at(-1)?.played).toBe(false);
    expect(SoundKit.ambientKind()).toBe(bed);
  });
});
