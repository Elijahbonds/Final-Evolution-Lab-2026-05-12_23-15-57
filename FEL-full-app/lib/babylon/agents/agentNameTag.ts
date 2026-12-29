/**
 * NAME TAG SIZING (docs/AGENT-OFFICE-OPEN-WORLD-LINK-SPEC.md §1). Pure: no Babylon.
 *
 * The tag must read from the default raised camera, not only close up. A plate of fixed size in metres shrinks on
 * screen as the camera pulls back, so the tag is scaled up with its distance from the camera: its on-screen size stays
 * about what it is at TAG_REF_M, between a floor (never smaller than the old plate) and a ceiling (never so big that
 * neighbouring tags pile up close to the camera... the floor handles that side).
 */

/** The tag's size in metres at the reference distance: wider and taller than the old 2.2 x 0.55 plate. [TUNE] */
export const TAG_W = 3.0;
export const TAG_H = 0.75;
/** The distance at which the tag is drawn at TAG_W x TAG_H. [TUNE] */
export const TAG_REF_M = 24;
/** Scale limits. [TUNE] */
export const TAG_SCALE_MIN = 1;
export const TAG_SCALE_MAX = 2.6;

/** The scale a tag takes at a distance from the camera (m). */
export function nameTagScale(distanceM: number): number {
  if (!Number.isFinite(distanceM) || distanceM <= 0) return TAG_SCALE_MIN;
  const s = distanceM / TAG_REF_M;
  return Math.min(TAG_SCALE_MAX, Math.max(TAG_SCALE_MIN, s));
}

/** The tag's on-screen height as a share of the reference: 1 means it reads as it does at TAG_REF_M. */
export function nameTagScreenShare(distanceM: number): number {
  if (!Number.isFinite(distanceM) || distanceM <= 0) return 1;
  return (nameTagScale(distanceM) * TAG_REF_M) / distanceM;
}

/** Past this distance from the camera a tag drops its status line and shows the name alone, drawn larger. [TUNE] */
export const TAG_STATUS_HIDE_M = 34;

/** True when a tag at this distance should show only the name. */
export function nameTagNameOnly(distanceM: number): boolean {
  return Number.isFinite(distanceM) && distanceM > TAG_STATUS_HIDE_M;
}

/**
 * How far a tag is lifted (m) so neighbouring tags do not overlap from the raised camera: neighbours in a rank, and
 * the ranks in front of and behind it, sit at different heights. The lift grows with the tag's own scale.
 */
export function nameTagLift(rank: number, slot: number, scale: number): number {
  const step = Math.max(0, rank) * 0.75 + Math.max(0, slot) * 1.0;
  return step * (Number.isFinite(scale) && scale > 0 ? scale : 1);
}

/**
 * How much of the row lift applies, by how high the camera is. The raised camera (about 19 m up) gets the full lift;
 * the close view (about 3.4 m) and the walk-in camera (about 1.7 m) get none, so up close tags stay just over the
 * heads instead of floating high. Camera height, not distance, because the walk-in camera starts about as far from
 * the agents as the raised camera does. [TUNE]
 */
export const TAG_LIFT_LOW_CAM_M = 6;
export const TAG_LIFT_HIGH_CAM_M = 14;

export function nameTagLiftShare(cameraHeightM: number): number {
  if (!Number.isFinite(cameraHeightM)) return 0;
  const t = (cameraHeightM - TAG_LIFT_LOW_CAM_M) / (TAG_LIFT_HIGH_CAM_M - TAG_LIFT_LOW_CAM_M);
  return Math.min(1, Math.max(0, t));
}
