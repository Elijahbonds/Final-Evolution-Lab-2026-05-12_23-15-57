// COURT MUSIC — what the music under a run should feel like right now, and whether it may play at all (lane/hoops-sound,
// owner queue "beat the 3v3 streetball benchmark", item 4, 2026-12-08).
//
// The benchmark ships a licensed soundtrack under its games. Ours is ORIGINAL and costs no download: a groove written in code
// (courtGroove.ts) and played on SoundKit's music bus (CourtMusic.ts), with the FEL 808 kit (public/audio/kits/808, FEL's own
// stems) for the drums. It follows the game:
//   0 CALM    the warm-up, a dead ball before the tip, the bracket menu, the end card after the sting: keys, a soft pulse, the top
//             rolled off like music from a speaker across the park;
//   1 GROOVE  the run is live: the beat, the bass, the chords;
//   2 BUILD   a close game late, or a hot hand: the open hat, the hook;
//   3 CLUTCH  game point in a close game, or the last seconds of a tied 3v3: double-time hats, the riser, the tension pad.
// A win plays a sting (a major lift), a loss a soft fall. The music ducks under every voice (SoundKit.duckForVoice, already
// automatic) and dips under a big moment (a poster, a block at the rim, floored ankles).
//
// Pure: no Web Audio, no DOM. Every rule a test can drive with plain numbers.

import { feel } from '../../../feel-panel/feel';

// ── the knobs (group "Hoops · sound"; every one NEW) ─────────────────────────────────────────────────────────────────────
/** 1 = the court music plays in 1v1, 3v3, 3-Point and on the Last Form Standing bracket; 0 = today (no music of our own under a
 *  run; the creator soundtrack's bed plays as before). Knob `hoops.courtMusicOn`. SHIPPED ON (measured, flagged). */
export const COURT_MUSIC_ON = 1;
/** The court music's level on the music bus (dB), before the player's MUSIC slider. Knob `hoops.courtMusicDb`. Measured
 *  (scripts/probes/hoops-sound-music, EBU R128 at the limiter, default volumes): at -15 the GROOVE read -22.6 LUFS against the
 *  MC's -12.1, 10.5 LU under; -17 puts it about 12.5 LU under, a PA bed that never fights a call (and it ducks under every line
 *  besides). The crowd bed is much quieter (-43.5 LUFS) by its own design. docs/FEEL-PANEL.md "hoops-sound-2". */
export const COURT_MUSIC_DB = -17;
/** How far the music dips under a big moment (dB, held ~1.2 s, then back over ~0.8 s). Knob `hoops.courtMusicMomentDb`. */
export const COURT_MUSIC_MOMENT_DB = -9;

export const courtMusicOn = (): boolean => feel('hoops.courtMusicOn', COURT_MUSIC_ON) >= 0.5;
export const courtMusicDb = (): number => feel('hoops.courtMusicDb', COURT_MUSIC_DB);
export const courtMusicMomentDb = (): number => feel('hoops.courtMusicMomentDb', COURT_MUSIC_MOMENT_DB);

export type MoodLevel = 0 | 1 | 2 | 3;
export const MOOD_NAMES: Readonly<Record<MoodLevel, string>> = { 0: 'calm', 1: 'groove', 2: 'build', 3: 'clutch' };

/** What the run looks like now, as the music reads it. */
export interface CourtState {
  /** 'pre' before the first live ball (and the bracket menu), 'live' in play, 'over' once the result is in. */
  phase: 'pre' | 'live' | 'over';
  us: number;
  them: number;
  /** Points to win (11 in a 1v1, 21 in a 3v3); 0 when there is none (3-Point). */
  target: number;
  /** Seconds left on a game clock (3v3), null when there is none. */
  clockLeft?: number | null;
  /** A side is one bucket from winning (the mode's own game-point call). */
  point?: boolean;
  /** The hot hand's tier (0 cold/none, 1 warming, 2 hot, 3 on fire). */
  streak?: 0 | 1 | 2 | 3;
  /** The calm presentation (reduced motion, see musicAllowed): the music never goes past GROOVE. */
  calm?: boolean;
}

/** TUNED (new): a lead this small is a close game; this big, a blowout that stays at GROOVE. */
export const CLOSE_MARGIN = 3;
export const BLOWOUT_MARGIN = 8;
/** TUNED (new): "late" is a side past this share of the target, or this little on the clock. */
export const LATE_SHARE = 0.6;
export const LATE_CLOCK_SEC = 60;
export const CLUTCH_CLOCK_SEC = 20;

/** The level the music wants for this state (before the bar-boundary gate). */
export function moodFor(s: CourtState): MoodLevel {
  if (s.phase !== 'live') return 0;
  const margin = Math.abs(s.us - s.them);
  const top = Math.max(s.us, s.them);
  const clock = typeof s.clockLeft === 'number' && Number.isFinite(s.clockLeft) ? s.clockLeft : null;
  const late = (s.target > 0 && top >= s.target * LATE_SHARE) || (clock !== null && clock <= LATE_CLOCK_SEC);
  const close = margin <= CLOSE_MARGIN;
  let level: MoodLevel = 1;
  if (close && late) level = 2;
  if (close && (s.point || (clock !== null && clock <= CLUTCH_CLOCK_SEC))) level = 3;
  if ((s.streak ?? 0) >= 2 && level < 2) level = 2;
  if (margin >= BLOWOUT_MARGIN && level > 1) level = 1;
  if (s.calm && level > 1) level = 1;
  return level;
}

/** TUNED (new): a fall in level waits this many bars (a close game that opens up for one bucket is not news); a rise lands on the
 *  next bar. */
