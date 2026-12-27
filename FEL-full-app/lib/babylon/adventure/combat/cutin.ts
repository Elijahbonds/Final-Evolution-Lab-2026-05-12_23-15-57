/**
 * FEL Quality Phase 3 Slice 2 (#18) — Cut-in hook & in-engine camera push-in fallback.
 * Pure TypeScript (zero Babylon imports, zero network calls, zero clip loading).
 */
import type { ActorId } from '../contracts';
import type { DriveTier } from './tiers';

export type CutinMoveId = 'SP-01' | 'SP-02' | 'SP-03' | 'FN-01' | 'FN-02' | 'FN-03' | 'UL-01';

export interface CutinRequest {
  tier: DriveTier;
  actorId: ActorId;
  targetId: ActorId | null;
  moveId: CutinMoveId;
}

export interface CutinDone {
  reason: 'ended' | 'skipped' | 'missing' | 'error';
}

export const CUTIN_BUDGET_SEC: Readonly<Record<DriveTier, number>> = {
  special: 1.0,
  finisher: 2.0,
  ultimate: 3.0,
};

export const CUTIN_SLOWMO_SCALE = 0.28;
export const CUTIN_SKIP_AFTER_SEC = 0.4;
export const CUTIN_IFRAME_EXTRA_SEC = 0.3;
export const CUTIN_SPECIAL_COOLDOWN_SEC = 8.0;

export const CUTIN_BANNER_LABEL: Readonly<Record<DriveTier, string>> = {
  special: 'SPECIAL',
  finisher: 'FINISHER',
  ultimate: 'ULTIMATE',
};

export interface ActivePushIn {
  tier: DriveTier;
  actorId: ActorId;
  targetId: ActorId | null;
  moveId: CutinMoveId;
  elapsedSec: number;
  budgetSec: number;
  hideBars: boolean;
  iframeTotalSec: number;
  worldTimeScale: number;
}

export interface CutinStartResult {
  requested: CutinRequest | null;
  presenterDone: CutinDone | null;
  pushIn: ActivePushIn | null;
  reducedBanner: string | null;
  landHitNow: boolean;
  iframeSec: number;
}

export class CutinController {
  private active: ActivePushIn | null = null;
  private lastSpecialAtSec = -Infinity;
  private reducedBannerText: string | null = null;
  private reducedBannerSec = 0;

  get current(): ActivePushIn | null { return this.active; }
  get barsHidden(): boolean { return this.active ? this.active.hideBars : false; }
  get banner(): string | null { return this.reducedBannerText; }

  /**
   * Request a cut-in for a confirmed tier move.
   * - Reduced motion: NO `cutin:request`, NO push-in, NO slow-mo; steady aura banner + immediate hit.
   * - Full motion: presenter has no clip mapped -> answers `'missing'` -> starts in-engine push-in fallback.
   * - At most one push-in at a time; specials respect 8 s cooldown.
   */
  trigger(opts: {
    tier: DriveTier;
    actorId: ActorId;
    targetId: ActorId | null;
    moveId?: CutinMoveId;
    nowSec: number;
    reducedMotion: boolean;
  }): CutinStartResult {
    const moveId: CutinMoveId = opts.moveId ?? (opts.tier === 'special' ? 'SP-01' : opts.tier === 'finisher' ? 'FN-01' : 'UL-01');
    if (opts.reducedMotion) {
      this.reducedBannerText = CUTIN_BANNER_LABEL[opts.tier];
      this.reducedBannerSec = 0.6;
      return {
        requested: null,
        presenterDone: null,
        pushIn: null,
        reducedBanner: this.reducedBannerText,
        landHitNow: true,
        iframeSec: CUTIN_IFRAME_EXTRA_SEC,
      };
    }

    const req: CutinRequest = { tier: opts.tier, actorId: opts.actorId, targetId: opts.targetId, moveId };
    // Slice 2 never loads or generates external clips; presenter answers 'missing' immediately.
    const presenterDone: CutinDone = { reason: 'missing' };

    if (this.active) {
      return { requested: req, presenterDone, pushIn: null, reducedBanner: null, landHitNow: true, iframeSec: CUTIN_IFRAME_EXTRA_SEC };
    }
    if (opts.tier === 'special' && opts.nowSec - this.lastSpecialAtSec < CUTIN_SPECIAL_COOLDOWN_SEC) {
      return { requested: req, presenterDone, pushIn: null, reducedBanner: null, landHitNow: true, iframeSec: CUTIN_IFRAME_EXTRA_SEC };
    }
    if (opts.tier === 'special') this.lastSpecialAtSec = opts.nowSec;

    const budgetSec = CUTIN_BUDGET_SEC[opts.tier];
    const iframeTotalSec = budgetSec + CUTIN_IFRAME_EXTRA_SEC;
    this.active = {
      tier: opts.tier,
      actorId: opts.actorId,
      targetId: opts.targetId,
      moveId,
      elapsedSec: 0,
      budgetSec,
      hideBars: opts.tier === 'finisher' || opts.tier === 'ultimate',
      iframeTotalSec,
      worldTimeScale: CUTIN_SLOWMO_SCALE,
    };
    return { requested: req, presenterDone, pushIn: this.active, reducedBanner: null, landHitNow: false, iframeSec: iframeTotalSec };
  }

  /** Advance active push-in; returns true on the frame the push-in ends and the tier hit should land. */
  tick(dtSec: number): { ended: boolean; reason: CutinDone['reason'] | null } {
    if (this.reducedBannerSec > 0) {
      this.reducedBannerSec = Math.max(0, this.reducedBannerSec - Math.max(0, dtSec));
      if (this.reducedBannerSec === 0) this.reducedBannerText = null;
    }
    if (!this.active) return { ended: false, reason: null };
    this.active.elapsedSec += Math.max(0, dtSec);
    if (this.active.elapsedSec >= this.active.budgetSec) {
      this.active = null;
      return { ended: true, reason: 'ended' };
    }
    return { ended: false, reason: null };
  }

  /** Any button skips only after 0.4 s; returns true when skipped (hit lands at once, camera restores). */
  trySkip(): boolean {
    if (!this.active) return false;
    if (this.active.elapsedSec < CUTIN_SKIP_AFTER_SEC - 1e-9) return false;
    this.active = null;
    return true;
  }

  /** Cancel cleanly on pause or dispose (restores camera & bars). */
  cancel(): void {
    this.active = null;
    this.reducedBannerText = null;
    this.reducedBannerSec = 0;
  }
}
