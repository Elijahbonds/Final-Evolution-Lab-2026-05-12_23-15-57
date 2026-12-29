/**
 * FEL Quality Phase 3 Slice 2 (#18) — Guard + Heavy tier selection & 0.15 s guard-release Heavy buffer.
 * Pure TypeScript (zero Babylon imports).
 */
import { DRIVE_MAX, DRIVE_SEGMENT, FINISHER_HP_THRESHOLD, GUARD_RELEASE_BUFFER_SEC, ULTIMATE_AREA_RANGE_M, ULTIMATE_HOLD_SEC } from './barsTuning';

export type DriveTier = 'special' | 'finisher' | 'ultimate';

export interface DriveTierPick {
  tier: DriveTier;
  segments: 1 | 2 | 3;
  damageScale: number;
  finisher: boolean;
  areaRangeM: number;
  moveId: 'SP-01' | 'FN-01' | 'UL-01';
}

export interface TierTargetInfo {
  hpCur: number;
  hpMax: number;
  poiseBroken: boolean;
  isBoss: boolean;
  bossPhaseIframe?: boolean;
}

export function isFinisherAllowed(drive: number, target: TierTargetInfo | null): boolean {
  if (!target || target.hpCur <= 0) return false;
  if (target.bossPhaseIframe) return false;
  if (drive + 1e-6 < 2 * DRIVE_SEGMENT) return false;
  const hp01 = target.hpCur / Math.max(1, target.hpMax);
  return hp01 <= FINISHER_HP_THRESHOLD + 1e-9 || target.poiseBroken;
}

/**
 * Pick the highest allowed Guard + Heavy tier.
 * - Heavy from a hang stays the plunge (returns null).
 * - Ultimate: Heavy held >= 0.6 s with full Drive (3 segments).
 * - Finisher: >= 2 segments AND locked target <= 25% HP or poise-broken (boss phase i-frames refuse with no spend).
 * - Special: >= 1 segment (damage x1.5 before caps).
 */
export function pickDriveTier(opts: {
  drive: number;
  canSpend: (segments: 1 | 2 | 3) => boolean;
  heavyHeldSec: number;
  lockedTarget: TierTargetInfo | null;
  inHang?: boolean;
}): DriveTierPick | null {
  if (opts.inHang) return null;
  if (opts.heavyHeldSec >= ULTIMATE_HOLD_SEC - 1e-9 && opts.drive + 1e-6 >= DRIVE_MAX && opts.canSpend(3)) {
    return { tier: 'ultimate', segments: 3, damageScale: 2.0, finisher: false, areaRangeM: ULTIMATE_AREA_RANGE_M, moveId: 'UL-01' };
  }
  if (isFinisherAllowed(opts.drive, opts.lockedTarget) && opts.canSpend(2)) {
    return { tier: 'finisher', segments: 2, damageScale: 2.5, finisher: true, areaRangeM: 0, moveId: 'FN-01' };
  }
  if (opts.drive + 1e-6 >= DRIVE_SEGMENT && opts.canSpend(1)) {
    return { tier: 'special', segments: 1, damageScale: 1.5, finisher: false, areaRangeM: 0, moveId: 'SP-01' };
  }
  return null;
}

/** Tracks Guard+Heavy hold timing and the 0.15 s buffered Heavy on guard release when no tier fires. */
export class GuardHeavyBuffer {
  private heavyHeldWhileGuarding = false;
  private holdSec = 0;
  private bufferedHeavyAtSec = -Infinity;
  /** lane/open-fire: seconds the heavy has been held with the guard up. */
  get heldSec(): number { return this.holdSec; }

  onHeavyPressWhileGuard(nowSec: number): void {
    this.heavyHeldWhileGuarding = true;
    this.holdSec = 0;
    this.bufferedHeavyAtSec = nowSec;
  }

  tick(dtSec: number, guardHeld: boolean, heavyHeld: boolean): { holdSec: number; holding: boolean } {
    if (this.heavyHeldWhileGuarding && guardHeld && heavyHeld) {
      this.holdSec += Math.max(0, dtSec);
      return { holdSec: this.holdSec, holding: true };
    }
    return { holdSec: this.holdSec, holding: false };
  }

  consumeHold(): number {
    const h = this.holdSec;
    this.heavyHeldWhileGuarding = false;
    this.holdSec = 0;
    return h;
  }

  clearBuffer(): void {
    this.bufferedHeavyAtSec = -Infinity;
  }

  /** Returns true if a buffered Heavy should fire on guard release within 0.15 s. */
  shouldFireBufferedOnGuardRelease(nowSec: number): boolean {
    if (nowSec - this.bufferedHeavyAtSec <= GUARD_RELEASE_BUFFER_SEC + 1e-9) {
      this.bufferedHeavyAtSec = -Infinity;
      this.heavyHeldWhileGuarding = false;
      this.holdSec = 0;
      return true;
    }
    this.heavyHeldWhileGuarding = false;
    this.holdSec = 0;
    return false;
  }
}
