// COURT MUSIC — the arrangement: which notes play on each 16th of a bar, at each level (lane/hoops-sound, 2026-12-08).
//
// Original music written in code: nothing here is sampled from, or modelled on, anyone's record. Four bars of chords per court
// (courtMood.COURT_STYLES), a boom-bap pocket, a bass that walks the chord roots, keys on the offbeats and a short hook once the
// game gets close. Each level ADDS parts to the one below, so a rise sounds like the band leaning in, not a new song:
//   0 CALM    the keys (a chord held across the bar), a soft kick on one, a shaker on the quarters
//   1 GROOVE  + the beat (kick, snare on two and four), hats on the 8ths, the bass, the keys' stabs
//   2 BUILD   + the open hat on the "and" of four, ghost kicks, the hook every other bar
//   3 CLUTCH  + hats on every 16th, the tension pad, the riser into every fourth bar, the hook every bar
// PHONES ('lite'): one oscillator per keys note instead of a detuned pair, no pad, the 16th hats stay 8ths: about half the nodes
// (measured: scripts/probes/hoops-sound-music, docs/FEEL-PANEL.md "hoops-sound").
//
// Pure: a list of notes per bar. CourtMusic turns them into sound.

import type { CourtStyle, MoodLevel } from './courtMood';

export type Inst = 'kick' | 'snare' | 'hat' | 'ohat' | 'shaker' | 'bass' | 'keys' | 'pad' | 'lead' | 'riser' | 'crash';
export interface Note {
  inst: Inst;
  /** The 16th in the bar (0..15); fractional for a sting's roll. */
  at16: number;
  /** Pitch (Hz) for the tuned parts. */
  freq?: number;
  /** 0..1 */
  vel: number;
  /** Length in 16ths. */
  dur16: number;
}

/** A semitone step from the style's root, `deg` scale degrees up (wrapping octaves), plus `oct` octaves. */
export function degreeHz(style: CourtStyle, deg: number, oct = 0): number {
  const n = style.scale.length;
  const o = Math.floor(deg / n), i = ((deg % n) + n) % n;
  return style.root * Math.pow(2, oct + o + style.scale[i] / 12);
}

/** The chord (root, third, fifth, seventh as scale degrees) on this bar's degree. */
export function chordDegrees(style: CourtStyle, bar: number): number[] {
  const d = style.chords[((bar % 4) + 4) % 4];
  return [d, d + 2, d + 4, d + 6];
}

const KICK_GROOVE = [0, 7, 10];        // boom … bap: the one, the "a" of two, the "and" of three
const KICK_GHOST = [3, 14];
const SNARE = [4, 12];
/** The hook: a short figure in scale degrees from the chord's root, one per 16th slot (null = rest). Original. */
const HOOK: readonly (number | null)[] = [7, null, 9, null, 11, 9, null, 7, null, null, 6, null, 7, null, null, null];

