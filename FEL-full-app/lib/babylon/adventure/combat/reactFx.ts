/**
 * FEL Quality Phase 3 Slice 2 (#16) — Per-hit-type reaction classifier & stagger/knockdown state.
 * Pure TypeScript (zero Babylon imports). All shapes geometric (CC-1, CC-3).
 */
import type { ActorId, DamageEvent } from '../contracts';

export type ReactEffectKind = 'light' | 'heavy' | 'launch' | 'guardBreak' | 'parried' | 'blocked';

export interface ReactEffectSpec {
  kind: ReactEffectKind;
  durationSec: number;
  ringFromM: number;
  ringToM: number;
  slashArc: boolean;
  shatterArcs: number;
  upwardColumn: boolean;
  sparkScale: number;
  cameraShake: number;
  flash: boolean;
}

export function classifyHitReaction(e: DamageEvent, reducedMotion: boolean): ReactEffectSpec {
  if (e.outcome === 'guardBreak') {
    return {
      kind: 'guardBreak',
      durationSec: 0.24,
      ringFromM: 0.45,
      ringToM: 1.35,
      slashArc: false,
      shatterArcs: 6,
      upwardColumn: false,
      sparkScale: 1.2,
      cameraShake: 0,
      flash: false,
    };
  }
  if (e.outcome === 'parried') {
    return {
      kind: 'parried',
      durationSec: 0.22,
      ringFromM: 0.6,
      ringToM: 1.6,
      slashArc: false,
      shatterArcs: 0,
      upwardColumn: false,
      sparkScale: 1.8,
      cameraShake: 0,
      flash: false,
    };
  }
  if (e.outcome === 'blocked') {
    return {
      kind: 'blocked',
      durationSec: 0.12,
      ringFromM: 0.35,
      ringToM: 0.65,
      slashArc: false,
      shatterArcs: 0,
      upwardColumn: false,
      sparkScale: 0.6,
      cameraShake: 0,
      flash: false,
    };
  }
  if (e.launch) {
    return {
      kind: 'launch',
      durationSec: 0.22,
      ringFromM: 0.35,
      ringToM: 1.0,
      slashArc: false,
      shatterArcs: 0,
      upwardColumn: !reducedMotion,
      sparkScale: 1.15,
      cameraShake: 0,
      flash: false,
    };
  }
  if (e.amount >= 20 || e.finisher) {
    return {
      kind: 'heavy',
      durationSec: 0.18,
      ringFromM: 0.4,
      ringToM: 1.2,
      slashArc: false,
      shatterArcs: 0,
      upwardColumn: false,
      sparkScale: e.finisher ? 1.6 : 1.35,
      cameraShake: 0,
      flash: false,
    };
  }
  return {
    kind: 'light',
    durationSec: 0.12,
    ringFromM: 0.3,
    ringToM: 0.65,
    slashArc: !reducedMotion,
    shatterArcs: 0,
    upwardColumn: false,
    sparkScale: 0.85,
    cameraShake: 0,
    flash: false,
  };
}

export interface StaggerVisualState {
  staggerRing: boolean;
  knockdownTip: boolean;
}

/**
 * Compute read-only stagger & knockdown visual state for an actor.
 * Stagger ring lasts strictly while alive and `stunSec > 0`.
 * Knockdown tip applies only while alive and knocked down (never fights KO tip).
 */
export function staggerVisualFor(opts: { alive: boolean; stunSec: number; knockedDown: boolean }): StaggerVisualState {
  if (!opts.alive || opts.stunSec <= 0) return { staggerRing: false, knockdownTip: false };
  return { staggerRing: true, knockdownTip: opts.knockedDown };
}

export class KnockdownTracker {
  private readonly downUntilStunClear = new Set<ActorId>();

  markSlam(actorId: ActorId): void {
    this.downUntilStunClear.add(actorId);
  }

  isKnockedDown(actorId: ActorId, alive: boolean, stunSec: number): boolean {
    if (!alive || stunSec <= 0) {
      this.downUntilStunClear.delete(actorId);
      return false;
    }
    return this.downUntilStunClear.has(actorId);
  }

  clear(): void {
    this.downUntilStunClear.clear();
  }
}
