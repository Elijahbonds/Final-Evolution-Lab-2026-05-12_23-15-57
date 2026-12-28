// Movement: the coach's standard, not a percentile (docs/PRQ-REAL-PLAN.md section 4). Pure.
//
// The pass marks are the owner's, from the EARLIER VERSION of the Playbook (ch 3, 6) and the Blueprint (ch 7, 9, 14): the owner
// checks them against the revised text. A pass mark cannot say "better than most people", so it never rates past MEETS.
// The posture checks (heel line, knee window, hip level, rib angle, head float) are never scored and are not in this list.

export type Grade = 'meets' | 'borderline' | 'notYet';

export const MOVEMENT_CHECKS = {
  singleLeg: { label: 'Single-leg stand, 30 s', sided: true },
  landing: { label: 'Landing, 12 in step, 3 s hold', sided: false },
  landingOneLeg: { label: 'One-leg landing, 3 s hold', sided: true },
  overheadSquat: { label: 'Overhead squat', sided: false },
  singleLegSquat: { label: 'Single-leg squat', sided: true },
  ankle: { label: 'Ankle, knee to wall', sided: true },
  trunkRotation: { label: 'Trunk rotation', sided: true },
  hipRotation: { label: 'Hip internal rotation', sided: true },
} as const;
export type MovementCheckId = keyof typeof MOVEMENT_CHECKS;

/** PROPOSED, the owner decides: where a grade sits on the 60 to 99 scale. */
export const MOVEMENT_POINTS: Record<Grade, number> = { meets: 85, borderline: 75, notYet: 65 };
/** PROPOSED: a gap between sides costs this on top of the weaker side ("asymmetry matters more than severity"). */
export const SIDE_GAP_COST = 5;
/** PROPOSED: fewer checks than this is not a Movement rating (the Mirror's own floor, lib/mirror/screenClaims.ts). */
export const MIN_MOVEMENT_CHECKS = 3;
/** The books' line: 10 degrees or more between sides is a gap. */
export const SIDE_GAP_DEG = 10;

export interface MovementResult {
  check: MovementCheckId;
  at: string;
  how: 'camera' | 'coach' | 'self';
  /** A two-footed check has `both`; a sided one has left and right. */
  both?: Grade;
  left?: Grade;
  right?: Grade;
  /** Measured degrees, when the check has them: 10 or more apart is a gap even inside one grade. */
  leftDeg?: number;
  rightDeg?: number;
}

/** Trunk rotation a side: 45° meets it, under 30° not yet. */
export const gradeTrunkRotation = (deg: number): Grade => (deg >= 45 ? 'meets' : deg < 30 ? 'notYet' : 'borderline');
/** Hip internal rotation a side: 35° meets it, under 25° not yet. */
export const gradeHipRotation = (deg: number): Grade => (deg >= 35 ? 'meets' : deg < 25 ? 'notYet' : 'borderline');
/** Ankle, knee to wall: 8 cm meets it. assumption: under 8 is borderline, because the book gives one line and no lower one. */
export const gradeAnkleCm = (cm: number): Grade => (cm >= 8 ? 'meets' : 'borderline');

const ORDER: Record<Grade, number> = { notYet: 0, borderline: 1, meets: 2 };

/** One check's points, or null when a side is missing: half a check is not a check. */
export function checkPoints(r: MovementResult): number | null {
  if (!MOVEMENT_CHECKS[r.check].sided) return r.both ? MOVEMENT_POINTS[r.both] : null;
  if (!r.left || !r.right) return null;
  const weaker = ORDER[r.left] <= ORDER[r.right] ? r.left : r.right;
  const degGap = r.leftDeg !== undefined && r.rightDeg !== undefined && Math.abs(r.leftDeg - r.rightDeg) >= SIDE_GAP_DEG;
  return Math.max(60, MOVEMENT_POINTS[weaker] - (r.left !== r.right || degGap ? SIDE_GAP_COST : 0));
}
