/**
 * BASE-COLOUR MAPS FROM THE FULL BODY FILE (polish pass).
 *
 * The LOD copies store their maps as KTX2, which cannot be read back as pixels in the browser. The full hero-one and
 * cast-one files store the same maps as WebP, which the browser decodes. This reads those images straight out of the
 * GLB container and returns them by material name, so the atlas can be packed from them.
 */

export interface DecodedImage { readonly bmp: ImageBitmap; readonly w: number; readonly h: number }

export async function decodeGlbBaseColors(url: string): Promise<Map<string, DecodedImage>> {
  const out = new Map<string, DecodedImage>();
  const res = await fetch(url);
  if (!res.ok) throw new Error('body file did not load: ' + res.status);
  const buf = await res.arrayBuffer();
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB');
  const jsonLen = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)));
  const binStart = 20 + jsonLen + 8;
  const imageOfTexture = (ti: number | undefined): number | null => {
    if (ti === undefined) return null;
    const t = json.textures?.[ti];
    if (!t) return null;
    const webp = t.extensions?.EXT_texture_webp?.source;
    return webp ?? t.source ?? null;
  };
  try {
    for (const m of json.materials ?? []) {
      const img = imageOfTexture(m.pbrMetallicRoughness?.baseColorTexture?.index);
      if (img === null) continue;
      const im = json.images[img];
      if (im.bufferView === undefined) continue;
      const bv = json.bufferViews[im.bufferView];
      const bytes = new Uint8Array(buf, binStart + (bv.byteOffset ?? 0), bv.byteLength);
      const bmp = await createImageBitmap(new Blob([bytes], { type: im.mimeType ?? 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      out.set(String(m.name).toLowerCase(), { bmp, w: bmp.width, h: bmp.height });
    }
  } catch (e) {
    for (const img of out.values()) img.bmp.close();
    throw e;
  }
  return out;
}

/** Draws a decoded image into pixels (top row first, as stored). */
export function imagePixels(img: DecodedImage, w: number, h: number): { data: Uint8Array; w: number; h: number } {
  const c = new OffscreenCanvas(w, h);
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img.bmp, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  return { data: new Uint8Array(d.buffer.slice(0)), w, h };
}
