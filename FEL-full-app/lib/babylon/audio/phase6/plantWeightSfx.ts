/**
 * #31 Plant and takeoff weight (behind `audio.p6PlantWeight`, default 0).
 * 4 procedural variations per surface (wood / asphalt) with anti-repeat,
 * grade modifiers (perfect squeak, early scuff), takeoff pop, and 90 ms cooldown.
 */
import { feel } from '@/lib/feel-panel/feel';
import { clamp01, createNoiseBuffer, dbToGain, nextVariation, resolvePanDest, schedulePhoneBody } from './synthUtil';

export const P6_PLANT_WEIGHT = 1;
export const PLANT_COOLDOWN_SEC = 0.09;
export const PLANT_MAX_VOICES = 2;

export type CourtSurfaceKind = 'wood' | 'asphalt';
export type PlantGrade = 'perfect' | 'good' | 'early';

export interface PlantEvent {
  surface: CourtSurfaceKind;
  grade: PlantGrade;
  speed01: number;
  kind: 'plant' | 'takeoff';
  actorId?: string;
  pan?: number;
  gainScale?: number;
}

export function plantWeightOn(): boolean {
  try {
    return feel('audio.p6PlantWeight', P6_PLANT_WEIGHT) >= 0.5;
  } catch {
    return P6_PLANT_WEIGHT >= 0.5;
  }
}

const WOOD_RE = /(indoor|gym|hardwood|arena|dojo|wood|court_in)/i;

export function resolveCourtSurface(venueIdOrName?: string | null): CourtSurfaceKind {
  if (typeof venueIdOrName === 'string' && WOOD_RE.test(venueIdOrName)) return 'wood';
  return 'asphalt';
}

interface WoodSpec { bodyStartHz: number; bodyEndHz: number; boardResHz: number; transientHz: number; durMs: number }
interface AsphaltSpec { bodyStartHz: number; bodyEndHz: number; gritHz: number; transientHz: number; durMs: number }

const WOOD_VARS: readonly WoodSpec[] = [
  { bodyStartHz: 195, bodyEndHz: 95, boardResHz: 360, transientHz: 1900, durMs: 95 },
  { bodyStartHz: 182, bodyEndHz: 88, boardResHz: 335, transientHz: 2150, durMs: 88 },
  { bodyStartHz: 208, bodyEndHz: 102, boardResHz: 390, transientHz: 1750, durMs: 102 },
  { bodyStartHz: 174, bodyEndHz: 84, boardResHz: 320, transientHz: 2300, durMs: 82 },
];

const ASPHALT_VARS: readonly AsphaltSpec[] = [
  { bodyStartHz: 160, bodyEndHz: 76, gritHz: 1350, transientHz: 2400, durMs: 72 },
  { bodyStartHz: 148, bodyEndHz: 72, gritHz: 1550, transientHz: 2100, durMs: 66 },
  { bodyStartHz: 172, bodyEndHz: 82, gritHz: 1200, transientHz: 2650, durMs: 78 },
  { bodyStartHz: 154, bodyEndHz: 74, gritHz: 1750, transientHz: 2250, durMs: 68 },
];

export class PlantWeightSynth {
  private readonly lastVar: Record<CourtSurfaceKind, number> = { wood: -1, asphalt: -1 };
  private readonly lastPlayByActor = new Map<string, number>();
  private activeEnds: number[] = [];

