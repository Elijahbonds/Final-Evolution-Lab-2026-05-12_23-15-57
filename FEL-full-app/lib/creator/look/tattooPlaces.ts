// WHERE A TATTOO GOES (lane/builder-bar, 2026-12-25): one tap puts a design on a part of the body at a size and turn that suit it; the
// sliders and a finger on the body do the rest. Pure data, in the same region measures a paint layer stores.
import type { PaintLayer, PaintRegion, TattooArt } from './doc';

export type TattooKind = 'piece' | 'sleeve' | 'band';
export const tattooKind = (a: TattooArt): TattooKind => (a.startsWith('sleeve') ? 'sleeve' : a.startsWith('band') ? 'band' : 'piece');

export interface TattooPlace { id: string; label: string; region: PaintRegion; at?: Partial<PaintLayer['at']>; mirror?: boolean }
export const TATTOO_PLACES: Record<TattooKind, readonly TattooPlace[]> = {
  piece: [
    { id: 'chestL', label: 'Chest, left', region: 'torsoFront', at: { x: 0.74, y: 0.8, scale: 1.1 } },
    { id: 'chestBoth', label: 'Chest, both', region: 'torsoFront', at: { x: 0.74, y: 0.8, scale: 1.1 }, mirror: true },
    { id: 'chestMid', label: 'Chest, middle', region: 'torsoFront', at: { x: 0.5, y: 0.78, scale: 1.3 } },
    { id: 'belly', label: 'Stomach', region: 'torsoFront', at: { x: 0.5, y: 0.36, scale: 1.4 } },
    { id: 'backTop', label: 'Upper back', region: 'torsoBack', at: { x: 0.5, y: 0.82, scale: 1.6 } },
    { id: 'backFull', label: 'Whole back', region: 'torsoBack', at: { x: 0.5, y: 0.6, scale: 3 } },
    { id: 'shoulderL', label: 'Shoulder, left', region: 'upperArmLeft', at: { x: 0.5, y: 0.78, scale: 1.1 } },
    { id: 'shoulderR', label: 'Shoulder, right', region: 'upperArmRight', at: { x: 0.5, y: 0.78, scale: 1.1 } },
    { id: 'foreL', label: 'Forearm, left', region: 'forearmLeft', at: { x: 0.5, y: 0.55, scale: 1.1 } },
    { id: 'foreR', label: 'Forearm, right', region: 'forearmRight', at: { x: 0.5, y: 0.55, scale: 1.1 } },
    { id: 'neckL', label: 'Neck, left', region: 'neck', at: { x: 0.74, y: 0.25, scale: 0.5 } },
    { id: 'neckR', label: 'Neck, right', region: 'neck', at: { x: 0.26, y: 0.25, scale: 0.5 } },
    { id: 'thighL', label: 'Thigh, left', region: 'thighLeft', at: { x: 0.5, y: 0.5, scale: 1.5 } },
    { id: 'thighR', label: 'Thigh, right', region: 'thighRight', at: { x: 0.5, y: 0.5, scale: 1.5 } },
    { id: 'calfL', label: 'Calf, left', region: 'shinLeft', at: { x: 0.95, y: 0.68, scale: 1 } },
    { id: 'calfR', label: 'Calf, right', region: 'shinRight', at: { x: 0.05, y: 0.68, scale: 1 } },
  ],
  sleeve: [
    { id: 'armL', label: 'Arm, left', region: 'armLeft' }, { id: 'armR', label: 'Arm, right', region: 'armRight' },
    { id: 'arms', label: 'Both arms', region: 'armLeft', mirror: true },
    { id: 'halfL', label: 'Half sleeve, left', region: 'upperArmLeft' }, { id: 'halfR', label: 'Half sleeve, right', region: 'upperArmRight' },
    { id: 'legL', label: 'Leg, left', region: 'legLeft' }, { id: 'legR', label: 'Leg, right', region: 'legRight' },
  ],
  band: [
    { id: 'bandForeL', label: 'Forearm, left', region: 'forearmLeft' }, { id: 'bandForeR', label: 'Forearm, right', region: 'forearmRight' },
    { id: 'bandArmL', label: 'Upper arm, left', region: 'upperArmLeft' }, { id: 'bandArmR', label: 'Upper arm, right', region: 'upperArmRight' },
    { id: 'bandCalfL', label: 'Calf, left', region: 'shinLeft', at: { y: 0.7 } }, { id: 'bandCalfR', label: 'Calf, right', region: 'shinRight', at: { y: 0.7 } },
  ],
};
/** What a place writes on a layer. The turn is kept: a player who turned the design meant it. */
export const atPlace = (p: TattooPlace, rot = 0): Pick<PaintLayer, 'region' | 'at' | 'mirror'> => ({ region: p.region, mirror: !!p.mirror, at: { x: 0.5, y: 0.5, scale: 1, stretch: 1, rot, ...p.at } });
/** Inks that read on skin, black first. */
/** A new sleeve's three inks: black, red, green. */
export const SLEEVE_INKS = ['#1A1D22', '#B02A26', '#2F6B52'];
export const INKS = ['#1A1D22', '#3A4654', '#23456B', '#2F6B52', '#7A2430', '#B02A26', '#C9702A', '#D3A33A', '#6A4A8C', '#E8E2D6'] as const;
