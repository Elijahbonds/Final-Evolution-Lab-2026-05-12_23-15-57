/**
 * #35 Crowd swell and dynamic music (behind `audio.p6CrowdMusicDyn`, default 0).
 * Smooth WebAudio setTargetAtTime ramps (zero step jumps) + hysteresis-guarded
 * calm <-> intense music state machine.
 */
import { feel } from '@/lib/feel-panel/feel';
import { clamp01 } from './synthUtil';

export const P6_CROWD_MUSIC_DYN = 0;
export type MusicIntensityState = 'calm' | 'intense';

export interface GameTensionInput {
  momentum01: number;
  runStreak: number;
  closeFinish: boolean;
  bigPlayPulse?: number;
  reducedMotion?: boolean;
}

export interface CrowdMusicSnapshot {
  crowdLevel01: number;
  crowdFilterHz: number;
  musicState: MusicIntensityState;
  musicToneHz: number;
  intenseLayerGain: number;
}

export function crowdMusicDynOn(): boolean {
  try {
    return feel('audio.p6CrowdMusicDyn', P6_CROWD_MUSIC_DYN) >= 0.5;
  } catch {
    return P6_CROWD_MUSIC_DYN >= 0.5;
  }
}

export class CrowdMusicDirector {
  private pulse = 0;
  private freshPulse = false;
  private crowdLevel01 = 0.25;
  private prevCrowdLevel01 = 0.25;
  private musicState: MusicIntensityState = 'calm';
  private aboveEnterSec = 0;
  private belowExitSec = 0;
  private intenseLayerGain = 0;

  triggerBigPlay(strength01 = 0.35): void {
    const s = clamp01(strength01);
    if (s > this.pulse) {
      this.pulse = s;
      this.freshPulse = true;
    }
  }

  step(dt: number, input: GameTensionInput): CrowdMusicSnapshot {
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
    if (typeof input.bigPlayPulse === 'number' && Number.isFinite(input.bigPlayPulse) && input.bigPlayPulse > 0) {
      this.triggerBigPlay(input.bigPlayPulse);
    }

    if (safeDt > 0 && this.pulse > 0) {
      this.pulse *= Math.exp(-safeDt / 2.4);
      if (this.pulse < 1e-4) this.pulse = 0;
    }

    const streakBoost = Math.min(0.25, Math.max(0, (input.runStreak || 0) - 1) * 0.08);
    const closeBoost = input.closeFinish ? 0.22 : 0;
    let raw = clamp01(0.25 + 0.35 * clamp01(input.momentum01) + streakBoost + closeBoost + this.pulse);
    if (input.reducedMotion) raw = Math.min(raw, 0.55);

    this.prevCrowdLevel01 = this.crowdLevel01;
    const tau = raw > this.crowdLevel01 ? (this.freshPulse ? 0.22 : 0.55) : 1.35;
    if (safeDt > 0) {
      const alpha = 1 - Math.exp(-safeDt / tau);
      this.crowdLevel01 += (raw - this.crowdLevel01) * alpha;
    }

    // Hysteresis-guarded calm <-> intense state machine
    if (this.musicState === 'calm') {
      this.belowExitSec = 0;
      if (input.closeFinish && !input.reducedMotion) {
        this.musicState = 'intense';
        this.aboveEnterSec = 0;
      } else if (raw >= 0.62) {
        this.aboveEnterSec += safeDt;
        if (this.aboveEnterSec >= 0.8 - 1e-6) {
          this.musicState = 'intense';
          this.aboveEnterSec = 0;
        }
      } else {
        this.aboveEnterSec = 0;
      }
    } else {
      this.aboveEnterSec = 0;
      if (raw <= 0.38 && !input.closeFinish) {
        this.belowExitSec += safeDt;
        if (this.belowExitSec >= 3.0 - 1e-6) {
          this.musicState = 'calm';
          this.belowExitSec = 0;
        }
      } else {
        this.belowExitSec = 0;
      }
    }

    const targetIntense = this.musicState === 'intense' ? 1 : 0;
    if (safeDt > 0) {
      const a = 1 - Math.exp(-safeDt / 0.55);
      this.intenseLayerGain += (targetIntense - this.intenseLayerGain) * a;
    }

    return {
      crowdLevel01: this.crowdLevel01,
      crowdFilterHz: 550 + 600 * this.crowdLevel01,
      musicState: this.musicState,
      musicToneHz: this.musicState === 'intense' ? 9500 : 1100,
      intenseLayerGain: this.intenseLayerGain,
    };
  }

  applyToAudio(
    ctx: AudioContext,
    nodes: {
      crowdGain?: GainNode | null;
      crowdBaseGain?: number;
      crowdFilter?: BiquadFilterNode | null;
      musicTone?: BiquadFilterNode | null;
      intenseGain?: GainNode | null;
    },
  ): void {
    const t = ctx.currentTime;
    const rising = this.crowdLevel01 >= this.prevCrowdLevel01;
    const crowdTau = this.freshPulse ? 0.22 : rising ? 0.55 : 1.35;
    this.freshPulse = false;

    if (nodes.crowdGain) {
      const base = typeof nodes.crowdBaseGain === 'number' && Number.isFinite(nodes.crowdBaseGain)
        ? nodes.crowdBaseGain
        : 0.05;
      nodes.crowdGain.gain.setTargetAtTime(base * (0.35 + this.crowdLevel01 * 2.15), t, crowdTau);
    }
    if (nodes.crowdFilter) {
      nodes.crowdFilter.frequency.setTargetAtTime(550 + 600 * this.crowdLevel01, t, 0.6);
    }
    if (nodes.musicTone) {
      nodes.musicTone.frequency.setTargetAtTime(this.musicState === 'intense' ? 9500 : 1100, t, 0.45);
    }
    if (nodes.intenseGain) {
      nodes.intenseGain.gain.setTargetAtTime(this.musicState === 'intense' ? 1.0 : 0.0001, t, 0.55);
    }
  }

  reset(): void {
    this.pulse = 0;
    this.freshPulse = false;
    this.crowdLevel01 = 0.25;
    this.prevCrowdLevel01 = 0.25;
    this.musicState = 'calm';
    this.aboveEnterSec = 0;
    this.belowExitSec = 0;
    this.intenseLayerGain = 0;
  }
}
