/**
 * FEL Quality Phase 3, Slice 1 — Combat Feel tuning & switch contract (#13, #14, #66).
 *
 * Switch: `fel.combat.feel` (default 0 / OFF).
 * ON only when server env `COMBAT_FEEL_ENABLED` is ON or owner preview knob `combat.feel` is ON.
 * Pure module (no Babylon imports) so tests, server flags, audio, and view share one source of truth.
 */

import { feel } from '@/lib/feel-panel/feel';
import type { ActorId, DamageEvent } from '../contracts';
import type { MonsterAttackKind } from './monsters/defs';

/** Shipped default for `fel.combat.feel`: 0 = OFF (exact pre-Phase-3 behaviour). */
export const COMBAT_FEEL_ON = 0;

let serverCombatFeel = false;

/** Set by app/play/adventure/stage.tsx from the server-evaluated `COMBAT_FEEL_ENABLED` prop. */
export function setCombatFeelServerFlag(enabled: boolean): void {
  serverCombatFeel = Boolean(enabled);
}

/** True when `fel.combat.feel` is active via server env prop OR owner preview knob `combat.feel`. */
export function combatFeelOn(serverOverride?: boolean): boolean {
  if (serverOverride !== undefined) return Boolean(serverOverride) || feel('combat.feel', COMBAT_FEEL_ON) >= 0.5;
  return serverCombatFeel || feel('combat.feel', COMBAT_FEEL_ON) >= 0.5;
}

/** Hard ceiling for any feel-ON hit-stop request (ms). */
export const COMBAT_FEEL_HITSTOP_CAP_MS = 90;

/** Feel-ON hit-stop table (ms, all <= 90 ms). */
export const COMBAT_FEEL_HITSTOP_MS = {
  light: 35,
  heavy: 60,
  launch: 70,
  finisher: 90,
  parry: 85,
  guardBreak: 70,
} as const;

/** Minimum real-time gap (ms) before a light hit-stop may re-trigger on the same target. */
export const COMBAT_FEEL_LIGHT_RETRIGGER_GAP_MS = 120;

/**
 * Computes the capped feel-ON hit-stop duration (ms) for a DamageEvent, or null when no hit-stop fires.
 * Priority when flags overlap on `hit`: finisher > launch > heavy (amount >= 20) > light (amount < 20).
 */
export function computeFeelHitStopMs(
  e: Pick<DamageEvent, 'outcome' | 'amount' | 'launch' | 'finisher' | 'sourceId' | 'targetId'>,
  localPlayerId: ActorId,
  nowMs: number,
  lastLightByTarget: Map<ActorId, number>,
): number | null {
  const mine = e.sourceId === localPlayerId;
  const onMe = e.targetId === localPlayerId;

  let raw: number | null = null;
  if (e.outcome === 'hit') {
    if (!mine) return null;
    if (e.finisher) raw = COMBAT_FEEL_HITSTOP_MS.finisher;
    else if (e.launch) raw = COMBAT_FEEL_HITSTOP_MS.launch;
    else if (e.amount >= 20) raw = COMBAT_FEEL_HITSTOP_MS.heavy;
    else {
      const prev = lastLightByTarget.get(e.targetId);
      if (prev !== undefined && (nowMs - prev) < COMBAT_FEEL_LIGHT_RETRIGGER_GAP_MS) {
        return null;
      }
      lastLightByTarget.set(e.targetId, nowMs);
      raw = COMBAT_FEEL_HITSTOP_MS.light;
    }
  } else if (e.outcome === 'parried') {
    if (!(mine || onMe)) return null;
    raw = COMBAT_FEEL_HITSTOP_MS.parry;
  } else if (e.outcome === 'guardBreak') {
    if (!(mine || onMe)) return null;
    raw = COMBAT_FEEL_HITSTOP_MS.guardBreak;
  } else {
    return null;
  }

  return Math.min(raw, COMBAT_FEEL_HITSTOP_CAP_MS);
}

/** #14 Telegraph shape kinds derived strictly from existing `kind` and `arcDeg`. */
export type TellShapeKind = 'cone' | 'wideFan' | 'lane' | 'landingDisc' | 'ring';

