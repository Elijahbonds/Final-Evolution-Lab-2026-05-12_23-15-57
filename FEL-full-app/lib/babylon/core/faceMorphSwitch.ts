// faceMorphSwitch — Quality Phase 2 item #8 (lane/fel-quality-phase2-face-morphs): the nose, mouth, brow and eye-shape
// presets on the 3D builder body, and the coach hairstyle. One switch, off by default. Off: every kit body file loads as
// before. On: the kit bodies load their face-morph copies, which carry the coach body's face morphs and CoachHair_coily.
import { feel } from '@/lib/feel-panel/feel';
import { kitOfSilhouetteCopy, silhouetteLoadUrl } from './heightSilhouetteSwitch';
import { fabricLoadUrl, withoutFabric } from './clothingFabricSwitch';
import { anatomicalSculptLoadUrl, withoutAnatomicalSculpt } from './anatomicalSculptSwitch';

/** ui.closetFaceMorphs: 1 = the face presets drive the 3D builder body and the coach hairstyle is offered; 0 = today. */
export const CLOSET_FACE_MORPHS = 0;

export function faceMorphsOn(): boolean {
  try { return feel('ui.closetFaceMorphs', CLOSET_FACE_MORPHS) >= 0.5; } catch { return CLOSET_FACE_MORPHS >= 0.5; }
}

/** The coach body's face morphs carried onto the kit copies. */
export const COACH_FACE_MORPHS = [
  'browArch', 'eyeOpen', 'eyeTilt', 'eyeHood', 'noseWidth', 'noseLength', 'noseBridge', 'mouthWidth', 'lipFullness',
  'eyeBlinkLeft', 'eyeBlinkRight', 'mouthSmileLeft', 'mouthSmileRight', 'mouthPucker', 'browInnerUp', 'browDown',
  'mouthClosed', 'mouthFV', 'mouthOSH', 'tongueUp',
] as const;

/** Signed face morphs: −1..1. */
export const SIGNED_FACE_MORPHS: ReadonlySet<string> = new Set(['browArch', 'eyeOpen', 'eyeTilt', 'noseWidth', 'noseLength', 'mouthWidth']);

/** −1..1 clamp for the signed morphs. */
export const clampSigned = (v: number) => Math.max(-1, Math.min(1, Number.isFinite(v) ? v : 0));

const KIT_FILE = /^\/models\/candidates\/fel-kit-(male|female)(\.mobile)?(\.rerig-v[12])?(-ktx2)?\.glb$/;
const KIT_LOD = /^\/models\/candidates\/fel-kit-(male|female)\.lod[1-3]\.glb$/;
const FACE_FILE = /^\/models\/candidates\/fel-kit-(male|female)(\.mobile)?(\.rerig-v[12])?(-ktx2)?\.face\.glb$/;
const FACE_LOD = /^\/models\/candidates\/fel-kit-(male|female)\.lod[1-3]\.face\.glb$/;

/** The face-morph copy of a kit body file, or null for any other file. A phone LOD file maps to its sex's phone copy. */
export function faceMorphCopyOf(url: string): string | null {
  const lod = KIT_LOD.exec(url);
  if (lod) return `/models/candidates/fel-kit-${lod[1]}.mobile.face.glb`;
  const m = KIT_FILE.exec(url);
  if (!m) return null;
  return url.replace(/\.glb$/, '.face.glb');
}

/** The kit body file a face-morph copy stands for, or null when `url` is not one. */
export function kitOfFaceMorphCopy(url: string): string | null {
  url = withoutFabric(withoutAnatomicalSculpt(url));
  url = kitOfSilhouetteCopy(url) ?? url;
  return FACE_FILE.test(url) || FACE_LOD.test(url) ? url.replace(/\.face\.glb$/, '.glb') : null;
}

/** The file a body load asks for at the load site. While the switch is on, a kit LOD file loads the face-morph copy of that
 *  same LOD level; every other kit body file loads its face-morph copy. Off: `url` unchanged. faceMorphBodyUrl keeps its
 *  own answer for a LOD file (the phone face copy); the load sites ask this instead. */
export function faceMorphLoadUrl(url: string, on: boolean = faceMorphsOn()): string {
  // Quality Phase 2 height silhouette: while ui.heightSilhouette is on, a kit body or face-morph copy loads its silhouette copy.
  return anatomicalSculptLoadUrl(fabricLoadUrl(silhouetteLoadUrl(faceMorphLoadUrlToday(url, on))));
}
function faceMorphLoadUrlToday(url: string, on: boolean): string {
  if (!on) return url;
  if (KIT_LOD.test(url)) return url.replace(/\.glb$/, '.face.glb');
  return faceMorphBodyUrl(url, on);
}

/** The full kit body whose LOD set a face-morph copy belongs to, or null when `url` is not a kit face-morph copy. */
export function faceLodSetOf(url: string): string | null {
  url = withoutFabric(withoutAnatomicalSculpt(url));
  const sil = kitOfSilhouetteCopy(url);
  if (sil) {
    url = sil;
    const plain = /^\/models\/candidates\/fel-kit-(male|female)(?:\.(?:mobile|rerig-v[12]|lod[1-3]))*(?:-ktx2)?\.glb$/.exec(url);
    if (plain) return `/models/candidates/fel-kit-${plain[1]}.glb`;
  }
  const m = /^\/models\/candidates\/fel-kit-(male|female)(?:\.(?:mobile|rerig-v[12]|lod[1-3]))*(?:-ktx2)?\.face\.glb$/.exec(url);
  return m ? `/models/candidates/fel-kit-${m[1]}.glb` : null;
}

/** The far LOD face-morph copy for a kit face-morph copy, or null when `url` is not one. */
export function faceFarLodUrl(url: string): string | null {
  const withoutSculpt = withoutAnatomicalSculpt(url);
  const fabric = withoutFabric(withoutSculpt) !== withoutSculpt;
  url = withoutFabric(withoutSculpt);
  const far = faceFarLodUrlToday(url);
  if (!far) return null;
  return fabric ? far.replace(/\.glb$/, '.fabric.glb') : far;
}
function faceFarLodUrlToday(url: string): string | null {
  const sil = kitOfSilhouetteCopy(url);
  if (sil) {
    const kit = faceLodSetOf(url);
    if (!kit) return null;
    const far = FACE_FILE.test(sil) || FACE_LOD.test(sil) ? kit.replace(/\.glb$/, '.lod3.face.silhouette.glb') : kit.replace(/\.glb$/, '.lod3.silhouette.glb');
    return far;
  }
  const kit = faceLodSetOf(url);
  return kit ? kit.replace(/\.glb$/, '.lod3.face.glb') : null;
}

/** The file a body load asks for: the face-morph copy of a kit body while the switch is on, else `url` unchanged. */
export function faceMorphBodyUrl(url: string, on: boolean = faceMorphsOn()): string {
  if (!on) return url;
  return faceMorphCopyOf(url) ?? url;
}

/** The coach hairstyle's jet black. */
export const COACH_HAIR_BLACK = '#0B0B0B';
export const COACH_HAIR_LABEL = 'Coily Taper';
