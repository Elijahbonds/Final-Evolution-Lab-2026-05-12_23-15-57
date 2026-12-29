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
export const TAG_SCALE_MAX = 2.0;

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
