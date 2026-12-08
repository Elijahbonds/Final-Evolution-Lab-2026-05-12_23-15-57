/**
 * THE COAST'S SOUND (improve pass phase 5, lane/improve-world, 2026-11-22; docs/IMPROVE-10-PHASE-AUDIT.md §2.5, finding #9).
 *
 * Measured before: the Coast zone built the STADIUM bed (the 900 Hz crowd filter) in 3 of 3 audit runs — a crowd murmur over an
 * empty sea — because CoastZoneMode asked for no bed in its load, so the harness's first-input fallback (ModeHarness firstInput)
 * started the 'daylight' mood's crowd. Venice asks for its 'ocean' bed in load (lib/adventure/venice/hubSound.ts) and plays the sea.
 *
 * With `coast.oceanBed` 1 the zone does the same, and adds the shore round the bed, Venice's soundscape pattern, no new files:
 *   the bed       SoundKit's 'ocean' bed, asked for in load (so the harness's crowd bed stays off: AMBIENT FIX)
 *   the waves     a wave washing up the nearest shore every few seconds (the mainland's beach or an island's), louder the nearer
 *                 you stand, panned to where it breaks (natureSfx 'wave', made in code)
 *   the gulls     a gull's call now and then, somewhere round you (natureSfx 'gull')
 *   footsteps     one per 0.8 m on the ground: soft and low on sand (Venice's sand step), a hollow knock on the dock's and the
 *                 bridge's boards, a splash in the shallows ('thud' / 'swish', SoundKit's synths)
 * Mute and the player's levels apply as to every sound (SoundKit's buses). `coast.oceanBed` 0 plays none of it (today: the harness's
 * crowd bed). PURE: no Babylon, no audio — the mode passes in `play`.
 */

import { deckAt, islandShoreR, mainlandShoreX, SEA_Y, terrainY, zoneIslands, zoneProps } from './zoneLayout';

/** coast.oceanBed: 1 = the sea bed and the shore; 0 = no bed asked for (the harness's stadium crowd, before this pass). */
export const COAST_OCEAN_BED = 1;

export type CoastSurface = 'sand' | 'boards' | 'shallows';
export type CoastCue = 'thud' | 'swish' | 'wave' | 'gull' | 'chirp' | 'score' | 'powerUp' | 'uiTick' | 'whoosh';
export interface CoastCueOpts { volume: number; pitch: number; pan: number; tag: string }
export type CoastPlayFn = (name: CoastCue, opts: CoastCueOpts) => void;

/** A step's sound on each surface; metres per step; the standing speed. [TUNE] new numbers, this pass (sand = Venice's sand step) */
export const COAST_STEP = {
  sand: { cue: 'thud', pitch: 0.75, volume: 0.07 },
  boards: { cue: 'thud', pitch: 1.45, volume: 0.15 },
  shallows: { cue: 'swish', pitch: 0.5, volume: 0.14 },
  every: 0.8,
  minSpeed: 0.6,
} as const;
/** A wave every 3.5–6.5 s, heard full within 10 m of its shore, nothing past 90 m; a gull every 6–14 s. [TUNE] */
export const SHORE = { waveMin: 3.5, waveSpan: 3, near: 10, far: 90, gullMin: 6, gullSpan: 8 } as const;

// ── open-world pass, phase 9 (lane/open-world-2): the things that happen make a sound, and the palms have birds ───────────
//
// The zone's bed, waves, gulls and footsteps shipped in the improve pass. What was still silent: finding a creature, meeting it,
// finishing a quest, stepping into a spot, getting on and off your partner, picking up sea glass — and every place sounded the
// same (the shore). `coast.richSound` 1 adds a cue for each event (SoundKit's own synths: no new file) and birdsong under the
// palms (natureSfx 'chirp'), nearer the trees the more of it, none on the open beach or out on the water.

/** coast.richSound: 1 = event cues and birdsong under the palms (new, unheard); 0 = the bed, waves, gulls and steps, as shipped. */
export const COAST_RICH_SOUND = 0;

export type CoastEvent = 'seen' | 'met' | 'quest' | 'glass' | 'glassAll' | 'spot' | 'mount' | 'dismount';
/** Each event's cue. [TUNE] all new, all unheard: the owner's ear is the judge. */
export const EVENT_CUE: Record<CoastEvent, { cue: CoastCue; pitch: number; volume: number }> = {
  seen: { cue: 'uiTick', pitch: 1.3, volume: 0.35 },
  met: { cue: 'score', pitch: 1.2, volume: 0.4 },
  quest: { cue: 'powerUp', pitch: 1.0, volume: 0.5 },
  glass: { cue: 'score', pitch: 1.6, volume: 0.35 },
  glassAll: { cue: 'powerUp', pitch: 1.25, volume: 0.55 },
  spot: { cue: 'uiTick', pitch: 0.9, volume: 0.25 },
  mount: { cue: 'whoosh', pitch: 1.1, volume: 0.3 },
  dismount: { cue: 'whoosh', pitch: 0.8, volume: 0.25 },
};

/** Birdsong: a chirp every 3–8 s at full, heard full within 8 m of a palm, nothing past 32 m, never below the dry sand. [TUNE] */
export const BIRDS = { min: 3, span: 5, near: 8, far: 32, minY: 0.6 } as const;

