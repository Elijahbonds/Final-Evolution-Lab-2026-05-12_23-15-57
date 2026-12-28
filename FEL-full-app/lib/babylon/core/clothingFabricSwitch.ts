// clothingFabricSwitch — Quality Phase 2 item #10 (lane/fel-quality-phase2-clothing-fabric): fabric maps on the builder kit
// tops and shorts, the kit garment sets, the baseball and football top packs, and the coach garments. One switch, off by default.
import { feel } from '@/lib/feel-panel/feel';

/** ui.clothingFabric: 1 = builder and coach garments load their fabric copies; 0 = today's garments. */
// lane/art-on (2026-12-28): back to 0. Close up in the Closet the weave reads as a crumpled towel: its threads are about ten times too thick, and the folds are in the
// picture, not on the body. It comes back as its own piece, as a fine even knit.
export const CLOTHING_FABRIC = 0;

export function clothingFabricOn(): boolean {
  try { return feel('ui.clothingFabric', CLOTHING_FABRIC) >= 0.5; } catch { return CLOTHING_FABRIC >= 0.5; }
}

/** ui.phoneFullBodies (lane/art-on, 2026-12-26). 0 = a phone keeps the light files: no fabric and no sculpt copies (the fabric maps are about 140 MB of picture memory on
 *  a phone, for every garment, worn or not), and in a match the face-morph copy only for a look that uses it, without a coach hairstyle nobody wears.
 *  1 = phones load the same copies as a computer, as PR 909 had it. */
export const PHONE_FULL_BODIES = 0;
export function phoneFullBodiesOn(): boolean {
  try { return feel('ui.phoneFullBodies', PHONE_FULL_BODIES) >= 0.5; } catch { return PHONE_FULL_BODIES >= 0.5; }
}
/** A file only the phone tier loads: a body's phone copy, or a level of its phone LOD set (perf.autoLod runs on phones only). */
const PHONE_FILE = /\.(mobile|lod[1-3])\b/;
export const phoneFile = (url: string): boolean => PHONE_FILE.test(url);

const KIT_BODY = /^\/models\/candidates\/fel-kit-(male|female)(\.mobile)?(\.rerig-v[12])?(-ktx2)?(\.lod[1-3])?(\.face)?(\.silhouette)?\.glb$/;
const COACH = /^\/models\/coach\/fel-elijah-coach\.prep2(\.mobile)?\.glb$/;
const SET = /^\/models\/kits\/sets\/fel-kit-(male|female)\.(jerseys|shorts1p)(\.silhouette)?\.glb$/;
const PACK = /^\/models\/kits\/top_(baseball|football)(\.silhouette)?\.glb$/;
const FABRIC = /\.fabric\.glb$/;

/** The fabric copy of a kit body, coach body, garment set or top pack, or null for any other file. */
export function fabricCopyOf(url: string): string | null {
  return KIT_BODY.test(url) || COACH.test(url) || SET.test(url) || PACK.test(url) ? url.replace(/\.glb$/, '.fabric.glb') : null;
}

/** The file a fabric copy stands for, or null when `url` is not a fabric copy. */
export function sourceOfFabricCopy(url: string): string | null {
  if (!FABRIC.test(url)) return null;
  const src = url.replace(FABRIC, '.glb');
  return fabricCopyOf(src) ? src : null;
}

/** The file a load asks for while the switch is on: the fabric copy of a kit body, coach body, garment set or top pack. */
export function fabricLoadUrl(url: string, on: boolean = clothingFabricOn()): string {
  if (!on || (PHONE_FILE.test(url) && !phoneFullBodiesOn())) return url;
  if (PACK.test(url)) return url;   // lane/art-on: the baseball and football jerseys are printed designs; their fabric copies had wiped the print to plain weave
  return fabricCopyOf(url) ?? url;
}

/** A fabric copy's source file, else `url` itself. */
export function withoutFabric(url: string): string {
  return sourceOfFabricCopy(url) ?? url;
}