/** Every note of one bar at a level. `lite`: the phone arrangement. */
export function barNotes(style: CourtStyle, level: MoodLevel, bar: number, lite = false): Note[] {
  const out: Note[] = [];
  const chord = chordDegrees(style, bar);
  const keysOct = 2;
  // ── CALM and up: the keys and a pulse ─────────────────────────────────────────────────────────────────────────────
  if (level === 0) {
    for (const d of chord.slice(0, lite ? 3 : 4)) out.push({ inst: 'keys', at16: 0, freq: degreeHz(style, d, keysOct), vel: 0.45, dur16: 14 });
    out.push({ inst: 'kick', at16: 0, vel: 0.35, dur16: 2 });
    for (const q of [0, 4, 8, 12]) out.push({ inst: 'shaker', at16: q + 2, vel: q === 8 ? 0.35 : 0.25, dur16: 1 });
    out.push({ inst: 'bass', at16: 0, freq: degreeHz(style, chord[0], 0), vel: 0.35, dur16: 6 });
    return out;
  }
  // ── GROOVE: the beat, the bass, the stabs ─────────────────────────────────────────────────────────────────────────────
  for (const k of KICK_GROOVE) out.push({ inst: 'kick', at16: k, vel: k === 0 ? 1 : 0.8, dur16: 2 });
  for (const s of SNARE) out.push({ inst: 'snare', at16: s, vel: 0.9, dur16: 2 });
  const hatEvery = level >= 3 && !lite ? 1 : 2;
  for (let i = 0; i < 16; i += hatEvery) out.push({ inst: 'hat', at16: i, vel: i % 4 === 0 ? 0.55 : i % 2 === 0 ? 0.4 : 0.28, dur16: 1 });
  // the bass: the root on the one, an octave pop on the "and" of two, the fifth into the next bar
  out.push({ inst: 'bass', at16: 0, freq: degreeHz(style, chord[0], 0), vel: 0.9, dur16: 5 });
  out.push({ inst: 'bass', at16: 6, freq: degreeHz(style, chord[0], 1), vel: 0.55, dur16: 1 });
  out.push({ inst: 'bass', at16: 10, freq: degreeHz(style, chord[0], 0), vel: 0.75, dur16: 3 });
  out.push({ inst: 'bass', at16: 14, freq: degreeHz(style, chord[2], 0), vel: 0.6, dur16: 2 });
  // the keys: stabs on the "and" of one and the "and" of three
  for (const at of [2, 10]) for (const d of chord.slice(0, lite ? 3 : 4)) out.push({ inst: 'keys', at16: at, freq: degreeHz(style, d, keysOct), vel: 0.5, dur16: 3 });
  if (level === 1) return out;
  // ── BUILD: the open hat, ghost kicks, the hook every other bar ───────────────────────────────────────────────────────
  out.push({ inst: 'ohat', at16: 14, vel: 0.5, dur16: 2 });
  for (const k of KICK_GHOST) out.push({ inst: 'kick', at16: k, vel: 0.45, dur16: 2 });
  const hookBar = level >= 3 ? true : bar % 2 === 1;
  if (hookBar && !(lite && level < 3)) {
    HOOK.forEach((d, i) => { if (d !== null) out.push({ inst: 'lead', at16: i, freq: degreeHz(style, chord[0] + d, 2), vel: 0.55, dur16: 1.5 }); });
  }
  if (level === 2) return out;
  // ── CLUTCH: the tension pad, the riser into every fourth bar ─────────────────────────────────────────────────────────
  if (!lite) for (const d of [chord[0], chord[2]]) out.push({ inst: 'pad', at16: 0, freq: degreeHz(style, d, 1), vel: 0.4, dur16: 16 });
  if (bar % 4 === 3) out.push({ inst: 'riser', at16: 8, vel: 0.55, dur16: 8 });
  return out;
}

/** The win sting: a lift to the major chord over a kick roll and a crash, then the bar rings out. The loss: a soft fall. */
export function stingNotes(style: CourtStyle, win: boolean): Note[] {
  const out: Note[] = [];
  const third = win ? 4 : 3;   // a major lift on a win (whatever the court's mode), the minor on a loss
  const tone = (semi: number, oct: number): number => style.root * Math.pow(2, oct + semi / 12);
  if (win) {
    for (let i = 0; i < 4; i++) out.push({ inst: 'kick', at16: i * 0.5, vel: 0.5 + i * 0.12, dur16: 1 });
    out.push({ inst: 'crash', at16: 2, vel: 0.8, dur16: 12 });
    for (const s of [0, third, 7, 12]) out.push({ inst: 'keys', at16: 2, freq: tone(s, 2), vel: 0.6, dur16: 12 });
    for (const [i, s] of [12, 16, 19, 24].entries()) out.push({ inst: 'lead', at16: 2 + i, freq: tone(s, 2), vel: 0.5, dur16: 2 });
    out.push({ inst: 'bass', at16: 2, freq: tone(0, 0), vel: 1, dur16: 10 });
  } else {
    for (const [i, s] of [7, third, 0].entries()) out.push({ inst: 'keys', at16: i * 2, freq: tone(s, 2), vel: 0.45, dur16: 8 });
    out.push({ inst: 'bass', at16: 4, freq: tone(0, 0), vel: 0.6, dur16: 10 });
  }
  return out;
}

/** The swing: an off-16th (1, 3, …) lands this share of a 16th late. */
export function swungAt16(at16: number, swing: number): number {
  return Number.isInteger(at16) && at16 % 2 === 1 ? at16 + swing : at16;
}
