/**
 * FEL Quality Phase 3 Slice 2 (#17) — Lock-on distance readout, combo tracker, hit popups, perfect-block state.
 * Pure TypeScript (zero Babylon imports).
 */
import type { ActorId, DamageEvent } from '../contracts';
import { LOCK_COMBO_WINDOW_SEC, LOCK_MAX_RANGE_M, LOCK_POPUP_MAX, PERFECT_BLOCK_RING_SEC } from './barsTuning';

/** Horizontal distance rounded to whole metres, e.g. `LOCK: 8m`. Returns null when unlocked or behind camera. */
export function formatLockDistance(
  playerPos: { x: number; z: number },
  targetPos: { x: number; z: number },
  opts: { hardLocked: boolean; inFrontOfCamera?: boolean },
): string | null {
  if (!opts.hardLocked) return null;
  if (opts.inFrontOfCamera === false) return null;
  const dist = Math.hypot(targetPos.x - playerPos.x, targetPos.z - playerPos.z);
  const rounded = Math.min(LOCK_MAX_RANGE_M, Math.max(0, Math.round(dist)));
  return `LOCK: ${rounded}m`;
}

export interface HitPopupItem {
  id: number;
  text: string;
  scale: number;
  ageSec: number;
  ttlSec: number;
  reducedMotion: boolean;
  targetId: ActorId;
}

export class HitPopupPool {
  private readonly items: HitPopupItem[] = [];
  private nextId = 1;

  pushFromDamage(e: DamageEvent, localPlayerId: ActorId | null, reducedMotion: boolean): HitPopupItem | null {
    if (!localPlayerId) return null;
    let text: string | null = null;
    let scale = 1.0;
    if (e.outcome === 'parried' && e.targetId === localPlayerId) {
      text = 'PERFECT';
      scale = 1.35;
    } else if (e.sourceId === localPlayerId) {
      if (e.outcome === 'blocked') { text = 'BLOCK'; scale = 1.0; }
      else if (e.outcome === 'guardBreak') { text = 'GUARD BREAK'; scale = 1.25; }
      else if (e.outcome === 'hit' && e.amount > 0) {
        text = `${Math.round(e.amount)}`;
        scale = e.finisher ? 1.5 : e.amount >= 20 ? 1.25 : 1.0;
      }
    }
    if (!text) return null;
    if (this.items.length >= LOCK_POPUP_MAX) this.items.shift();
    const item: HitPopupItem = {
      id: this.nextId++,
      text,
      scale,
      ageSec: 0,
      ttlSec: 0.75,
      reducedMotion,
      targetId: e.outcome === 'parried' ? e.targetId : e.targetId,
    };
    this.items.push(item);
    return item;
  }

  tick(dtSec: number): void {
    const dt = Math.max(0, dtSec);
    for (let i = this.items.length - 1; i >= 0; i--) {
      this.items[i].ageSec += dt;
      if (this.items[i].ageSec >= this.items[i].ttlSec) this.items.splice(i, 1);
    }
  }

  list(): readonly HitPopupItem[] {
    return this.items;
  }

  clear(): void {
    this.items.length = 0;
  }
}

export class ViewComboCounter {
  count = 0;
  remainingSec = 0;

  onLandedHit(): void {
    this.count += 1;
    this.remainingSec = LOCK_COMBO_WINDOW_SEC;
  }

  tick(dtSec: number): void {
    if (this.remainingSec <= 0) return;
    this.remainingSec = Math.max(0, this.remainingSec - Math.max(0, dtSec));
    if (this.remainingSec === 0) this.count = 0;
  }

  get visible(): boolean {
    return this.count >= 2 && this.remainingSec > 0;
  }

  get label(): string | null {
    return this.visible ? `${this.count} HITS` : null;
  }

  get decay01(): number {
    return this.visible ? Math.max(0, Math.min(1, this.remainingSec / LOCK_COMBO_WINDOW_SEC)) : 0;
  }

  reset(): void {
    this.count = 0;
    this.remainingSec = 0;
  }
}

export interface PerfectBlockRing {
  active: boolean;
  radiusM: number;
  flash: boolean;
}

export class PerfectBlockTracker {
  private elapsedSec = -1;

  trigger(): void {
    this.elapsedSec = 0;
  }

  tick(dtSec: number, reducedMotion: boolean): PerfectBlockRing {
    if (this.elapsedSec < 0) return { active: false, radiusM: 0, flash: false };
    const t01 = Math.min(1, this.elapsedSec / PERFECT_BLOCK_RING_SEC);
    const ring: PerfectBlockRing = {
      active: true,
      radiusM: reducedMotion ? 1.1 : 0.6 + (1.6 - 0.6) * t01,
      flash: !reducedMotion && this.elapsedSec < 0.06,
    };
    this.elapsedSec += Math.max(0, dtSec);
    if (this.elapsedSec >= PERFECT_BLOCK_RING_SEC) this.elapsedSec = -1;
    return ring;
  }

  reset(): void {
    this.elapsedSec = -1;
  }
}
