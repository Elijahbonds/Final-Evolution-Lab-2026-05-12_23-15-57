// lib/units/units.ts — LANG-PASS B18 (owner 2026-12-17, "take every recommendation"): ONE unit system on a screen, with a toggle.
// The hoops builder read its height in feet and inches and its reach in centimetres, side by side. A screen that shows lengths now
// asks for the player's pick and draws every length in it: imperial (feet, inches) or metric (centimetres).
//
// The pick is a per-device convenience (localStorage, wrapped: a private window or blocked storage reads the default), never sent
// anywhere. assumption: imperial is the default, the way the game already says a height (6'4").
export type UnitSystem = 'imperial' | 'metric';
export const UNITS_DEFAULT: UnitSystem = 'imperial';
export const UNITS_STORAGE_KEY = 'fel.units.v1';
export const UNITS_LABEL: Readonly<Record<UnitSystem, string>> = { imperial: 'ft / in', metric: 'cm' };

export function readUnits(): UnitSystem {
  try {
    const v = typeof window === 'undefined' ? null : window.localStorage.getItem(UNITS_STORAGE_KEY);
    return v === 'metric' || v === 'imperial' ? v : UNITS_DEFAULT;
  } catch {
    return UNITS_DEFAULT;
  }
}

export function writeUnits(u: UnitSystem): void {
  try { window.localStorage.setItem(UNITS_STORAGE_KEY, u); } catch { /* storage blocked: the pick lasts this page only */ }
}

export const CM_PER_IN = 2.54;