  play(
    ctx: AudioContext,
    dest: AudioNode,
    ev: PlantEvent,
    now: number = ctx.currentTime,
    rand: () => number = Math.random,
  ): { variation: number; played: boolean } {
    const t0 = Number.isFinite(now) ? now : ctx.currentTime;
    const actor = ev.actorId ?? 'default';
    const prevT = this.lastPlayByActor.get(actor);
    if (prevT !== undefined && t0 - prevT < PLANT_COOLDOWN_SEC - 1e-6) {
      return { variation: this.lastVar[ev.surface], played: false };
    }

    this.activeEnds = this.activeEnds.filter((end) => end > t0);
    if (this.activeEnds.length >= PLANT_MAX_VOICES) {
      return { variation: this.lastVar[ev.surface], played: false };
    }

    const out = resolvePanDest(ctx, dest, ev.pan);
    const gainScale = typeof ev.gainScale === 'number' && Number.isFinite(ev.gainScale) ? Math.max(0, ev.gainScale) : 1;
    const scale = (0.65 + 0.35 * clamp01(ev.speed01)) * gainScale;

    if (ev.kind === 'takeoff') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, t0);
      osc.frequency.exponentialRampToValueAtTime(250, t0 + 0.055);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(Math.max(0.0001, 0.16 * scale), t0 + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.06);
      osc.connect(g).connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.07);

      const ns = ctx.createBufferSource();
      ns.buffer = createNoiseBuffer(ctx, 0.08, 'white', 3101);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 900;
      bp.Q.value = 1.6;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, t0);
      ng.gain.linearRampToValueAtTime(Math.max(0.0001, 0.08 * scale), t0 + 0.004);
      ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05);
      ns.connect(bp).connect(ng).connect(out);
      ns.start(t0);
      ns.stop(t0 + 0.06);

      this.lastPlayByActor.set(actor, t0);
      this.activeEnds.push(t0 + 0.07);
      return { variation: 0, played: true };
    }

    const variation = nextVariation(this.lastVar[ev.surface], 4, rand);
    this.lastVar[ev.surface] = variation;

    const earlyBodyScale = ev.grade === 'early' ? dbToGain(-2.5) : 1;

    if (ev.surface === 'wood') {
      const v = WOOD_VARS[variation];
      const durSec = v.durMs / 1000;
      // Layer 1: Step compression body + phone body
      schedulePhoneBody(ctx, out, t0, v.bodyStartHz, v.bodyEndHz, durSec, 0.28 * scale * earlyBodyScale);

      // Layer 2: Hardwood board resonance
      const resSrc = ctx.createBufferSource();
      resSrc.buffer = createNoiseBuffer(ctx, 0.1, 'pink', 3102);
      const resBp = ctx.createBiquadFilter();
      resBp.type = 'bandpass';
      resBp.frequency.value = v.boardResHz;
      resBp.Q.value = 4.5;
      const resG = ctx.createGain();
      resG.gain.setValueAtTime(0.0001, t0);
      resG.gain.linearRampToValueAtTime(Math.max(0.0001, 0.14 * scale), t0 + 0.002);
      resG.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.045);
      resSrc.connect(resBp).connect(resG).connect(out);
      resSrc.start(t0);
      resSrc.stop(t0 + 0.055);

      // Layer 3: Sole slap transient
      const slapSrc = ctx.createBufferSource();
      slapSrc.buffer = createNoiseBuffer(ctx, 0.06, 'white', 3103);
      const slapBp = ctx.createBiquadFilter();
      slapBp.type = 'bandpass';
      slapBp.frequency.value = v.transientHz;
      slapBp.Q.value = 1.8;
      const slapG = ctx.createGain();
      slapG.gain.setValueAtTime(0.0001, t0);
      slapG.gain.linearRampToValueAtTime(Math.max(0.0001, 0.18 * scale), t0 + 0.0015);
      slapG.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.024);
      slapSrc.connect(slapBp).connect(slapG).connect(out);
      slapSrc.start(t0);
      slapSrc.stop(t0 + 0.032);
    } else {
      const v = ASPHALT_VARS[variation];
      const durSec = v.durMs / 1000;
      // Layer 1: Dense concrete thud + phone body
      schedulePhoneBody(ctx, out, t0, v.bodyStartHz, v.bodyEndHz, durSec, 0.30 * scale * earlyBodyScale);

      // Layer 2: Grit scrape
      const gritSrc = ctx.createBufferSource();
      gritSrc.buffer = createNoiseBuffer(ctx, 0.1, 'white', 3104);
      const gritBp = ctx.createBiquadFilter();
      gritBp.type = 'bandpass';
      gritBp.frequency.value = v.gritHz;
      gritBp.Q.value = 1.4;
      const gritG = ctx.createGain();
      gritG.gain.setValueAtTime(0.0001, t0);
      gritG.gain.linearRampToValueAtTime(Math.max(0.0001, 0.16 * scale), t0 + 0.002);
      gritG.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05);
      gritSrc.connect(gritBp).connect(gritG).connect(out);
      gritSrc.start(t0);
      gritSrc.stop(t0 + 0.06);

      // Layer 3: Rubber bite
      const biteSrc = ctx.createBufferSource();
      biteSrc.buffer = createNoiseBuffer(ctx, 0.05, 'white', 3105);
      const biteHp = ctx.createBiquadFilter();
      biteHp.type = 'highpass';
      biteHp.frequency.value = v.transientHz;
      const biteG = ctx.createGain();
      biteG.gain.setValueAtTime(0.0001, t0);
      biteG.gain.linearRampToValueAtTime(Math.max(0.0001, 0.14 * scale), t0 + 0.0015);
      biteG.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.018);
      biteSrc.connect(biteHp).connect(biteG).connect(out);
      biteSrc.start(t0);
      biteSrc.stop(t0 + 0.026);
    }

    // Grade modifiers
    if (ev.grade === 'perfect') {
      const sqSrc = ctx.createBufferSource();
      sqSrc.buffer = createNoiseBuffer(ctx, 0.1, 'white', 3106);
      const sqBp = ctx.createBiquadFilter();
      sqBp.type = 'bandpass';
      sqBp.Q.value = 10;
      sqBp.frequency.setValueAtTime(2400, t0 + 0.004);
      sqBp.frequency.linearRampToValueAtTime(2620, t0 + 0.079);
      const sqG = ctx.createGain();
      sqG.gain.setValueAtTime(0.0001, t0 + 0.004);
      sqG.gain.linearRampToValueAtTime(Math.max(0.0001, 0.11 * scale), t0 + 0.01);
      sqG.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.079);
      sqSrc.connect(sqBp).connect(sqG).connect(out);
      sqSrc.start(t0 + 0.004);
      sqSrc.stop(t0 + 0.085);
    } else if (ev.grade === 'early') {
      const scSrc = ctx.createBufferSource();
      scSrc.buffer = createNoiseBuffer(ctx, 0.13, 'pink', 3107);
      const scBp = ctx.createBiquadFilter();
      scBp.type = 'bandpass';
      scBp.Q.value = 2.0;
      scBp.frequency.value = 1150;
      const scG = ctx.createGain();
      scG.gain.setValueAtTime(0.0001, t0);
      scG.gain.linearRampToValueAtTime(Math.max(0.0001, 0.15 * scale), t0 + 0.006);
      scG.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.105);
      scSrc.connect(scBp).connect(scG).connect(out);
      scSrc.start(t0);
      scSrc.stop(t0 + 0.115);
    }

    this.lastPlayByActor.set(actor, t0);
    this.activeEnds.push(t0 + 0.11);
    return { variation, played: true };
  }

  reset(): void {
    this.lastVar.wood = -1;
    this.lastVar.asphalt = -1;
    this.lastPlayByActor.clear();
    this.activeEnds = [];
  }
}
