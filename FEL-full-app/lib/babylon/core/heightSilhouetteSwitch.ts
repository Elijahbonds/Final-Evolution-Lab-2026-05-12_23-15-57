// heightSilhouetteSwitch — Quality Phase 2 item #9 (lane/fel-quality-phase2-height-silhouette): the coach body's 1.91 m
// standing height, the builder's Height control in metres, and athletic builder proportions. One switch, off by default:
// lane/art-on (2026-12-26) looked at it on in the real game and put it back to 0. It takes players from 96-104 % to 83-119 % of the standard height, against the owner's
// decision in force (TUNE-EJ, REACH-FREEZE), stands the coach body at 1.91 m though the owner's own character is 1.78 m, and the bodies look the same in a match.
import { feel } from '@/lib/feel-panel/feel';
import { withoutFabric } from './clothingFabricSwitch';
import { withoutAnatomicalSculpt } from './anatomicalSculptSwitch';

/** ui.heightSilhouette: 1 = standing heights in metres and athletic builder proportions; 0 = today. */
export const HEIGHT_SILHOUETTE = 0;

export function heightSilhouetteOn(): boolean {
  try { return feel('ui.heightSilhouette', HEIGHT_SILHOUETTE) >= 0.5; } catch { return HEIGHT_SILHOUETTE >= 0.5; }
}

/** The coach body's standing height at Height 1.0 while the switch is on. */
export const COACH_STANDING_M = 1.91;
/** The builder bodies' standing height at Height 1.0 while the switch is on. */
export const BUILDER_STANDING_M = 1.8;
/** The Height control's range in metres while the switch is on. */
export const SILHOUETTE_HEIGHT_M: readonly [number, number] = [1.5, 2.15];
/** The same range as SlotFrame.heightScale, relative to BUILDER_STANDING_M. */
export const SILHOUETTE_HEIGHT_SCALE: readonly [number, number] = [1.5 / 1.8, 2.15 / 1.8];

/** The coach body's athletic body morphs carried onto the builder copies. */
export const SILHOUETTE_MORPHS = ['shoulder_width', 'chest_depth', 'upper_arm_girth', 'forearm_girth', 'thigh_girth', 'calf_girth', 'muscle'] as const;
export type SilhouetteMorph = (typeof SILHOUETTE_MORPHS)[number];
/** The weight each athletic morph takes on a builder copy while the switch is on. The copies already carry a modest athletic shape. */
export const SILHOUETTE_WEIGHTS: Readonly<Record<SilhouetteMorph, number>> = {
  shoulder_width: 1, chest_depth: 1, upper_arm_girth: 1, forearm_girth: 1, thigh_girth: 1, calf_girth: 1, muscle: 1,
};

const KIT_ANY = /^\/models\/candidates\/fel-kit-(male|female)(\.mobile)?(\.rerig-v[12])?(-ktx2)?(\.lod[1-3])?(\.face)?\.glb$/;
const SIL_ANY = /^\/models\/candidates\/fel-kit-(male|female)(\.mobile)?(\.rerig-v[12])?(-ktx2)?(\.lod[1-3])?(\.face)?\.silhouette\.glb$/;
const COACH_ANY = /^(\/models\/coach\/fel-elijah-coach\.prep2|\/models\/elijah-meshy)(\.mobile)?\.glb$/;

/** The silhouette copy of a kit body file or of a face-morph copy, or null for any other file. */
export function silhouetteCopyOf(url: string): string | null {
  return KIT_ANY.test(url) ? url.replace(/\.glb$/, '.silhouette.glb') : null;
}
/** The file a silhouette copy stands for, or null when `url` is not one. */
export function kitOfSilhouetteCopy(url: string): string | null {
  url = withoutFabric(withoutAnatomicalSculpt(url));
  return SIL_ANY.test(url) ? url.replace(/\.silhouette\.glb$/, '.glb') : null;
}
/** The file a body load asks for while the switch is on: the silhouette copy of a kit body or face-morph copy. */
export function silhouetteLoadUrl(url: string, on: boolean = heightSilhouetteOn()): string {
  if (!on) return url;
  return silhouetteCopyOf(url) ?? url;
}
export function isCoachBodyUrl(url: string): boolean { return COACH_ANY.test(withoutFabric(withoutAnatomicalSculpt(url))); }
export function isBuilderBodyUrl(url: string): boolean { url = withoutFabric(withoutAnatomicalSculpt(url)); return KIT_ANY.test(url) || SIL_ANY.test(url); }

/** The metres the Height control chooses for a builder body. */
export function chosenBuilderHeightM(heightScale: number): number {
  const h = Number.isFinite(heightScale) && heightScale > 0 ? heightScale : 1;
  return BUILDER_STANDING_M * h;
}
/** The heightScale for a chosen builder height in metres. */
export function heightScaleForMetres(metres: number): number {
  return metres / BUILDER_STANDING_M;
}