/** Matches existing wide-swing threshold (`move.arcDeg >= 150`). */
export const COMBAT_FEEL_WIDE_FAN_ARC_DEG = 150;

/** Remaining wind-up window (seconds) where fill and rim switch to the solid "now" colour. */
export const COMBAT_FEEL_TELL_NOW_SEC = 0.15;

/** Ground telegraph outline rim width (m), alphas, and projectile lane width (m). */
export const COMBAT_FEEL_TELL_RIM_WIDTH_M = 0.08;
export const COMBAT_FEEL_TELL_FILL_ALPHA = 0.45;
export const COMBAT_FEEL_TELL_RIM_ALPHA = 0.9;
export const COMBAT_FEEL_TELL_LANE_WIDTH_M = 1.0;

/** Clean UI energy colours (all distinct from lock reticle `#e6fbff` and `#ffb347`). */
export const COMBAT_FEEL_TELL_COLORS = {
  preFill: '#ff3b3b',
  preRim: '#ffd27a',
  now: '#ffb020',
} as const;

/** Body cue timings and shell alpha mix values. */
export const COMBAT_FEEL_BODY_FLASH_SEC = 0.12;
export const COMBAT_FEEL_BODY_FLASH_MIX = 0.6;
export const COMBAT_FEEL_REDUCED_SHELL_MIX = 0.35;

/** Wind-up -> strike release audio cue (played via StorySfx when `story.sfxOn` and `fel.combat.feel` are on). */
export const COMBAT_FEEL_RELEASE_CUE = {
  cue: 'swish',
  volume: 0.22,
  pitch: 1.6,
  tag: 'tell.release',
} as const;

/** Maps existing attack `kind` + `arcDeg` to one of the five geometric ground shapes. */
export function tellShapeFor(kind: MonsterAttackKind, arcDeg: number): TellShapeKind {
  switch (kind) {
    case 'nova': return 'ring';
    case 'projectile': return 'lane';
    case 'dive': return 'landingDisc';
    case 'melee':
    default:
      return arcDeg >= COMBAT_FEEL_WIDE_FAN_ARC_DEG ? 'wideFan' : 'cone';
  }
}

/** True during the final 150 ms of a wind-up (`(1 - t01) * tellSec <= 0.150`). */
export function isTellNow(tellSec: number, t01: number): boolean {
  const remaining = Math.max(0, 1 - t01) * Math.max(0, tellSec);
  return remaining <= COMBAT_FEEL_TELL_NOW_SEC + 1e-9;
}

/**
 * #66 Clean-combat normative contract (CC-1..CC-5), inherited by all Phase 3 slices and Phase 13.
 * Magical-fantasy mild violence (E10+/T): geometric energy shapes, aura, spark, light flash, impact ring,
 * kinetic slash arc, and elemental energy only; zero blood, gore, lingering bodies, or firearms.
 */
export const CLEAN_COMBAT_RULES = {
  tone: 'magical-fantasy-e10',
  allowedEffects: ['aura', 'spark', 'light-flash', 'impact-ring', 'kinetic-slash-arc', 'elemental-energy'] as const,
  forbidden: ['blood', 'gore', 'lingering-body', 'firearm', 'injury-decal'] as const,
  geometricShapes: ['sector', 'rectangle', 'disc', 'ring'] as const,
  reducedMotionNoFlash: true,
} as const;

// ═══════════════════════════════════════════════════════════════════════════════
// FEL Quality Phase 3, Slice 2 (#15, #16, #17, #18, #67) — Switch Contract & Tuning
// All 6 switches default 0 / OFF. Energy depends on bars; cut-ins depend on energy.
// ═══════════════════════════════════════════════════════════════════════════════

export const COMBAT_BARS_ON = 0;
export const COMBAT_REACT_ON = 0;
export const COMBAT_LOCK_HUD_ON = 0;
export const COMBAT_ENERGY_ON = 0;
export const COMBAT_CUTINS_ON = 0;
export const COMBAT_KO_BURST_ON = 1;   // owner 2026-12-29

export interface CombatSlice2ServerFlags {
  combatBars?: boolean;
  combatReact?: boolean;
  combatLockHud?: boolean;
  combatEnergy?: boolean;
  combatCutins?: boolean;
  combatKoBurst?: boolean;
}

