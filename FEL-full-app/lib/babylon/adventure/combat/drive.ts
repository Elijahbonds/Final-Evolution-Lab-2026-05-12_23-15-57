/**
 * FEL Quality Phase 3 Slice 2 (#18) — Combat-owned Drive meter (pure, zero Babylon imports).
 * Keyed by actor id; never writes `stats.special`.
 */
import type { ActorId } from '../contracts';
import { DRIVE_MAX, DRIVE_SEGMENT } from './barsTuning';

export const DRIVE_GAINS = {
  cleanLight: 4,
  cleanHeavy: 7,
  comboBonus: 2,
  parry: 6,
  perfectDodge: 5,
  takeCleanHit: 2,
  blocked: 0,
} as const;

export const DRIVE_DECAY_DELAY_SEC = 6.0;
export const DRIVE_DECAY_PER_SEC = 3.0;
export const DRIVE_REPEAT_WINDOW_SEC = 1.5;
export const DRIVE_SPEND_LOCKOUT_SEC = 1.0;

interface RepeatEntry {
  key: string;
  count: number;
  atSec: number;
}

interface DriveEntry {
  value: number;
  seeded: boolean;
  lastGainSec: number;
  lockoutSec: number;
  repeat: RepeatEntry | null;
}

export class DriveStore {
  private readonly map = new Map<ActorId, DriveEntry>();

  private entry(id: ActorId): DriveEntry {
    let e = this.map.get(id);
    if (!e) {
      e = { value: 0, seeded: false, lastGainSec: -Infinity, lockoutSec: 0, repeat: null };
      this.map.set(id, e);
    }
    return e;
  }

  /** Seed once at fight start from `stats.special` (0..1 -> 0..100). Never writes `stats.special`. */
  seedFromSpecial(id: ActorId, special01: number, nowSec = 0): number {
    const e = this.entry(id);
    if (e.seeded) return e.value;
    e.seeded = true;
    const clamped = Number.isFinite(special01) ? Math.max(0, Math.min(1, special01)) : 0;
    e.value = Math.min(DRIVE_MAX, clamped * DRIVE_MAX);
    if (e.value > 0) e.lastGainSec = nowSec;
    return e.value;
  }

  valueOf(id: ActorId): number {
    return this.map.get(id)?.value ?? 0;
  }

  segmentsOf(id: ActorId): number {
    return Math.floor((this.valueOf(id) + 1e-6) / DRIVE_SEGMENT);
  }

  canSpend(id: ActorId, segments: 1 | 2 | 3): boolean {
    const e = this.map.get(id);
    if (!e || e.lockoutSec > 0) return false;
    return e.value + 1e-6 >= segments * DRIVE_SEGMENT;
  }

  /** Spends `segments` of Drive (even if the tier move whiffs) and applies 1.0 s lockout. */
  spend(id: ActorId, segments: 1 | 2 | 3): boolean {
    const e = this.entry(id);
    if (e.lockoutSec > 0) return false;
    const cost = segments === 3 ? DRIVE_MAX : segments * DRIVE_SEGMENT;
    if (e.value + 1e-6 < cost) return false;
    e.value = Math.max(0, e.value - cost);
    e.lockoutSec = DRIVE_SPEND_LOCKOUT_SEC;
    return true;
  }

  /**
   * Award Drive for a clean hit (anti-spam: repeat same move+target within 1.5 s earns 0.5x then 0.25x;
   * 0-HP targets earn 0; combo bonus +2 from 3rd clean hit).
   */
  onCleanHit(
    id: ActorId,
    opts: { heavy: boolean; comboCount: number; targetId: ActorId; targetHpAfter: number; moveId: string; nowSec: number },
  ): number {
    if (opts.targetHpAfter <= 0 && !opts.moveId) return 0;
    const base = opts.heavy ? DRIVE_GAINS.cleanHeavy : DRIVE_GAINS.cleanLight;
    const bonus = opts.comboCount >= 3 ? DRIVE_GAINS.comboBonus : 0;
    return this.addWithAntiSpam(id, base + bonus, `${opts.moveId}@${opts.targetId}`, opts.nowSec);
  }

  /** Target already at 0 HP before hit earns 0. */
  onHitAgainstZeroHp(): number {
    return 0;
  }

  onParry(id: ActorId, nowSec: number): number {
    return this.addRaw(id, DRIVE_GAINS.parry, nowSec);
  }

  onPerfectDodge(id: ActorId, nowSec: number): number {
    return this.addRaw(id, DRIVE_GAINS.perfectDodge, nowSec);
  }

  onTakeCleanHit(id: ActorId, nowSec: number): number {
    return this.addRaw(id, DRIVE_GAINS.takeCleanHit, nowSec);
  }

  onBlocked(): number {
    return DRIVE_GAINS.blocked;
  }

  /** Reset on down / KO. */
  onDown(id: ActorId): void {
    const e = this.map.get(id);
    if (!e) return;
    e.value = 0;
    e.lockoutSec = 0;
    e.repeat = null;
  }

  /** Tick decay (no decay for 6 s, then -3/s) and spend lockout. */
  tick(id: ActorId, dtSec: number, nowSec: number): void {
    const e = this.map.get(id);
    if (!e || dtSec <= 0) return;
    if (e.lockoutSec > 0) e.lockoutSec = Math.max(0, e.lockoutSec - dtSec);
    if (e.value > 0 && nowSec - e.lastGainSec > DRIVE_DECAY_DELAY_SEC) {
      e.value = Math.max(0, e.value - DRIVE_DECAY_PER_SEC * dtSec);
    }
  }

  clear(): void {
    this.map.clear();
  }

  private addWithAntiSpam(id: ActorId, amount: number, repeatKey: string, nowSec: number): number {
    const e = this.entry(id);
    let mult = 1;
    if (e.repeat && e.repeat.key === repeatKey && nowSec - e.repeat.atSec <= DRIVE_REPEAT_WINDOW_SEC) {
      e.repeat.count += 1;
      e.repeat.atSec = nowSec;
      mult = e.repeat.count === 2 ? 0.5 : 0.25;
    } else {
      e.repeat = { key: repeatKey, count: 1, atSec: nowSec };
    }
    return this.addRaw(id, amount * mult, nowSec);
  }

  private addRaw(id: ActorId, amount: number, nowSec: number): number {
    if (amount <= 0) return 0;
    const e = this.entry(id);
    const prev = e.value;
    e.value = Math.min(DRIVE_MAX, e.value + amount);
    e.lastGainSec = nowSec;
    return e.value - prev;
  }
}
