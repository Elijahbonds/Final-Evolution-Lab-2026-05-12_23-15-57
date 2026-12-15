// lane/hoops-sound: the court music's brain — what the game state asks of it, the bar gate, and every rule that keeps it silent.
import { describe, expect, it } from 'vitest';
import { COURT_STYLES, MoodGate, MOOD_DOWN_HOLD_BARS, moodFor, musicSilence, styleFor, type CourtState } from './courtMood';

const live = (us: number, them: number, extra: Partial<CourtState> = {}): CourtState => ({ phase: 'live', us, them, target: 11, ...extra });

describe('courtMood: what the game asks of the music', () => {
  it('calm before the tip and after the result; a groove in an ordinary game', () => {
    expect(moodFor({ phase: 'pre', us: 0, them: 0, target: 11 })).toBe(0);
    expect(moodFor({ phase: 'over', us: 11, them: 9, target: 11 })).toBe(0);
    expect(moodFor(live(0, 0))).toBe(1);
    expect(moodFor(live(3, 1))).toBe(1);   // close, but early
  });
  it('builds in a close game late, and goes to clutch on game point or the last seconds', () => {
    expect(moodFor(live(7, 6))).toBe(2);
    expect(moodFor(live(10, 9, { point: true }))).toBe(3);
    expect(moodFor({ phase: 'live', us: 12, them: 12, target: 21, clockLeft: 50 })).toBe(2);
    expect(moodFor({ phase: 'live', us: 12, them: 11, target: 21, clockLeft: 15 })).toBe(3);
  });
  it('a blowout stays at groove; a hot hand lifts an ordinary game; the calm presentation never goes past groove', () => {
    expect(moodFor(live(10, 2, { point: true }))).toBe(1);
    expect(moodFor(live(2, 1, { streak: 2 }))).toBe(2);
    expect(moodFor(live(10, 9, { point: true, calm: true }))).toBe(1);
  });
  it('the gate: a rise lands on the next bar, a fall waits the hold', () => {
    const g = new MoodGate(0);
    g.ask(2); expect(g.level).toBe(0); expect(g.bar()).toBe(2);
    g.ask(1);
    for (let i = 1; i < MOOD_DOWN_HOLD_BARS; i++) expect(g.bar()).toBe(2);
    expect(g.bar()).toBe(1);
    g.ask(0); g.bar(); g.ask(1); expect(g.bar()).toBe(1);   // a bounce back resets the hold
    g.ask(0); for (let i = 1; i < MOOD_DOWN_HOLD_BARS; i++) g.bar(); expect(g.bar()).toBe(0);
    g.set(3); expect(g.level).toBe(3);
  });
  it('silent for the knob, the age block, the mute, the soundtrack switched off and the MUSIC slider at 0 — in that order', () => {
    const ok = { on: true, musicOn: true, soundtrackEnabled: true, ageLocked: false, musicLevel: 0.8 };
    expect(musicSilence(ok)).toBeNull();
    expect(musicSilence({ ...ok, on: false, ageLocked: true })).toBe('off');
    expect(musicSilence({ ...ok, ageLocked: true, musicOn: false })).toBe('age-locked');
    expect(musicSilence({ ...ok, musicOn: false })).toBe('muted');
    expect(musicSilence({ ...ok, soundtrackEnabled: false })).toBe('soundtrack-off');
    expect(musicSilence({ ...ok, musicLevel: 0 })).toBe('level-zero');
    expect(musicSilence({ ...ok, musicLevel: Number.NaN })).toBe('level-zero');
  });
  it('every court has its own groove, the bracket too; an unknown court plays Venice', () => {
    for (const id of ['venice', 'blossom', 'orbit', 'canopy', 'rooftop', 'bracket']) expect(styleFor(id).id).toBe(id);
    expect(styleFor('nowhere').id).toBe('venice');
    expect(styleFor(null).id).toBe('venice');
    for (const s of Object.values(COURT_STYLES)) { expect(s.bpm).toBeGreaterThanOrEqual(80); expect(s.bpm).toBeLessThanOrEqual(104); }
  });
});