export const MOOD_DOWN_HOLD_BARS = 4;

/**
 * The bar-boundary gate: the music changes level only on a downbeat. A rise is taken at the next bar; a fall only after the lower
 * level has been asked for MOOD_DOWN_HOLD_BARS bars in a row (no bobbing between two levels on every bucket).
 */
export class MoodGate {
  private cur: MoodLevel;
  private want: MoodLevel;
  private lowBars = 0;
  constructor(start: MoodLevel = 0) { this.cur = start; this.want = start; }
  /** The state's level, any time. */
  ask(level: MoodLevel): void { this.want = level; }
  /** Force a level now (the sting's fall to CALM, the menu). */
  set(level: MoodLevel): void { this.cur = level; this.want = level; this.lowBars = 0; }
  /** A new bar starts: the level it plays at. */
  bar(): MoodLevel {
    if (this.want > this.cur) { this.cur = this.want; this.lowBars = 0; }
    else if (this.want < this.cur) {
      if (++this.lowBars >= MOOD_DOWN_HOLD_BARS) { this.cur = this.want; this.lowBars = 0; }
    } else this.lowBars = 0;
    return this.cur;
  }
  get level(): MoodLevel { return this.cur; }
}

/** Everything that may keep the court music silent, read from the player's own settings. */
export interface MusicConditions {
  /** The knob. */
  on: boolean;
  /** SoundKit's music switch and its sound switch (the mute): both on. */
  musicOn: boolean;
  /** The creator soundtrack's own on/off (fel-soundtrack-prefs): a player who turned the music off hears none of ours either. */
  soundtrackEnabled: boolean;
  /** The under-13 block flag (lib/privacy/ageScreen): the soundtrack is silent for it, and so is the court music. */
  ageLocked: boolean;
  /** The player's MUSIC slider is at 0: nothing to hear, so nothing is scheduled (no CPU spent on silence). */
  musicLevel: number;
}
export type MusicSilence = 'off' | 'muted' | 'soundtrack-off' | 'age-locked' | 'level-zero';

/** Why the court music is silent, or null when it may play. Order: the knob, then the hard rules, then the player's choices. */
export function musicSilence(c: MusicConditions): MusicSilence | null {
  if (!c.on) return 'off';
  if (c.ageLocked) return 'age-locked';
  if (!c.musicOn) return 'muted';
  if (!c.soundtrackEnabled) return 'soundtrack-off';
  if (!(c.musicLevel > 0)) return 'level-zero';
  return null;
}

// ── the courts' own flavour (each court's groove: its tempo, key and feel) ───────────────────────────────────────────────
export interface CourtStyle {
  id: string;
  bpm: number;
  /** The key's root (Hz, the bass octave). */
  root: number;
  /** The mode's intervals (semitones) the chords and the hook are built from. */
  scale: readonly number[];
  /** Four bars of chords: the scale degree each bar's chord is built on (0-based). */
  chords: readonly [number, number, number, number];
  /** 0 straight … 0.33 a heavy swing on the off-16ths. */
  swing: number;
  /** The keys' tone: 'rhodes' (a soft electric piano), 'organ' (a drawbar organ), 'glass' (a bright bell). */
  keys: 'rhodes' | 'organ' | 'glass';
}
const MINOR = [0, 2, 3, 5, 7, 8, 10] as const, DORIAN = [0, 2, 3, 5, 7, 9, 10] as const, MAJOR = [0, 2, 4, 5, 7, 9, 11] as const;
/** TUNED (new): one groove per court. Venice the boom-bap of the boardwalk, Blossom a mellow park, Orbit an arena under the stars,
 *  Canopy laid back in the trees, Rooftop a late-night run; the bracket menu its own. */
export const COURT_STYLES: Readonly<Record<string, CourtStyle>> = {
  venice: { id: 'venice', bpm: 92, root: 55, scale: MINOR, chords: [0, 5, 2, 6], swing: 0.18, keys: 'rhodes' },
  blossom: { id: 'blossom', bpm: 86, root: 43.65, scale: MAJOR, chords: [0, 3, 5, 4], swing: 0.2, keys: 'rhodes' },
  orbit: { id: 'orbit', bpm: 100, root: 36.71, scale: MINOR, chords: [0, 5, 3, 6], swing: 0, keys: 'glass' },
  canopy: { id: 'canopy', bpm: 88, root: 49, scale: DORIAN, chords: [0, 3, 0, 4], swing: 0.22, keys: 'organ' },
  rooftop: { id: 'rooftop', bpm: 84, root: 38.89, scale: MINOR, chords: [0, 3, 6, 4], swing: 0.24, keys: 'rhodes' },
  // three more courts (2026-12-27; new, unheard): the gym an even mid-tempo run, the car park a sunny bounce, the night court the fastest and darkest
  recgym: { id: 'recgym', bpm: 90, root: 46.25, scale: DORIAN, chords: [0, 3, 4, 3], swing: 0.16, keys: 'organ' },
  lot: { id: 'lot', bpm: 94, root: 49, scale: MAJOR, chords: [0, 4, 5, 3], swing: 0.2, keys: 'rhodes' },
  nightrun: { id: 'nightrun', bpm: 102, root: 34.65, scale: MINOR, chords: [0, 5, 6, 3], swing: 0.06, keys: 'glass' },
  bracket: { id: 'bracket', bpm: 96, root: 41.2, scale: MINOR, chords: [0, 5, 6, 4], swing: 0.12, keys: 'organ' },
};
export const styleFor = (court: string | null | undefined): CourtStyle => COURT_STYLES[court ?? 'venice'] ?? COURT_STYLES.venice;
