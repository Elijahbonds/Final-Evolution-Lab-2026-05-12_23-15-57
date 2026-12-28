// Zero-cursor Gamepad API control map, zone snap logic, and dual-mode handheld/host performance budgets.
// Cyber N-2: neutral glyph sets only; no third-party hardware brand names in UI strings.

import type { CanonicalPad } from '@/lib/input/profiles';

export type StoreZone = 'staff_picks' | 'aisle' | 'demo_kiosk' | 'house_shelf';

export const STORE_ZONE_ORDER: readonly StoreZone[] = [
  'staff_picks',
  'aisle',
  'demo_kiosk',
  'house_shelf',
] as const;

export interface NeutralGlyphSet {
  primary: string;
  back: string;
  secondary: string;
  aux: string;
  prevZone: string;
  nextZone: string;
  menu: string;
}

export const SYMBOL_GLYPHS: NeutralGlyphSet = {
  primary: '●',
  back: '○',
  secondary: '■',
  aux: '▲',
  prevZone: 'L1',
  nextZone: 'R1',
  menu: '≡',
};

export const LETTER_GLYPHS: NeutralGlyphSet = {
  primary: 'A',
  back: 'B',
  secondary: 'X',
  aux: 'Y',
  prevZone: 'LB',
  nextZone: 'RB',
  menu: '≡',
};

export const KEYBOARD_GLYPHS: NeutralGlyphSet = {
  primary: 'Enter',
  back: 'Esc',
  secondary: 'S',
  aux: 'P',
  prevZone: 'Q',
  nextZone: 'E',
  menu: 'M',
};

/** Neutral glyph picker based on gamepad connection state; never exposes hardware trademarks. */
export function detectGamepadGlyphSet(gamepadId: string | null | undefined): NeutralGlyphSet {
  if (!gamepadId) return KEYBOARD_GLYPHS;
  const lower = gamepadId.toLowerCase();
  if (lower.includes('054c') || lower.includes('wireless controller')) {
    return SYMBOL_GLYPHS;
  }
  return LETTER_GLYPHS;
}

export type GamepadStoreAction =
  | 'primary'
  | 'back'
  | 'secondary'
  | 'aux'
  | 'prev_zone'
  | 'next_zone'
  | 'menu'
  | 'snap_up'
  | 'snap_down'
  | 'snap_left'
  | 'snap_right';

/** W3C Standard Gamepad button index -> Build Store action (Section 2.1). */
export const STANDARD_BUTTON_MAP: Readonly<Record<number, GamepadStoreAction>> = {
  0: 'primary',
  1: 'back',
  2: 'secondary',
  3: 'aux',
  4: 'prev_zone',
  5: 'next_zone',
  9: 'menu',
  12: 'snap_up',
  13: 'snap_down',
  14: 'snap_left',
  15: 'snap_right',
};

/** The store actions held on a pad, from its canonical reading (lib/input/profiles.ts): right on every controller, not only a standard one. */
export function heldStoreActions(pad: Pick<CanonicalPad, 'buttons' | 'dpad'>): GamepadStoreAction[] {
  const { buttons: b, dpad: d } = pad;
  const held: [boolean, GamepadStoreAction][] = [
    [b.A, 'primary'], [b.B, 'back'], [b.X, 'secondary'], [b.Y, 'aux'], [b.L1, 'prev_zone'], [b.R1, 'next_zone'], [b.START, 'menu'],
    [d.up, 'snap_up'], [d.down, 'snap_down'], [d.left, 'snap_left'], [d.right, 'snap_right'],
  ];
  return held.filter(([on]) => on).map(([, action]) => action);
}

export function cycleStoreZone(current: StoreZone, delta: -1 | 1): StoreZone {
  const idx = STORE_ZONE_ORDER.indexOf(current);
  const next = (idx + delta + STORE_ZONE_ORDER.length) % STORE_ZONE_ORDER.length;
  return STORE_ZONE_ORDER[next];
}

/** Snap box spin angle to nearest face (front 0deg or back 180deg) upon stick release. */
export function snapSpinAngle(degrees: number): 0 | 180 {
  const norm = ((degrees % 360) + 360) % 360;
  return norm >= 90 && norm < 270 ? 180 : 0;
}

/** Section 2.2 Dual-mode handheld/host performance & storage budgets. */
export const PERFORMANCE_BUDGET = {
  maxDrawCalls: 30,
  maxShellBytes: 15 * 1024 * 1024,
  handheldMaxDpr: 1.25,
  minFpsFloor: 30,
  targetFps: 60,
  overBudgetWindowMs: 2000,
  minScale: 0.65,
  scaleStep: 0.1,
} as const;

export function computeAdaptiveInternalScale(
  currentScale: number,
  sustainedFrameMs: number,
  overBudgetElapsedMs: number,
): number {
  const frameBudgetMs = 1000 / PERFORMANCE_BUDGET.minFpsFloor;
  if (sustainedFrameMs > frameBudgetMs && overBudgetElapsedMs >= PERFORMANCE_BUDGET.overBudgetWindowMs) {
    return Math.max(
      PERFORMANCE_BUDGET.minScale,
      Math.round((currentScale - PERFORMANCE_BUDGET.scaleStep) * 100) / 100,
    );
  }
  return currentScale;
}