let srvBars = false;
let srvReact = false;
let srvLockHud = false;
let srvEnergy = false;
let srvCutins = false;
let srvKoBurst = false;

export function setCombatSlice2ServerFlags(f: CombatSlice2ServerFlags): void {
  if (f.combatBars !== undefined) srvBars = Boolean(f.combatBars);
  if (f.combatReact !== undefined) srvReact = Boolean(f.combatReact);
  if (f.combatLockHud !== undefined) srvLockHud = Boolean(f.combatLockHud);
  if (f.combatEnergy !== undefined) srvEnergy = Boolean(f.combatEnergy);
  if (f.combatCutins !== undefined) srvCutins = Boolean(f.combatCutins);
  if (f.combatKoBurst !== undefined) srvKoBurst = Boolean(f.combatKoBurst);
}

export function resetCombatSlice2ServerFlags(): void {
  srvBars = false;
  srvReact = false;
  srvLockHud = false;
  srvEnergy = false;
  srvCutins = false;
  srvKoBurst = false;
}

export function combatBarsOn(serverOverride?: boolean): boolean {
  return (serverOverride !== undefined ? Boolean(serverOverride) : srvBars) || feel('combat.bars', COMBAT_BARS_ON) >= 0.5;
}

export function combatReactOn(serverOverride?: boolean): boolean {
  return (serverOverride !== undefined ? Boolean(serverOverride) : srvReact) || feel('combat.react', COMBAT_REACT_ON) >= 0.5;
}

export function combatLockHudOn(serverOverride?: boolean): boolean {
  return (serverOverride !== undefined ? Boolean(serverOverride) : srvLockHud) || feel('combat.lockHud', COMBAT_LOCK_HUD_ON) >= 0.5;
}

/** Depends on fel.combat.bars being ON (COMBAT-BARS-1 A2.9). */
export function combatEnergyOn(serverOverride?: boolean): boolean {
  if (!combatBarsOn()) return false;
  return (serverOverride !== undefined ? Boolean(serverOverride) : srvEnergy) || feel('combat.energy', COMBAT_ENERGY_ON) >= 0.5;
}

/** Depends on fel.combat.energy (and therefore fel.combat.bars) being ON. */
export function combatCutinsOn(serverOverride?: boolean): boolean {
  if (!combatEnergyOn()) return false;
  return (serverOverride !== undefined ? Boolean(serverOverride) : srvCutins) || feel('combat.cutins', COMBAT_CUTINS_ON) >= 0.5;
}

export function combatKoBurstOn(serverOverride?: boolean): boolean {
  return (serverOverride !== undefined ? Boolean(serverOverride) : srvKoBurst) || feel('combat.koBurst', COMBAT_KO_BURST_ON) >= 0.5;
}

// #15 Overhead bars tuning
export const OVERHEAD_BARS_UNTOUCHED_RANGE_M = 20;
export const OVERHEAD_BARS_POOL_MAX = 12;

// #17 Lock HUD & perfect-block chime tuning
export const LOCK_MAX_RANGE_M = 25;
export const LOCK_COMBO_WINDOW_SEC = 1.1;
export const LOCK_POPUP_MAX = 8;
export const PERFECT_BLOCK_RING_SEC = 0.22;
export const PERFECT_BLOCK_CHIME = {
  cue: 'powerUp',
  volume: 0.4,
  pitch: 1.8,
  tag: 'parry.perfect',
} as const;

// #18 Drive & tier tuning
export const DRIVE_MAX = 100;
export const DRIVE_SEGMENT = 100 / 3;
export const ULTIMATE_HOLD_SEC = 0.6;
export const GUARD_RELEASE_BUFFER_SEC = 0.15;
export const ULTIMATE_AREA_RANGE_M = 6;
export const FINISHER_HP_THRESHOLD = 0.25;

// #67 KO light-burst dissolve & stagger pop tuning
export const KO_DISSOLVE_SEC = 0.6;
export const KO_MOTES_SEC = 0.4;
export const STAGGER_POP_SEC = 0.2;
export const KO_STARLIGHT_HEX = '#fff6d6';