let palmsCache: { n: number; at: Array<[number, number]> } | null = null;
function palms(): Array<[number, number]> {
  const props = zoneProps();
  if (!palmsCache || palmsCache.n !== props.length) palmsCache = { n: props.length, at: props.filter((p) => p.model.startsWith('palm')).map((p) => [p.x, p.z]) };
  return palmsCache.at;
}
/** How much birdsong there is at (x, z), 0..1, and where the nearest palm is. */
export function birdsAt(x: number, z: number): { gain: number; palm: [number, number] | null } {
  if (terrainY(x, z) < BIRDS.minY) return { gain: 0, palm: null };
  let best: [number, number] | null = null, bd = Infinity;
  for (const p of palms()) { const d = Math.hypot(p[0] - x, p[1] - z); if (d < bd) { bd = d; best = p; } }
  return { gain: best ? shoreGain(bd, BIRDS.near, BIRDS.far) : 0, palm: best };
}

/** What the player stands on at (x, z): a deck's boards, water above the sand, or sand (and grass: the beach's sound). */
export function coastSurface(x: number, z: number): CoastSurface {
  if (deckAt(x, z)) return 'boards';
  return terrainY(x, z) < SEA_Y - 0.05 ? 'shallows' : 'sand';
}

/** The nearest point of any waterline to (x, z): the mainland's beach at this z, or an island's shore toward the player. */
export function nearestShore(x: number, z: number): [number, number] {
  let bx = mainlandShoreX(z), bz = z, bd = Math.abs(x - bx);
  for (const isl of zoneIslands()) {
    const dx = x - isl.at[0], dz = z - isl.at[1], r = Math.hypot(dx, dz) || 1;
    const R = islandShoreR(isl, dx, dz);
    const sx = isl.at[0] + (dx / r) * R, sz = isl.at[1] + (dz / r) * R;
    const d = Math.hypot(x - sx, z - sz);
    if (d < bd) { bd = d; bx = sx; bz = sz; }
  }
  return [bx, bz];
}

/** Loudness of a source `d` metres away: 1 within `near`, near/d beyond, silent past `far`. */
export function shoreGain(d: number, near: number = SHORE.near, far: number = SHORE.far): number {
  if (!(d < far)) return 0;
  return d <= near ? 1 : near / d;
}

/** Stereo pan of a source for a listener at (lx, lz) facing `yaw` (0 = +z, π/2 = +x). */
export function shorePan(lx: number, lz: number, yaw: number, sx: number, sz: number): number {
  if (Math.abs(sx - lx) + Math.abs(sz - lz) < 1e-6) return 0;
  return Math.max(-1, Math.min(1, Math.sin(Math.atan2(sx - lx, sz - lz) - yaw)));
}

/** The zone's soundscape clock: the mode calls update each frame with the player and the camera's yaw. */
export class CoastSoundscape {
  private stepAcc = 0;
  private waveWait: number;
  private gullWait: number;
  private birdWait = 0;
  readonly counts: Record<string, number> = {};
  /** `rich` (coast.richSound): event cues and birdsong. Off, this is the shipped soundscape, draw for draw of `rand`. */
  constructor(private readonly play: CoastPlayFn, private readonly rand: () => number = Math.random, private readonly rich = false) {
    this.waveWait = 0.8 + rand() * 1.5;
    this.gullWait = 2 + rand() * SHORE.gullSpan;
  }

  /** Something happened: its cue (only with `rich`). */
  event(kind: CoastEvent): void {
    if (!this.rich) return;
    const e = EVENT_CUE[kind];
    this.cue(e.cue, e.volume, e.pitch, 0, `coast.event.${kind}`);
  }

  update(dt: number, p: { x: number; z: number; speed: number; grounded: boolean }, yaw: number): void {
    if (!(dt > 0)) return;
    if (p.grounded && p.speed >= COAST_STEP.minSpeed) {
      this.stepAcc += p.speed * dt;
      if (this.stepAcc >= COAST_STEP.every) {
        this.stepAcc -= COAST_STEP.every;
        const where = coastSurface(p.x, p.z), s = COAST_STEP[where];
        this.cue(s.cue, s.volume, s.pitch * (0.94 + this.rand() * 0.12), 0, `coast.step.${where}`);
      }
    } else this.stepAcc = Math.min(this.stepAcc, COAST_STEP.every * 0.5);
    this.waveWait -= dt;
    if (this.waveWait <= 0) {
      this.waveWait = SHORE.waveMin + this.rand() * SHORE.waveSpan;
      const [sx, sz] = nearestShore(p.x, p.z), k = shoreGain(Math.hypot(sx - p.x, sz - p.z));
      if (k > 0) this.cue('wave', 0.9 * k, 0.85 + this.rand() * 0.3, shorePan(p.x, p.z, yaw, sx, sz), 'coast.wave');
    }
    this.gullWait -= dt;
    if (this.gullWait <= 0) {
      this.gullWait = SHORE.gullMin + this.rand() * SHORE.gullSpan;
      this.cue('gull', 0.5 + 0.4 * this.rand(), 0.9 + 0.25 * this.rand(), this.rand() * 1.6 - 0.8, 'coast.gull');
    }
    if (this.rich) {
      // birdsong under the palms: its own clock, and its own draws of `rand` only when it is on
      this.birdWait -= dt;
      if (this.birdWait <= 0) {
        this.birdWait = BIRDS.min + this.rand() * BIRDS.span;
        const b = birdsAt(p.x, p.z);
        if (b.gain > 0 && b.palm) this.cue('chirp', 0.45 * b.gain, 0.9 + this.rand() * 0.4, shorePan(p.x, p.z, yaw, b.palm[0], b.palm[1]), 'coast.birds');
      }
    }
  }

  private cue(name: CoastCue, volume: number, pitch: number, pan: number, tag: string): void {
    if (!(volume > 0)) return;
    this.play(name, { volume, pitch, pan, tag });
    this.counts[tag] = (this.counts[tag] ?? 0) + 1;
  }
}
