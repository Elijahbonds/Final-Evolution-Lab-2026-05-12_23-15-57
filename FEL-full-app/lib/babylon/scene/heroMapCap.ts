// heroMapCap (lane/swap-in, 2026-12-25): what a finished player's maps take on a computer. The two computer files carry 17 plain maps, 259 MB for him and 227 MB
// for her once on the graphics card, where the body they replace took 62 MB. One copy each, nothing doubled: it is their size. So the maps nobody can read at 2048
// go up smaller, by scene/phoneTextureCap.ts's method (Babylon draws an image over the limit through its canvas at the limit), with no new file and no second one:
//   kept whole      the face's colour and relief, the jersey and shorts' colour and relief, the arms and legs' relief, the shoes' colour and relief
//   1024            the hair's two (coils and braids are small, close and dark), the three shine maps, the arms and legs' colour (one even tone)
//   512             the shoes' shine, the eyes' colour, the teeth
// A player with another haircut wears the face without the painted stubble (heroOneDress.ts `shave`), a second face beside the made one. In a match, where a look
// cannot change, the made face and the made hair are then `spare`: they go up small, for the moment before the other face is there or if it never comes.
// Phones are not touched: their files are compressed and small already.

import { feel } from '../../feel-panel/feel';
import { urlLook } from './QualityTier';

/** art.heroMaps: 1 = as above; 0 = every map at its file's size. */
export const HERO_MAPS = 1;
export const readHeroMaps = (): number => { const u = urlLook('art.heroMaps'); return u !== null && Number.isFinite(u) ? u : feel('art.heroMaps', HERO_MAPS); };

/** image number in either computer file → its limit, and its limit when it is spare. heroMapCap.test.ts reads both files and holds every number to its map. */
export const HERO_MAP_MAX: Readonly<Record<number, { max?: number; spare?: number; is: string }>> = {
  0: { max: 512, is: 'eyes:colour' }, 2: { max: 512, is: 'teeth:colour' },
  3: { max: 1024, spare: 256, is: 'hair:colour' }, 4: { max: 1024, spare: 256, is: 'hair:normal' },
  5: { spare: 1024, is: 'skin.face:colour' }, 6: { spare: 512, is: 'skin.face:normal' }, 7: { max: 1024, spare: 512, is: 'skin.face:orm' },
  8: { max: 1024, is: 'skin:colour' }, 10: { max: 1024, is: 'skin:orm' }, 13: { max: 1024, is: 'jersey:orm' }, 16: { max: 512, is: 'shoes:orm' },
};
const FILE = /\/players\/([a-z]+-one)\/\1(?:\.rig)?\.glb#image(\d+)$/   /* every finished body the one builder makes carries the same 17 in the same order */, CLEAN_SHINE = /\/players\/(?:hero-one|cast-one)\/[a-z_]+\.clean_orm\.webp$/;

/** Pure: the longest edge this image goes up at, or Infinity. */
export function heroMapMax(url: string | null | undefined, spare: boolean): number {
  if (!url) return Infinity; if (CLEAN_SHINE.test(url)) return 1024;
  const m = FILE.exec(url), r = m ? HERO_MAP_MAX[Number(m[2])] : undefined; if (!r) return Infinity;
  return (spare ? r.spare : undefined) ?? r.max ?? Infinity;
}

interface CapEngine { getCaps(): { maxTextureSize: number }; _prepareWebGLTexture?: (texture: { url?: string | null }, ...rest: unknown[]) => unknown; __felHeroMaps?: { spare: boolean } }
/** Asked before a finished body's computer file loads. `spare`: this player's own cut stays off for as long as the scene stands. */
export function capHeroMaps(engine: unknown, spare: boolean): void {
  const e = engine as CapEngine; if (typeof e?._prepareWebGLTexture !== 'function' || readHeroMaps() < 0.5) return;
  if (e.__felHeroMaps) { e.__felHeroMaps.spare = spare; return; }
  const state = (e.__felHeroMaps = { spare }), original = e._prepareWebGLTexture.bind(e);
  e._prepareWebGLTexture = function heroMaps(texture, ...rest) {
    const want = heroMapMax(texture?.url, state.spare); if (!Number.isFinite(want)) return original(texture, ...rest);
    const caps = e.getCaps(), was = caps.maxTextureSize; caps.maxTextureSize = Math.min(was, want);
    try { return original(texture, ...rest); } finally { caps.maxTextureSize = was; }
  };
}
