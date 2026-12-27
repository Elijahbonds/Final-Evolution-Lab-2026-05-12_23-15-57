/**
 * FEL Quality Phase 3 Slice 2 (#67) — Light-burst KO dissolve & stagger aura pop.
 * Pure TypeScript (zero Babylon imports). Removes lingering KO bodies under CC-2.
 */
import type { ActorId } from '../contracts';
import { KO_DISSOLVE_SEC, KO_MOTES_SEC, KO_STARLIGHT_HEX, STAGGER_POP_SEC } from './barsTuning';

export interface KoDissolveFrame {
  scale: number;
  opacity: number;
  hideRoot: boolean;
  motesActive: boolean;
  steadyRing: boolean;
  flash: boolean;
  colorHex: string;
}

export class KoBurstTracker {
  private readonly koElapsed = new Map<ActorId, number>();
  private readonly staggerPop = new Map<ActorId, number>();
  private readonly prevStaggered = new Set<ActorId>();

  onKo(actorId: ActorId): void {
    if (!this.koElapsed.has(actorId)) this.koElapsed.set(actorId, 0);
  }

  /** Advance dissolve for a KO'd monster/boss. Never tips the body to lie down; hides root within 0.6 s (<= 1.0 s). */
  stepKo(actorId: ActorId, dtSec: number, reducedMotion: boolean): KoDissolveFrame {
    const prev = this.koElapsed.get(actorId) ?? 0;
    const next = prev + Math.max(0, dtSec);
    this.koElapsed.set(actorId, next);
    const fade01 = Math.min(1, next / KO_DISSOLVE_SEC);
    const hideRoot = next >= KO_DISSOLVE_SEC;
    return {
      scale: hideRoot ? 0 : Math.max(0.05, 1 - fade01 * 0.95),
      opacity: hideRoot ? 0 : Math.max(0, 1 - fade01),
      hideRoot,
      motesActive: !reducedMotion && next < KO_DISSOLVE_SEC + KO_MOTES_SEC,
      steadyRing: reducedMotion && next < KO_DISSOLVE_SEC,
      flash: false,
      colorHex: KO_STARLIGHT_HEX,
    };
  }

  /** Fires one stagger aura pop (200 ms) on the transition into stagger (poise break or parry stagger). */
  stepStaggerPop(actorId: ActorId, isStaggered: boolean, dtSec: number, reducedMotion: boolean): { active: boolean; flash: boolean; steadyRing: boolean } {
    const was = this.prevStaggered.has(actorId);
    if (isStaggered && !was) {
      this.prevStaggered.add(actorId);
      this.staggerPop.set(actorId, 0);
    } else if (!isStaggered && was) {
      this.prevStaggered.delete(actorId);
    }
    const cur = this.staggerPop.get(actorId);
    if (cur === undefined) return { active: false, flash: false, steadyRing: false };
    const next = cur + Math.max(0, dtSec);
    if (next >= STAGGER_POP_SEC) {
      this.staggerPop.delete(actorId);
      return { active: false, flash: false, steadyRing: false };
    }
    this.staggerPop.set(actorId, next);
    return {
      active: true,
      flash: !reducedMotion && cur < 0.06,
      steadyRing: reducedMotion,
    };
  }

  forget(actorId: ActorId): void {
    this.koElapsed.delete(actorId);
    this.staggerPop.delete(actorId);
    this.prevStaggered.delete(actorId);
  }

  clear(): void {
    this.koElapsed.clear();
    this.staggerPop.clear();
    this.prevStaggered.clear();
  }
}
